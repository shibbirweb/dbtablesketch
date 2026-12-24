import { describe, expect, test } from "vitest";

import {
  isPlaygroundPage,
  pageAfterSignIn,
  playgroundPageForLink,
  startPagePath,
} from "./page-after-sign-in";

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

describe("a link opened signed out while the playground is open", () => {
  test("PG-04.4 a link on the start page opens in the playground with its query and hash", () => {
    expect(playgroundPageForLink("/", origin, "#ddl=x")).toBe("/draw#ddl=x");
    expect(playgroundPageForLink("/?driver=pgsql", origin, "#ddl=a%20b")).toBe(
      "/draw?driver=pgsql#ddl=a%20b",
    );
    expect(playgroundPageForLink(null, origin, "#ddl=x")).toBe("/draw#ddl=x");
  });

  test("PG-04.4 without a link, or for another page, the visitor signs in", () => {
    expect(playgroundPageForLink("/", origin, "")).toBeNull();
    expect(playgroundPageForLink("/", origin, "#")).toBeNull();
    expect(playgroundPageForLink("/d/some-id", origin, "#ddl=x")).toBeNull();
    expect(playgroundPageForLink("/draw", origin, "#ddl=x")).toBeNull();
  });
});

test("PG-01.5 the playground's pages are /draw and what is below it", () => {
  for (const path of ["/draw", "/draw/d/some-id", "/draw?driver=pgsql", "/draw#ddl=x"]) {
    expect(isPlaygroundPage(path), path).toBe(true);
  }
  for (const path of ["/", "/drawing", "/d/draw"]) {
    expect(isPlaygroundPage(path), path).toBe(false);
  }
});
