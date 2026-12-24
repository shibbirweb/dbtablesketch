import { describe, expect, test } from "vitest";

import { readDiagramLink } from "./diagram-link.ts";

const linkOf = (addressEnd: string) =>
  readDiagramLink(new URL(`https://example.test/app/${addressEnd}`));

const sql = "CREATE TABLE a (\n  b varchar(10) DEFAULT 'x & y = 100%' -- #1\n);";

describe("reading a link that holds a schema", () => {
  test("PG-04.1 PG-04.2 each key gives its decoded text", () => {
    for (const kind of ["ddl", "dbml", "gh", "patch"]) {
      expect(linkOf(`#${kind}=${encodeURIComponent(sql)}`)).toEqual({
        kind,
        text: sql,
        dialect: null,
        unknownDriver: null,
      });
    }
  });

  test("PG-04.1 a plus stays a plus, encoded line breaks are kept and = may be bare", () => {
    expect(linkOf("#ddl=SELECT%201+1%0D%0A%2B=2")).toMatchObject({
      text: "SELECT 1+1\r\n+=2",
    });
  });

  test("PG-04.1 PG-04.2 ?driver= names the dialect", () => {
    for (const [driver, dialect] of [
      ["mysql", "mysql"],
      ["mariadb", "mariadb"],
      ["pgsql", "postgresql"],
      ["sqlsrv", "sqlserver"],
      ["sqlite", "sqlite"],
    ]) {
      expect(linkOf(`?driver=${driver}#ddl=x`)).toMatchObject({ dialect, unknownDriver: null });
      expect(linkOf(`?driver=${driver}#gh=x`)).toMatchObject({ dialect, unknownDriver: null });
    }
  });

  test("PG-04.1 an unknown ?driver= leaves the dialect to detection and is named", () => {
    expect(linkOf("?driver=oracle#ddl=x")).toMatchObject({
      dialect: null,
      unknownDriver: "oracle",
    });
  });

  test("PG-04.5 no hash is no link", () => {
    expect(linkOf("")).toBeNull();
    expect(linkOf("#")).toBeNull();
    expect(linkOf("?driver=pgsql")).toBeNull();
  });

  test("PG-04.5 no known key, two keys, an empty text and a broken encoding are a wrong link", () => {
    for (const hash of [
      "#users",
      "#sql=x",
      "#DDL=x",
      "#=x",
      "#ddl",
      "#ddl=x&dbml=y",
      "#ddl=x&other=y",
      "#ddl=",
      "#ddl=%20%0A",
      "#ddl=%E0%A4%A",
      "#ddl=100%",
      "#patch=",
      "#patch=%7B%7D&ddl=x",
    ]) {
      expect(linkOf(hash), hash).toBe("wrong_link");
    }
  });
});
