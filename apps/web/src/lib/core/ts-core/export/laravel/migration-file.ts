// One migration file as `php artisan make:migration` writes it in Laravel 13 (EX-03.1): an anonymous
// class whose `up()` and `down()` run with foreign key checks off (EX-03.3).
import type { ExportedFile } from "../exporter";
import { phpCommentLines, phpText } from "./php-text";

/**
 * Lines of PHP that belong together. A line may hold line breaks of its own, inside a PHP string, so
 * only its start may be indented.
 */
export type PhpBlock = readonly string[];

export type Migration = {
  /** What the file name says after the time, `create_users_table`. */
  name: string;
  /** Texts for the `//` lines at the top of the file. */
  comments: readonly string[];
  up: readonly PhpBlock[];
  down: readonly PhpBlock[];
};

export function indented(lines: PhpBlock, depth: number): string[] {
  return lines.map((line) => `${"    ".repeat(depth)}${line}`);
}

/** `Schema::create('users', function (Blueprint $table) { ... });`. */
export function schemaCall(
  method: "create" | "table",
  tableName: string,
  lines: PhpBlock,
): string[] {
  return [
    `Schema::${method}(${phpText(tableName)}, function (Blueprint $table) {`,
    ...indented(lines.length > 0 ? lines : ["//"], 1),
    "});",
  ];
}

/** Whether PDO finds a `?` to fill in with a value: one that is outside of the SQL's quotes. */
export function hasPlaceholder(sql: string): boolean {
  return sql.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, "").includes("?");
}

/**
 * `DB::statement('...');` for one SQL statement, without the `;` it may end with. SQL that PDO would
 * find a placeholder in runs with `DB::unprepared`, which reads none.
 */
export function databaseStatement(sql: string): string {
  const method = hasPlaceholder(sql) ? "unprepared" : "statement";
  return `DB::${method}(${phpText(sql.replace(/;$/, ""))});`;
}

function methodLines(comment: string, name: string, blocks: readonly PhpBlock[]): string[] {
  const body = [
    ["Schema::disableForeignKeyConstraints();"],
    ...blocks.filter((block) => block.length > 0),
    ["Schema::enableForeignKeyConstraints();"],
  ];
  return [
    ...indented(["/**", ` * ${comment}`, " */", `public function ${name}(): void`, "{"], 1),
    ...body.flatMap((block, position) => [...(position > 0 ? [""] : []), ...indented(block, 2)]),
    ...indented(["}"], 1),
  ];
}

export function migrationText({ comments, up, down }: Migration): string {
  const methods = [
    ...methodLines("Run the migrations.", "up", up),
    "",
    ...methodLines("Reverse the migrations.", "down", down),
  ];
  const isUsed = (name: string) => methods.some((line) => line.includes(name));
  return [
    "<?php",
    "",
    ...comments.flatMap(phpCommentLines),
    "",
    "use Illuminate\\Database\\Migrations\\Migration;",
    ...(isUsed("Blueprint $table") ? ["use Illuminate\\Database\\Schema\\Blueprint;"] : []),
    ...(isUsed("DB::") ? ["use Illuminate\\Support\\Facades\\DB;"] : []),
    "use Illuminate\\Support\\Facades\\Schema;",
    "",
    "return new class extends Migration",
    "{",
    ...methods,
    "};",
    "",
  ].join("\n");
}

/** `2026_12_23_101500`, in UTC. */
function fileTime(milliseconds: number): string {
  const [date = "", time = ""] = new Date(milliseconds).toISOString().split("T");
  return `${date.replaceAll("-", "_")}_${time.slice(0, 8).replaceAll(":", "")}`;
}

/** A name for a file: small letters, digits and `_`, everything else as `_`. */
function safeFileName(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => letter.toLowerCase()).replace(/[^a-z0-9_]/gu, "_");
}

/** The files in the order they run in, one second apart from the time of the export (EX-03.1). */
export function migrationFiles(
  migrations: readonly Migration[],
  exportedAt: number,
): ExportedFile[] {
  const takenNames = new Set<string>();
  return migrations.map((migration, position) => {
    const fileName = freeName(safeFileName(migration.name), takenNames);
    const time = fileTime(exportedAt + position * 1000);
    return {
      path: `database/migrations/${time}_${fileName}.php`,
      text: migrationText(migration),
    };
  });
}

/** The name, or with `_2`, `_3` and so on when it is taken in any letter case; it is taken then. */
export function freeName(wantedName: string, takenNames: Set<string>): string {
  let name = wantedName;
  for (let number = 2; takenNames.has(name.toLowerCase()); number++) {
    name = `${wantedName}_${number}`;
  }
  takenNames.add(name.toLowerCase());
  return name;
}
