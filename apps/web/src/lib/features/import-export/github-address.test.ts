import { describe, expect, test } from "vitest";

import { parseGithubAddress, rawFileUrl } from "./github-address.ts";

const shop = { owner: "octocat", repository: "shop" };

describe("GitHub addresses", () => {
  test("IM-16.1 a repository address, with or without a branch, is forgiven what a browser adds", () => {
    const defaultBranch = { kind: "repository", ...shop, branches: [null] };
    for (const address of [
      "https://github.com/octocat/shop",
      "  https://github.com/octocat/shop/  ",
      "http://www.github.com/octocat/shop.git",
      "https://GitHub.com/octocat/shop?tab=readme-ov-file#install",
      "https://github.com/octocat/shop/tree/HEAD",
    ]) {
      expect(parseGithubAddress(address), address).toEqual(defaultBranch);
    }
    expect(parseGithubAddress("https://github.com/octocat/shop/tree/main/")).toEqual({
      ...defaultBranch,
      branches: ["main"],
    });
    expect(parseGithubAddress("https://github.com/octocat/next.js")).toMatchObject({
      repository: "next.js",
    });
  });

  test("IM-16.1 a file and a raw address name the file", () => {
    for (const address of [
      "https://github.com/octocat/shop/blob/main/db/structure.sql#L10-L20",
      "https://github.com/octocat/shop/blob/main/db/structure.sql?plain=1",
      "https://raw.githubusercontent.com/octocat/shop/main/db/structure.sql",
      "https://raw.githubusercontent.com/octocat/shop/refs/heads/main/db/structure.sql?token=A",
    ]) {
      expect(parseGithubAddress(address), address).toEqual({
        kind: "file",
        file: { ...shop, branch: "main", path: "db/structure.sql" },
      });
    }
    expect(
      parseGithubAddress("https://raw.githubusercontent.com/octocat/shop/HEAD/sql/shop.sql"),
    ).toEqual({ kind: "file", file: { ...shop, branch: null, path: "sql/shop.sql" } });
  });

  test("IM-16.4 a file's branch is uncertain when it may hold slashes", () => {
    const fileOf = (branchAndPath: string) => {
      const address = parseGithubAddress(`https://github.com/octocat/shop/blob/${branchAndPath}`);
      return address?.kind === "file" ? address.file : null;
    };
    expect(fileOf("12.x/shop.sql")).toEqual({ ...shop, branch: "12.x", path: "shop.sql" });
    const uncertainFile = {
      ...shop,
      branch: "feat",
      path: "orders/shop.sql",
      isBranchUncertain: true,
    };
    expect(fileOf("feat/orders/shop.sql")).toEqual(uncertainFile);
    // Whatever the branch is, the file asked for is the same.
    expect(rawFileUrl(uncertainFile)).toBe(
      rawFileUrl({ ...shop, branch: "feat/orders", path: "shop.sql" }),
    );
  });

  test("IM-16.1 a repository's branch with slashes is read shortest first, and not without end", () => {
    expect(parseGithubAddress("https://github.com/octocat/shop/tree/feat/orders")).toMatchObject({
      branches: ["feat", "feat/orders"],
    });
    const deepAddress = `https://github.com/octocat/shop/tree/${"a/".repeat(40)}`;
    expect(parseGithubAddress(deepAddress)).toMatchObject({ branches: { length: 5 } });
  });

  test("IM-16.1 anything else is no address", () => {
    for (const address of [
      "",
      "octocat/shop",
      "github.com/octocat/shop",
      "https://github.com",
      "https://github.com/octocat",
      "https://github.com/octocat/.git",
      "https://github.com/octocat/shop/issues/12",
      "https://github.com/octocat/shop/tree",
      "https://github.com/octocat/shop/blob/main",
      "https://github.com/octo%20cat/shop",
      "https://github.com/octocat/shop/blob/main/%E0%A4%A",
      "https://github.com/octocat/shop/blob/main/..%2F..%2Fother.sql",
      "https://raw.githubusercontent.com/octocat/shop/main",
      "https://gist.github.com/octocat/shop",
      "https://github.com.example.com/octocat/shop",
      "https://github.com@example.com/octocat/shop",
      "https://github.com:8443/octocat/shop",
      "ftp://github.com/octocat/shop",
      "javascript:alert(1)",
      "CREATE TABLE orders (id int);",
    ]) {
      expect(parseGithubAddress(address), address).toBeNull();
    }
  });

  test("IM-16.3 only raw.githubusercontent.com is asked, with every part encoded", () => {
    expect(rawFileUrl({ ...shop, branch: null, path: "db/schema.rb" })).toBe(
      "https://raw.githubusercontent.com/octocat/shop/HEAD/db/schema.rb",
    );
    const address = parseGithubAddress(
      "https://github.com/octocat/shop/blob/fix%23 2/new%3Fschema.sql",
    );
    expect(address?.kind === "file" && rawFileUrl(address.file)).toBe(
      "https://raw.githubusercontent.com/octocat/shop/fix%23%202/new%3Fschema.sql",
    );
  });
});
