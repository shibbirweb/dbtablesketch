import { afterEach, describe, expect, test, vi } from "vitest";

import { editorMessages } from "#lib/i18n/editor-messages.ts";

import { githubSchemaPaths } from "./github-address.ts";
import {
  fetchGithubFile,
  findGithubSchemaFiles,
  githubTimeLimit,
  largestGithubFileBytes,
  type FetchFunction,
} from "./github-schema-files.ts";

const shop = { owner: "octocat", repository: "shop" };
const rawShop = "https://raw.githubusercontent.com/octocat/shop";
const structureFile = { ...shop, branch: "main", path: "db/structure.sql" };

/** GitHub with these files, by the address after the repository; anything else is not there. */
function fakeGithub(files: Record<string, () => Response>) {
  const requests: { method: string; url: string; options: RequestInit }[] = [];
  const fetchFile: FetchFunction = async (url, options) => {
    requests.push({ method: options.method ?? "GET", url, options });
    const answer = files[url.replace(`${rawShop}/`, "")];
    return answer ? answer() : new Response("404: Not Found", { status: 404 });
  };
  return { fetchFile, requests, signal: new AbortController().signal };
}

const repository = (...branches: (string | null)[]) => ({
  kind: "repository" as const,
  ...shop,
  branches,
});

afterEach(() => {
  vi.useRealTimers();
});

describe("finding schema files", () => {
  test("IM-16.2 the four paths are asked on the default branch, and the ones there are listed", async () => {
    const github = fakeGithub({
      "HEAD/database/schema/mysql-schema.sql": () => new Response(null),
      "HEAD/database/schema/pgsql-schema.sql": () => new Response(null),
    });
    const files = await findGithubSchemaFiles(repository(null), github);
    expect(files).toEqual([
      { ...shop, branch: null, path: "database/schema/mysql-schema.sql" },
      { ...shop, branch: null, path: "database/schema/pgsql-schema.sql" },
    ]);
    expect(github.requests.map(({ method, url }) => `${method} ${url}`)).toEqual(
      githubSchemaPaths.map((path) => `HEAD ${rawShop}/HEAD/${path}`),
    );
  });

  test("IM-16.2 a branch with slashes is found on its second reading", async () => {
    const github = fakeGithub({ "feat/orders/db/schema.rb": () => new Response(null) });
    const files = await findGithubSchemaFiles(repository("feat", "feat/orders"), github);
    expect(files).toEqual([{ ...shop, branch: "feat/orders", path: "db/schema.rb" }]);
    expect(github.requests).toHaveLength(8);
  });

  test("IM-16.2 none found has a message naming the four paths", async () => {
    await expect(findGithubSchemaFiles(repository(null), fakeGithub({}))).rejects.toMatchObject({
      problem: "schema_not_found",
    });
    for (const path of githubSchemaPaths) {
      expect(editorMessages.importDialog.github.problems.schema_not_found).toContain(path);
      expect(editorMessages.importDialog.github.schemaFiles[path]).not.toBe("");
    }
  });
});

describe("fetching a file", () => {
  test("IM-16.3 a file is fetched without cookies or a referrer", async () => {
    const github = fakeGithub({ "main/db/structure.sql": () => new Response("CREATE TABLE") });
    const bytes = await fetchGithubFile(structureFile, github);
    expect(new TextDecoder().decode(bytes)).toBe("CREATE TABLE");
    expect(github.requests).toHaveLength(1);
    expect(github.requests[0]).toMatchObject({
      method: "GET",
      options: { credentials: "omit", referrerPolicy: "no-referrer" },
    });
  });

  test("IM-16.4 the size limit is the importer's 10 MB (IM-06.2), as the message says", () => {
    expect(largestGithubFileBytes).toBe(10 * 1024 * 1024);
    expect(editorMessages.importDialog.github.problems.too_large).toContain("10 MB");
  });

  test("IM-16.4 a file over the limit by its length is refused before its body is read", async () => {
    let hasReadBody = false;
    const body = new ReadableStream<Uint8Array>(
      {
        pull: () => {
          hasReadBody = true;
        },
      },
      { highWaterMark: 0 },
    );
    const headers = { "content-length": String(largestGithubFileBytes + 1) };
    const github = fakeGithub({ "main/db/structure.sql": () => new Response(body, { headers }) });
    await expect(fetchGithubFile(structureFile, github)).rejects.toMatchObject({
      problem: "too_large",
    });
    expect(hasReadBody).toBe(false);
  });

  test("IM-16.4 a file without a length is given up once more than the limit has come", async () => {
    const megabyte = new Uint8Array(1024 * 1024);
    const bodyOf = (megabytes: number) => {
      let sentChunks = 0;
      return new ReadableStream<Uint8Array>({
        pull: (controller) => {
          if (sentChunks === megabytes) {
            controller.close();
            return;
          }
          sentChunks += 1;
          controller.enqueue(megabyte);
        },
      });
    };
    const atLimit = fakeGithub({ "main/db/structure.sql": () => new Response(bodyOf(10)) });
    const bytes = await fetchGithubFile(structureFile, atLimit);
    expect(bytes.byteLength).toBe(largestGithubFileBytes);
    const overLimit = fakeGithub({ "main/db/structure.sql": () => new Response(bodyOf(1000)) });
    await expect(fetchGithubFile(structureFile, overLimit)).rejects.toMatchObject({
      problem: "too_large",
    });
  });

  test("IM-16.5 a missing file, a refusal, an error and no network each have their problem", async () => {
    await expect(fetchGithubFile(structureFile, fakeGithub({}))).rejects.toMatchObject({
      problem: "file_not_found",
    });
    for (const [status, problem] of [
      [403, "refused"],
      [429, "refused"],
      [500, "unavailable"],
      [503, "unavailable"],
    ] as const) {
      const answer = () => new Response("no", { status });
      const github = fakeGithub({ "main/db/structure.sql": answer, "main/db/schema.rb": answer });
      await expect(fetchGithubFile(structureFile, github)).rejects.toMatchObject({ problem });
      await expect(findGithubSchemaFiles(repository("main"), github)).rejects.toMatchObject({
        problem,
      });
    }
    const noNetwork = {
      fetchFile: () => Promise.reject(new TypeError("Failed to fetch")),
      signal: new AbortController().signal,
    };
    await expect(fetchGithubFile(structureFile, noNetwork)).rejects.toMatchObject({
      problem: "unreachable",
    });
    const problemTexts = Object.values(editorMessages.importDialog.github.problems);
    expect(new Set(problemTexts).size).toBe(problemTexts.length);
  });

  test("IM-16.5 an answer that does not come is given up at the time limit", async () => {
    vi.useFakeTimers();
    const fetchFile: FetchFunction = (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason));
      });
    const signal = new AbortController().signal;
    const fetching = fetchGithubFile(structureFile, { fetchFile, signal });
    const refusal = expect(fetching).rejects.toMatchObject({ problem: "too_slow" });
    await vi.advanceTimersByTimeAsync(githubTimeLimit);
    await refusal;
  });
});
