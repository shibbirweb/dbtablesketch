// Finds and fetches a schema file on GitHub for the import dialog (IM-16.2 to IM-16.5). The browser
// asks raw.githubusercontent.com itself in both builds, without cookies and without the GitHub API.
// Whatever goes wrong is a `GithubFetchError` with its reason, which the dialog has words for.
import {
  githubSchemaPaths,
  rawFileUrl,
  type GithubAddress,
  type GithubFileLocation,
} from "./github-address.ts";

/** The import limit (IM-06.2), the core's own: a larger file is refused before it is all here. */
export const largestGithubFileBytes = 10 * 1024 * 1024;

/** How long GitHub may take to answer one Next, in milliseconds. */
export const githubTimeLimit = 30_000;

export type GithubFetchProblem =
  /** No such file; a private or missing repository answers the same. */
  | "file_not_found"
  /** None of the four paths is in the repository, or there is no such repository. */
  | "schema_not_found"
  /** Refused, or too many requests. */
  | "refused"
  /** GitHub answered with an error of its own. */
  | "unavailable"
  /** No answer at all. */
  | "unreachable"
  | "too_large"
  | "too_slow";

export class GithubFetchError extends Error {
  constructor(readonly problem: GithubFetchProblem) {
    super(problem);
    this.name = "GithubFetchError";
  }
}

export type FetchFunction = (url: string, options: RequestInit) => Promise<Response>;

type GithubRequestOptions = {
  fetchFile: FetchFunction;
  /** Aborted when the answer is no longer wanted. */
  signal: AbortSignal;
};

/**
 * Runs the work with a signal that also aborts at the time limit. What fails without a reason of
 * its own is a request that got no answer, or too slow a one.
 */
async function withinTimeLimit<Result>(
  signal: AbortSignal,
  work: (limitedSignal: AbortSignal) => Promise<Result>,
): Promise<Result> {
  const limit = new AbortController();
  let isTooSlow = false;
  const timer = setTimeout(() => {
    isTooSlow = true;
    limit.abort();
  }, githubTimeLimit);
  try {
    return await work(AbortSignal.any([signal, limit.signal]));
  } catch (error) {
    if (error instanceof GithubFetchError) {
      throw error;
    }
    throw new GithubFetchError(isTooSlow ? "too_slow" : "unreachable");
  } finally {
    clearTimeout(timer);
    // Ends what is still on its way: the rest of a file over the limit, or of the other paths.
    limit.abort();
  }
}

/** Asks for one file; null when it is not there. */
async function request(
  file: GithubFileLocation,
  method: "GET" | "HEAD",
  { fetchFile, signal }: GithubRequestOptions,
): Promise<Response | null> {
  const response = await fetchFile(rawFileUrl(file), {
    method,
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (response.ok) {
    return response;
  }
  if (response.status === 404) {
    return null;
  }
  const isRefused = [401, 403, 429, 451].includes(response.status);
  throw new GithubFetchError(isRefused ? "refused" : "unavailable");
}

/** The body's bytes, given up once more than the limit has come (IM-16.4). */
async function readWithinSizeLimit(response: Response): Promise<ArrayBuffer> {
  // The length is that of the compressed body, so a file within it can still be too large.
  if (Number(response.headers.get("content-length") ?? 0) > largestGithubFileBytes) {
    throw new GithubFetchError("too_large");
  }
  const chunks: Uint8Array[] = [];
  let byteCount = 0;
  const reader = response.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    byteCount += value.byteLength;
    if (byteCount > largestGithubFileBytes) {
      throw new GithubFetchError("too_large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(byteCount);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

/** The schema files a repository has, asked for at once on each reading of its branch in turn. */
export async function findGithubSchemaFiles(
  address: GithubAddress & { kind: "repository" },
  { fetchFile, signal }: GithubRequestOptions,
): Promise<GithubFileLocation[]> {
  const { owner, repository, branches } = address;
  return withinTimeLimit(signal, async (limitedSignal) => {
    for (const branch of branches) {
      const files = githubSchemaPaths.map((path) => ({ owner, repository, branch, path }));
      const responses = await Promise.all(
        files.map((file) => request(file, "HEAD", { fetchFile, signal: limitedSignal })),
      );
      const foundFiles = files.filter((_, index) => responses[index] !== null);
      if (foundFiles.length > 0) {
        return foundFiles;
      }
    }
    throw new GithubFetchError("schema_not_found");
  });
}

/** Fetches one file's bytes. */
export async function fetchGithubFile(
  file: GithubFileLocation,
  { fetchFile, signal }: GithubRequestOptions,
): Promise<ArrayBuffer> {
  return withinTimeLimit(signal, async (limitedSignal) => {
    const response = await request(file, "GET", { fetchFile, signal: limitedSignal });
    if (response === null) {
      throw new GithubFetchError("file_not_found");
    }
    return readWithinSizeLimit(response);
  });
}
