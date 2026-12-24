import { describe, expect, test } from "vitest";

import { pageAfterSignIn, startPagePath } from "./page-after-sign-in";

const origin = "http://127.0.0.1:52411";

describe("the page after sign-in", () => {
  test("SV-04.1 next naming a path on this server opens that path with its query and hash", () => {
    expect(pageAfterSignIn("/d/some-id", origin)).toBe("/d/some-id");
    expect(pageAfterSignIn("/d/some-id?view=code#users", origin)).toBe(
      "/d/some-id?view=code#users",
    );
    expect(pageAfterSignIn("/", origin)).toBe("/");
  });

  test("SV-04.1 next naming another site opens the start page", () => {
    for (const next of [
      "https://example.com",
      "//example.com",
      "///example.com",
      "/\\example.com",
      "\\\\example.com",
      "/\t/example.com",
      "/\n/example.com",
      "javascript:alert(1)",
      "d/some-id",
      "",
      " /d/some-id",
    ]) {
      expect(pageAfterSignIn(next, origin), JSON.stringify(next)).toBe(startPagePath);
    }
  });

  test("SV-04.1 no next opens the start page", () => {
    expect(pageAfterSignIn(null, origin)).toBe(startPagePath);
  });

  test("PG-04.4 the sign-in page's hash goes along, unless next has its own", () => {
    expect(pageAfterSignIn("/", origin, "#ddl=x")).toBe("/#ddl=x");
    expect(pageAfterSignIn("/?driver=pgsql", origin, "#ddl=x")).toBe("/?driver=pgsql#ddl=x");
    expect(pageAfterSignIn(null, origin, "#ddl=x")).toBe("/#ddl=x");
    expect(pageAfterSignIn("//example.com", origin, "#ddl=x")).toBe("/#ddl=x");
    expect(pageAfterSignIn("/#dbml=y", origin, "#ddl=x")).toBe("/#dbml=y");
  });
});
