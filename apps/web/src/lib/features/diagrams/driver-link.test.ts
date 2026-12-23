import { describe, expect, test } from "vitest";

import { dialectOfDriverLink } from "./driver-link.ts";

const linkTo = (query: string) => new URL(`https://example.test/app/${query}`);

describe("driver link", () => {
  test("DB-05.1 pgsql and PostgreSQL ask for a PostgreSQL diagram", () => {
    expect(dialectOfDriverLink(linkTo("?driver=pgsql"))).toMatchObject({
      dialect: "postgresql",
      isKnown: true,
    });
    expect(dialectOfDriverLink(linkTo("?driver=PostgreSQL"))).toMatchObject({
      dialect: "postgresql",
      isKnown: true,
    });
  });

  test("DB-05.1 mysql asks for a MySQL diagram", () => {
    expect(dialectOfDriverLink(linkTo("?driver=mysql"))).toMatchObject({
      dialect: "mysql",
      isKnown: true,
    });
  });

  test("DB-02.2 mariadb asks for a MariaDB diagram", () => {
    for (const driver of ["mariadb", "MARIADB"]) {
      expect(dialectOfDriverLink(linkTo(`?driver=${driver}`))).toMatchObject({
        dialect: "mariadb",
        isKnown: true,
      });
    }
  });

  test("DB-10.1 sqlite asks for a SQLite diagram", () => {
    for (const driver of ["sqlite", "SQLite"]) {
      expect(dialectOfDriverLink(linkTo(`?driver=${driver}`))).toMatchObject({
        dialect: "sqlite",
        isKnown: true,
      });
    }
  });

  test("DB-15.1 sqlsrv asks for a SQL Server diagram", () => {
    for (const driver of ["sqlsrv", "SQLSRV"]) {
      expect(dialectOfDriverLink(linkTo(`?driver=${driver}`))).toMatchObject({
        dialect: "sqlserver",
        isKnown: true,
      });
    }
  });

  test("DB-05.1 an unknown or empty value falls back to MySQL and is not known", () => {
    expect(dialectOfDriverLink(linkTo("?driver=oracle"))).toEqual({
      dialect: "mysql",
      isKnown: false,
      driver: "oracle",
    });
    expect(dialectOfDriverLink(linkTo("?driver="))).toMatchObject({
      dialect: "mysql",
      isKnown: false,
    });
  });

  test("DB-05.1 no driver parameter is no link", () => {
    expect(dialectOfDriverLink(linkTo(""))).toBeNull();
    expect(dialectOfDriverLink(linkTo("?other=pgsql"))).toBeNull();
  });
});
