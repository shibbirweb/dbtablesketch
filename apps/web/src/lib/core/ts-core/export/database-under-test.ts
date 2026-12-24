// The database CI's `sql` job runs a test on (.github/workflows/ci.yml, the one list of supported
// versions), from the variables the job sets. SQLite needs no container: its scripts run in the
// `sqlite3` of this machine. Without the variables there is no database and the tests are skipped.
import { spawnSync } from "node:child_process";

import type { Diagram } from "@dbtablesketch/core-protocol";

export type TestedDialect = Diagram["dialect"];

export const databaseContainer = process.env.SQL_DATABASE_CONTAINER ?? "";
export const databaseDialect = process.env.SQL_DATABASE_DIALECT ?? "";
export const databaseName = process.env.SQL_DATABASE_NAME ?? "a database";
/** The port of this machine that leads to the container's database. */
export const databasePort = process.env.SQL_DATABASE_PORT ?? "";
export const isSqlite = databaseDialect === "sqlite";
export const hasDatabase = databaseContainer !== "" || isSqlite;

export type ProgramRun = { exitCode: number; output: string };

/** Runs a program to its end; the output has what it wrote to both streams. */
export function runProgram(
  program: string,
  programArguments: readonly string[],
  options: { input?: string; environment?: Record<string, string>; folder?: string } = {},
): ProgramRun {
  const run = spawnSync(program, programArguments, {
    input: options.input,
    cwd: options.folder,
    env: { ...process.env, ...options.environment },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return {
    exitCode: run.status ?? 1,
    output: `${run.stdout ?? ""}${run.stderr ?? ""}${run.error?.message ?? ""}`,
  };
}

/** Runs a program of the database's container, so its version always matches the server. */
export function runInContainer(command: readonly string[], input = ""): ProgramRun {
  return runProgram("docker", ["exec", "--interactive", databaseContainer, ...command], { input });
}

/** The container's own client; `sqlcmdOptions` are more options for SQL Server's. */
export function clientCommand(dialect: string, sqlcmdOptions = ""): string[] {
  if (dialect === "postgresql") {
    return ["psql", "--username=postgres", "--set=ON_ERROR_STOP=1", "--quiet"];
  }
  if (dialect === "sqlserver") {
    // `sqlcmd` ends at the first error (-b), keeps `$(...)` in a text as it is (-x) and trusts the
    // certificate the server made for itself (-C). It reads the script from its input; the password
    // is the container's own. Each run has a file of its own, since test files run at the same time.
    const program = `/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -b -x -C ${sqlcmdOptions}`;
    return ["sh", "-c", `script=$(mktemp) && cat > "$script" && ${program} -i "$script"`];
  }
  // MariaDB's image has its own client and no `mysql`.
  const clientName = dialect === "mariadb" ? "mariadb" : "mysql";
  return [clientName, "--user=root", "--password=root", "--batch"];
}
