// The `pr` job: pull requests are merged with a merge commit, so every commit lands on
// develop as it is. The title and every commit message must follow the commit format, and
// none of them, nor the description, may carry a trailer or AI attribution (AGENTS.md).
//
// Dependabot is the one exception (D2): its title may use the colon form, and its commits may
// end with GitHub's own `Signed-off-by: dependabot[bot]` line, which cannot be turned off.
//
//     PR_TITLE=... PR_AUTHOR=... PR_BODY=... BASE_SHA=... HEAD_SHA=... bun scripts/ci/pr-check.ts
import { spawnSync } from "node:child_process";

export type Commit = { sha: string; author: string; message: string };

const ticket = String.raw`\[(?:#\d+|REL-\d+)\]`;
const formatPattern = new RegExp(
  String.raw`^(?:feat|fix|docs|test|chore|ci|refactor)!?:${ticket} \S`,
);
// Dependabot adds a colon after a prefix that ends in `]`.
const dependabotPattern = new RegExp(String.raw`^chore:${ticket}: \S`);
// The sign-off Dependabot adds to its own commits, removed before the attribution rules run.
const dependabotSignOff = /^Signed-off-by: dependabot\[bot\] <support@github\.com>\s*$/gm;
// GitHub's "Update branch" button merges the base branch into the pull request branch.
const updateBranchPattern = /^Merge branch '[^']+'(?: of \S+)? into \S+$/;

const attributionPatterns: [RegExp, string][] = [
  [/^[A-Za-z-]+-by:\s.*<[^>]*>\s*$/im, "a commit trailer such as Co-Authored-By"],
  [/^Co-Authored-By:/im, "a Co-Authored-By trailer"],
  [
    /\bGenerated (?:with|by) \[?(?:Claude|ChatGPT|Copilot|Codex|Cursor|Gemini|AI)\b/i,
    "a generated-by line",
  ],
  [/\u{1F916}/u, "a robot emoji signature"],
  [/\b(?:Claude|Anthropic|ChatGPT|OpenAI|Copilot|Codex|Gemini)\b/, "the name of an AI tool"],
  [/\bCursor (?:AI|IDE|editor)\b|\bcursor\.(?:com|sh)\b/i, "the name of an AI tool"],
  [/noreply@anthropic\.com|users\.noreply\.github\.com.*\[bot\]/i, "an AI or bot address"],
];

/** Why a title or first commit line breaks the commit format, or null when it is fine. */
export function formatProblem(line: string, author = ""): string | null {
  if (formatPattern.test(line)) {
    return null;
  }
  if (author === "dependabot[bot]" && dependabotPattern.test(line)) {
    return null;
  }
  if (updateBranchPattern.test(line)) {
    return null;
  }
  return `"${line}" does not follow the commit format (feat:[#12] summary)`;
}

/** What attribution, if any, the text carries. */
export function attributionProblems(text: string): string[] {
  return attributionPatterns.filter(([pattern]) => pattern.test(text)).map(([, what]) => what);
}

export type PullRequest = { title: string; author: string; body: string; commits: Commit[] };

/** Every problem with a pull request's title, description and commits. */
export function pullRequestProblems(pullRequest: PullRequest): string[] {
  const problems: string[] = [];
  const titleProblem = formatProblem(pullRequest.title, pullRequest.author);
  if (titleProblem) {
    problems.push(`Title: ${titleProblem}`);
  }
  for (const what of attributionProblems(`${pullRequest.title}\n${pullRequest.body}`)) {
    problems.push(`Title or description: ${what}`);
  }
  for (const commit of pullRequest.commits) {
    const subject = commit.message.split("\n", 1)[0] ?? "";
    const short = commit.sha.slice(0, 7);
    const subjectProblem = formatProblem(subject, commit.author);
    if (subjectProblem) {
      problems.push(`Commit ${short}: ${subjectProblem}`);
    }
    const checkedMessage =
      commit.author === "dependabot[bot]"
        ? commit.message.replace(dependabotSignOff, "")
        : commit.message;
    for (const what of attributionProblems(checkedMessage)) {
      problems.push(`Commit ${short}: ${what}`);
    }
  }
  return problems;
}

function commitsBetween(baseSha: string, headSha: string): Commit[] {
  const result = spawnSync(
    "git",
    ["log", "--format=%H%x00%an%x00%B%x1e", `${baseSha}..${headSha}`],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`git log failed: ${result.stderr}`);
  }
  return result.stdout
    .split("\x1e")
    .map((record) => record.replace(/^\n/, ""))
    .filter((record) => record.length > 0)
    .map((record) => {
      const [sha = "", author = "", message = ""] = record.split("\0");
      return { sha, author, message: message.trim() };
    });
}

if (import.meta.main) {
  const problems = pullRequestProblems({
    title: process.env.PR_TITLE ?? "",
    author: process.env.PR_AUTHOR ?? "",
    body: process.env.PR_BODY ?? "",
    commits: commitsBetween(process.env.BASE_SHA ?? "", process.env.HEAD_SHA ?? ""),
  });
  if (problems.length > 0) {
    console.error(`Pull request problems:\n${problems.join("\n")}`);
    process.exit(1);
  }
  console.log("Title, description and commits follow the rules.");
}
