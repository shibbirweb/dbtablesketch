import type { Dialect } from "@dbtablesketch/core-protocol";

/** The address parameter of a driver link: `/app/?driver=pgsql` (DB-05.1). */
export const driverSearchParameter = "driver";

/** `?driver=` values (DB-05.1, DB-02.2, DB-10.1, DB-15.1, plan D5); matched without case. */
const dialectsByDriver: Record<string, Dialect> = {
  pgsql: "postgresql",
  postgresql: "postgresql",
  mysql: "mysql",
  mariadb: "mariadb",
  sqlite: "sqlite",
  sqlsrv: "sqlserver",
};

/** The `?driver=` value a link the app makes has for each dialect (CM-11.1). */
export const driverOfDialect: Record<Dialect, string> = {
  postgresql: "pgsql",
  mysql: "mysql",
  mariadb: "mariadb",
  sqlite: "sqlite",
  sqlserver: "sqlsrv",
};

export type DriverLink = {
  dialect: Dialect;
  /** Whether the value is one this app knows; an unknown one gives MySQL with a notice. */
  isKnown: boolean;
  /** The value as typed. */
  driver: string;
};

/** The dialect a driver link asks for; null when there is no link. An unknown value is MySQL. */
export function dialectOfDriverLink(url: {
  searchParams: Pick<URLSearchParams, "get">;
}): DriverLink | null {
  const driver = url.searchParams.get(driverSearchParameter);
  if (driver === null) {
    return null;
  }
  const dialect = dialectsByDriver[driver.toLowerCase()];
  if (dialect === undefined) {
    return { dialect: "mysql", isKnown: false, driver };
  }
  return { dialect, isKnown: true, driver };
}
