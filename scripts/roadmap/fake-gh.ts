// An in-memory stand-in for the `gh` commands sync.ts uses, for tests (DR-07.3). It keeps
// labels, milestones, issues and one project board, and records every call that changes
// something, so a test can check that a second sync changes nothing.
import { readFileSync } from "node:fs";

type Label = { name: string; color: string; description: string };
type Milestone = { number: number; title: string; description: string };
type Issue = { number: number; title: string; body: string; milestone: string; labels: string[] };
type Field = { id: string; name: string; options: { id: string; name: string }[] };

export class FakeGh {
  labels: Label[] = [];
  milestones: Milestone[] = [];
  issues: Issue[] = [];
  project: { number: number; id: string; fields: Field[] } | null = null;
  /** itemId -> fieldName -> option name */
  itemValues = new Map<string, Map<string, string>>();
  items = new Map<string, number>();
  changes: string[] = [];
  private nextId = 1;

  readonly run = (args: string[]): string => {
    const [first, second] = args;
    if (first === "label" && second === "list") {
      return JSON.stringify(this.labels);
    }
    if (first === "label" && second === "create") {
      return this.createLabel(args);
    }
    if (first === "api" && second === "graphql") {
      return this.graphql(args);
    }
    if (first === "api") {
      return this.milestoneCall(args);
    }
    if (first === "project") {
      return this.projectCall(args);
    }
    if (first === "issue" && second === "create") {
      return this.createIssue(args);
    }
    if (first === "issue" && second === "edit") {
      return this.editIssue(args);
    }
    throw new Error(`fake gh does not know: ${args.join(" ")}`);
  };

  private id(prefix: string): string {
    const id = `${prefix}_${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  private createLabel(args: string[]): string {
    const name = args[2] ?? "";
    const label = { name, color: flag(args, "--color"), description: flag(args, "--description") };
    this.labels = [...this.labels.filter((existing) => existing.name !== name), label];
    this.changes.push(`label ${name}`);
    return "";
  }

  private milestoneCall(args: string[]): string {
    const method = args.includes("--method") ? flag(args, "--method") : "GET";
    const fields = Object.fromEntries(
      args
        .flatMap((value, index) => (args[index - 1] === "-f" ? [value] : []))
        .map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)]),
    );
    if (method === "GET") {
      return JSON.stringify(this.milestones);
    }
    if (method === "POST") {
      this.milestones.push({
        number: this.milestones.length + 1,
        title: fields.title ?? "",
        description: fields.description ?? "",
      });
      this.changes.push(`milestone create ${fields.title}`);
      return "{}";
    }
    const number = Number(
      args
        .find((value) => value.includes("/milestones/"))
        ?.split("/")
        .pop(),
    );
    const milestone = this.milestones.find((candidate) => candidate.number === number);
    if (milestone) {
      milestone.description = fields.description ?? "";
    }
    this.changes.push(`milestone update ${number}`);
    return "{}";
  }

  private projectCall(args: string[]): string {
    const command = args[1];
    if (command === "create") {
      this.project = {
        number: 1,
        id: this.id("PVT"),
        fields: [
          {
            id: this.id("FIELD"),
            name: "Status",
            options: ["Todo", "In Progress", "Done"].map((name) => ({ id: this.id("OPT"), name })),
          },
        ],
      };
      this.changes.push("project create");
      return JSON.stringify({
        number: 1,
        id: this.project.id,
        url: "https://example.com/project/1",
      });
    }
    if (command === "link" || command === "edit") {
      this.changes.push(`project ${command}`);
      return "";
    }
    if (command === "item-add") {
      const number = Number(flag(args, "--url").split("/").pop());
      const id = this.id("ITEM");
      this.items.set(id, number);
      this.changes.push(`item add #${number}`);
      return JSON.stringify({ id });
    }
    throw new Error(`fake gh does not know: ${args.join(" ")}`);
  }

  private graphql(args: string[]): string {
    const input = JSON.parse(readFileSync(flag(args, "--input"), "utf8")) as {
      query: string;
      variables: { name?: string; options?: { name: string }[] };
    };
    const project = this.project;
    if (!project) {
      throw new Error("fake gh: no project");
    }
    if (input.query.includes("createProjectV2Field")) {
      project.fields.push({
        id: this.id("FIELD"),
        name: input.variables.name ?? "",
        options: (input.variables.options ?? []).map((option) => ({
          id: this.id("OPT"),
          name: option.name,
        })),
      });
      this.changes.push(`field create ${input.variables.name}`);
      return JSON.stringify({ data: {} });
    }
    if (input.query.includes("updateProjectV2ItemFieldValue")) {
      for (const [, itemId = "", fieldId, optionId] of input.query.matchAll(
        /itemId: "([^"]+)", fieldId: "([^"]+)", value: \{ singleSelectOptionId: "([^"]+)" \}/g,
      )) {
        const field = project.fields.find((candidate) => candidate.id === fieldId);
        const option = field?.options.find((candidate) => candidate.id === optionId);
        if (field && option) {
          const values = this.itemValues.get(itemId) ?? new Map<string, string>();
          values.set(field.name, option.name);
          this.itemValues.set(itemId, values);
        }
      }
      this.changes.push("item fields");
      return JSON.stringify({ data: {} });
    }
    return JSON.stringify({ data: { user: { projectV2: { fields: { nodes: project.fields } } } } });
  }

  private createIssue(args: string[]): string {
    const number = this.issues.length + 1;
    this.issues.push({
      number,
      title: flag(args, "--title"),
      body: readFileSync(flag(args, "--body-file"), "utf8"),
      milestone: flag(args, "--milestone"),
      labels: allFlags(args, "--label"),
    });
    this.changes.push(`issue create #${number}`);
    return `https://github.com/example/repo/issues/${number}`;
  }

  private editIssue(args: string[]): string {
    const number = Number(args[2]);
    const issue = this.issues.find((candidate) => candidate.number === number);
    if (!issue) {
      throw new Error(`fake gh: no issue #${number}`);
    }
    issue.title = flag(args, "--title");
    issue.body = readFileSync(flag(args, "--body-file"), "utf8");
    issue.milestone = flag(args, "--milestone");
    issue.labels = [...new Set([...issue.labels, ...allFlags(args, "--add-label")])];
    this.changes.push(`issue edit #${number}`);
    return "";
  }

  /** The value an issue's board item has for a field (Status, Area, Phase, Target). */
  fieldOf(issueNumber: number, fieldName: string): string | undefined {
    for (const [itemId, number] of this.items) {
      if (number === issueNumber) {
        return this.itemValues.get(itemId)?.get(fieldName);
      }
    }
    return undefined;
  }

  /** Changes a board field by hand, as a person would on GitHub. */
  setFieldByHand(issueNumber: number, fieldName: string, value: string): void {
    for (const [itemId, number] of this.items) {
      if (number === issueNumber) {
        const values = this.itemValues.get(itemId) ?? new Map<string, string>();
        values.set(fieldName, value);
        this.itemValues.set(itemId, values);
      }
    }
  }
}

function flag(args: string[], name: string): string {
  const index = args.indexOf(name);
  return index >= 0 ? (args[index + 1] ?? "") : "";
}

function allFlags(args: string[], name: string): string[] {
  return args.flatMap((value, index) => (args[index - 1] === name ? [value] : []));
}
