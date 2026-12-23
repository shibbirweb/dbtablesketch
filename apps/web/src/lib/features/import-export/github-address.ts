// The GitHub addresses the import dialog takes (IM-16.1): a repository, a file in one, or a raw
// file. An address only names what to ask for: whatever its text holds, `rawFileUrl` builds the one
// that is asked, always on raw.githubusercontent.com, with every part encoded.

type GithubRepository = { owner: string; repository: string };

/** One file; `branch` is null for the default branch. */
export type GithubFileLocation = GithubRepository & {
  branch: string | null;
  path: string;
  /** Whether the branch may really be longer and the path shorter; both name the same file. */
  isBranchUncertain?: boolean;
};

/**
 * What an address names. A branch name may hold slashes, so an address does not always say where
 * the branch ends. For a file it does not matter to GitHub, which finds the branch itself. For a
 * repository every reading of the branch is listed, the shortest first.
 */
export type GithubAddress =
  | (GithubRepository & { kind: "repository"; branches: (string | null)[] })
  | { kind: "file"; file: GithubFileLocation };

/** Where Rails and Laravel keep a schema, looked for in a repository (IM-16.2). */
export const githubSchemaPaths = [
  "db/schema.rb",
  "db/structure.sql",
  "database/schema/mysql-schema.sql",
  "database/schema/pgsql-schema.sql",
] as const;

/** How many parts of a branch name are tried, so a long address does not ask GitHub without end. */
const longestBranchParts = 5;

/** Names that are a whole branch: where one exists, no branch can be named `<name>/more`. */
const wholeBranchNames: readonly string[] = ["HEAD", "main", "master"];

const websiteHosts: readonly string[] = ["github.com", "www.github.com"];
const rawHost = "raw.githubusercontent.com";

/** The address's path as its decoded parts, or null when one of them cannot be a name. */
function pathParts(url: URL): string[] | null {
  try {
    const parts = url.pathname
      .split("/")
      .filter((part) => part !== "")
      .map(decodeURIComponent);
    return parts.some((part) => part === "." || part === ".." || part.includes("/")) ? null : parts;
  } catch {
    return null;
  }
}

/** The branch's own parts: raw addresses may name it as `refs/heads/<branch>`. */
function withoutRefPrefix(parts: string[]): string[] {
  const hasRefPrefix = parts[0] === "refs" && (parts[1] === "heads" || parts[1] === "tags");
  return hasRefPrefix ? parts.slice(2) : parts;
}

/** The branch the first parts name; `HEAD` is the default branch. */
function branchOf(parts: string[]): string | null {
  const branch = parts.join("/");
  return branch === "HEAD" ? null : branch;
}

function fileAddress(repository: GithubRepository, parts: string[]): GithubAddress | null {
  const branchAndPath = withoutRefPrefix(parts);
  if (branchAndPath.length < 2) {
    return null;
  }
  const [firstPart = "", ...path] = branchAndPath;
  const file: GithubFileLocation = {
    ...repository,
    branch: branchOf([firstPart]),
    path: path.join("/"),
  };
  if (path.length > 1 && !wholeBranchNames.includes(firstPart)) {
    file.isBranchUncertain = true;
  }
  return { kind: "file", file };
}

function repositoryAddress(repository: GithubRepository, parts: string[]): GithubAddress | null {
  const branchParts = withoutRefPrefix(parts);
  if (branchParts.length === 0) {
    return null;
  }
  const readingCount = Math.min(branchParts.length, longestBranchParts);
  const branches = Array.from({ length: readingCount }, (_, index) =>
    branchOf(branchParts.slice(0, index + 1)),
  );
  return { kind: "repository", ...repository, branches };
}

/** Reads an address as it is copied from a browser; null when it is not one GitHub import takes. */
export function parseGithubAddress(text: string): GithubAddress | null {
  const address = text.trim();
  if (!/^https?:\/\//i.test(address) || !URL.canParse(address)) {
    return null;
  }
  const url = new URL(address);
  const parts = pathParts(url);
  if (parts === null) {
    return null;
  }
  const [owner = "", repositoryPart = "", ...rest] = parts;
  const repository = { owner, repository: repositoryPart.replace(/\.git$/, "") };
  if (!/^[\w-]+$/.test(owner) || !/^[\w.-]+$/.test(repository.repository)) {
    return null;
  }
  if (url.host === rawHost) {
    return fileAddress(repository, rest);
  }
  if (!websiteHosts.includes(url.host)) {
    return null;
  }
  const [pageKind, ...branchAndPath] = rest;
  if (pageKind === undefined) {
    return { kind: "repository", ...repository, branches: [null] };
  }
  if (pageKind === "tree") {
    return repositoryAddress(repository, branchAndPath);
  }
  return pageKind === "blob" ? fileAddress(repository, branchAndPath) : null;
}

/** Where GitHub answers with the file's own bytes, without signing in (IM-16.3). */
export function rawFileUrl({ owner, repository, branch, path }: GithubFileLocation): string {
  const parts = [owner, repository, ...(branch ?? "HEAD").split("/"), ...path.split("/")];
  return `https://${rawHost}/${parts.map(encodeURIComponent).join("/")}`;
}
