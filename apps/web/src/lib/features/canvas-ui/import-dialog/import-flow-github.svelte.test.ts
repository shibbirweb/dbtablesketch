// The import flow with GitHub as the source (IM-16): what Next fetches, what stops it and what is
// kept, with GitHub and the core both made up.
import { describe, expect, test } from "vitest";

import type { FetchFunction } from "#lib/features/import-export/github-schema-files.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import { ImportFlow } from "./import-flow.svelte.ts";
import type { ImportReading, ImportSource } from "./import-source.ts";

const repositoryAddress = "https://github.com/octocat/shop";
const fileAddress = "https://github.com/octocat/shop/blob/main/db/structure.sql";
const ordersSql = "CREATE TABLE orders (id int);";
const { problems, unknownAddress } = editorMessages.importDialog.github;

/** A flow on GitHub as its source; `files` are GitHub's, by the address after the repository. */
function githubFlow(files: Record<string, string>, readProblems: string[] = []) {
  const readTexts: string[] = [];
  const requestedUrls: string[] = [];
  const source: ImportSource = {
    parse: async (bytes, format, dialect) => {
      readTexts.push(new TextDecoder().decode(bytes));
      const readProblem = readProblems.shift();
      if (readProblem !== undefined) {
        throw new Error(readProblem);
      }
      const reading: ImportReading = {
        import_id: `reading-${readTexts.length}`,
        format: format ?? "sql",
        dialect: dialect ?? "mysql",
        stats: { tables: 1, columns: 1, relationships: 0, indexes: 0, groups: 0, notes: 0 },
        warnings: [],
        skipped: [],
        conflicts: [],
        conflicting_groups: [],
        conflicting_enums: [],
      };
      return reading;
    },
    discard: async () => {},
    apply: async () => {},
  };
  const fetchFile: FetchFunction = async (url, { method, signal }) => {
    requestedUrls.push(url);
    // An answer takes a moment, in which the fetch can be stopped.
    await new Promise((resolve) => setTimeout(resolve, 0));
    signal?.throwIfAborted();
    const text = files[url.replace("https://raw.githubusercontent.com/octocat/shop/", "")];
    if (text === undefined) {
      return new Response("404: Not Found", { status: 404 });
    }
    return new Response(method === "HEAD" ? null : text);
  };
  const flow = new ImportFlow(source, fetchFile);
  flow.chooseSource("github");
  return { flow, files, readTexts, requestedUrls };
}

describe("import flow from GitHub", () => {
  test("IM-16.1 IM-14.1 Next is off without an address, and one that is none fetches nothing", async () => {
    const { flow, requestedUrls } = githubFlow({});
    expect(flow.canGoNext).toBe(false);
    flow.changeGithubAddress("  ");
    expect(flow.canGoNext).toBe(false);
    flow.changeGithubAddress("https://example.com/octocat/shop");
    await flow.goNext();
    expect(flow.stepProblem).toBe(unknownAddress);
    expect(flow.step).toBe("source");
    expect(requestedUrls).toEqual([]);
    flow.changeGithubAddress(repositoryAddress);
    expect(flow.stepProblem).toBeNull();
  });

  test("IM-16.2 IM-16.4 the only schema file of a repository is read, and named with where it was", async () => {
    const { flow, readTexts } = githubFlow({ "HEAD/db/schema.rb": "ActiveRecord::Schema" });
    flow.changeGithubAddress(repositoryAddress);
    const fetching = flow.goNext();
    expect(flow.isFetching).toBe(true);
    expect(flow.canGoNext).toBe(false);
    await fetching;
    expect(flow.isFetching).toBe(false);
    expect(flow.step).toBe("options");
    expect(readTexts).toEqual(["ActiveRecord::Schema"]);
    expect(flow.githubLocation).toEqual({
      owner: "octocat",
      repository: "shop",
      branch: null,
      path: "db/schema.rb",
    });
    flow.goBack();
    flow.chooseSource("paste");
    expect(flow.githubLocation).toBeNull();
  });

  test("IM-16.2 IM-14.5 several files are listed to pick one, and Back keeps the address and the pick", async () => {
    const mysqlPath = "database/schema/mysql-schema.sql";
    const { flow, readTexts, requestedUrls } = githubFlow({
      [`HEAD/${mysqlPath}`]: ordersSql,
      "HEAD/database/schema/pgsql-schema.sql": "CREATE TABLE users (id int);",
    });
    flow.changeGithubAddress(repositoryAddress);
    await flow.goNext();
    expect(flow.step).toBe("source");
    expect(flow.stepProblem).toBeNull();
    expect(flow.githubFiles).toHaveLength(2);
    expect(flow.canGoNext).toBe(false);
    expect(readTexts).toEqual([]);

    flow.pickGithubFile(mysqlPath);
    expect(flow.canGoNext).toBe(true);
    await flow.goNext();
    expect(flow.step).toBe("options");
    expect(readTexts).toEqual([ordersSql]);
    const requestCount = requestedUrls.length;
    flow.goBack();
    expect(flow.githubAddress).toBe(repositoryAddress);
    expect(flow.githubPath).toBe(mysqlPath);
    await flow.goNext();
    expect(flow.step).toBe("options");
    expect(requestedUrls).toHaveLength(requestCount);

    flow.goBack();
    flow.pickGithubFile("database/schema/pgsql-schema.sql");
    await flow.goNext();
    expect(readTexts).toEqual([ordersSql, "CREATE TABLE users (id int);"]);
  });

  test("IM-16.3 another address, another source or closing stops the fetch and drops its answer", async () => {
    const stops: ((flow: ImportFlow) => unknown)[] = [
      (flow) => flow.changeGithubAddress(`${fileAddress}x`),
      (flow) => flow.chooseSource("paste"),
      (flow) => flow.close(),
    ];
    for (const stop of stops) {
      const { flow, readTexts } = githubFlow({ "main/db/structure.sql": ordersSql });
      // Text pasted before is not read in place of the file when Paste text is chosen again.
      flow.pastedText = "CREATE TABLE users (id int);";
      flow.changeGithubAddress(fileAddress);
      const fetching = flow.goNext();
      await stop(flow);
      expect(flow.isFetching).toBe(false);
      await fetching;
      expect(readTexts).toEqual([]);
      expect(flow.step).toBe("source");
      expect(flow.problem).toBeNull();
      expect(flow.reading).toBeNull();
    }
  });

  test("IM-16.3 an older fetch that ends late does not touch the newer one", async () => {
    const { flow, readTexts } = githubFlow({
      "main/db/structure.sql": ordersSql,
      "main/users.sql": "CREATE TABLE users (id int);",
    });
    flow.changeGithubAddress(fileAddress);
    const olderFetch = flow.goNext();
    flow.changeGithubAddress("https://github.com/octocat/shop/blob/main/users.sql");
    const newerFetch = flow.goNext();
    await Promise.all([olderFetch, newerFetch]);
    expect(readTexts).toEqual(["CREATE TABLE users (id int);"]);
    expect(flow.step).toBe("options");
    expect(flow.isFetching).toBe(false);
  });

  test("IM-16.5 a problem keeps the dialog on Source, and Next asks GitHub again", async () => {
    const { flow, files } = githubFlow({}, ["Line 1: expected a statement"]);
    flow.changeGithubAddress(fileAddress);
    await flow.goNext();
    expect(flow.step).toBe("source");
    expect(flow.stepProblem).toBe(problems.file_not_found);

    files["main/db/structure.sql"] = "nothing";
    await flow.goNext();
    expect(flow.stepProblem).toBe("Line 1: expected a statement");
    files["main/db/structure.sql"] = ordersSql;
    await flow.goNext();
    expect(flow.stepProblem).toBeNull();
    expect(flow.step).toBe("options");
  });

  test("IM-14.5 closing forgets the address and the files found", async () => {
    const { flow } = githubFlow({
      "HEAD/db/schema.rb": "ActiveRecord::Schema",
      "HEAD/db/structure.sql": ordersSql,
    });
    flow.changeGithubAddress(repositoryAddress);
    await flow.goNext();
    await flow.close();
    expect(flow.githubAddress).toBe("");
    expect(flow.githubFiles).toEqual([]);
    expect(flow.sourceKind).toBe("paste");
  });
});
