// The diagram whose schema the migrations of a Blueprint draft make (EX-04.5): the exported one with
// everything the draft's comments name taken out or changed, and no other difference. A comment this
// file cannot read, or that names nothing of the diagram, is an error, so a difference is only ever
// allowed by what the user can read in the file. Only the two spellings of `inLaravelsWords` have no
// comment. For tests.
import type {
  Check,
  Column,
  ColumnType,
  Diagram,
  Enum,
  Index,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";

import { asLaravelMakesIt } from "../laravel/as-laravel-makes-it";
import { foreignKeyText } from "../refused-by-database";
import { shown } from "./blueprint-columns";
import { indexText } from "./blueprint-indexes";

const commentsHeading = "# What the draft leaves out or says otherwise than the diagram:";

/** The types Laravel makes of the words the comments name. */
const typesOfWords: Record<string, { name: string; params?: (number | string)[] }> = {
  "string:255": { name: "varchar", params: [255] },
  integer: { name: "integer" },
  text: { name: "text" },
  unsignedBigInteger: { name: "bigint" },
  ipAddress: { name: "varchar", params: [45] },
};

/** The same where SQL Server's type has another name. */
const sqlserverTypesOfWords: typeof typesOfWords = {
  text: { name: "nvarchar", params: ["max"] },
  "string:20": { name: "nvarchar", params: [20] },
  "string:2": { name: "nvarchar", params: [2] },
  "decimal:19,4": { name: "decimal", params: [19, 4] },
  "binary:8": { name: "varbinary", params: [8] },
  "dateTime:1": { name: "datetime2", params: [1] },
};

/** What needs no change here: `asLaravelMakesIt` knows it, or it is of the models alone. */
const otherComments = [
  /, which (SQL Server|\S+) refuses/,
  /, which (MariaDB|SQL Server) does not index, so it is not written$/,
  // The catalog's unique indexes are read without their conditions.
  / takes empty values as equal, since /,
  /^The relationship /,
  /^The factory has to take /,
  / are many-to-many: /,
  // The scope has left the key out already.
  /^The foreign key .* is not in this export$/,
];

/** The lines after the heading, without their `#`. */
function omissionLines(draftText: string): string[] {
  const lines = draftText.split("\n");
  const heading = lines.indexOf(commentsHeading);
  if (heading === -1) {
    return [];
  }
  const rest = lines.slice(heading + 1);
  return rest.slice(0, rest.indexOf("")).map((line) => line.replace(/^# /, ""));
}

/** The schemas the comments ask to make before the migrations run. */
export function schemasToMake(draftText: string): string[] {
  return omissionLines(draftText).flatMap(
    (line) => /^(.*): The schema has to be there before the migrations run/.exec(line)?.[1] ?? [],
  );
}

class CommentReader {
  private readonly document: Diagram;
  /** The new names, given at the end since the comments name everything as the diagram does. */
  private readonly newNames = new Map<Table | Column, string>();
  /** Taken out at the end too, since a column's comment may need the values. */
  private readonly leftOutEnums = new Set<Enum>();

  constructor(diagram: Diagram) {
    this.document = structuredClone(diagram);
  }

  read(lines: readonly string[]): Diagram {
    lines.forEach((line) => this.readLine(line));
    this.newNames.forEach((name, named) => {
      named.name = name;
    });
    const { schema } = this.document;
    schema.enums = schema.enums.filter((namedEnum) => !this.leftOutEnums.has(namedEnum));
    return this.document;
  }

  private readLine(line: string): void {
    const { schema } = this.document;
    if (/: The schema has to be there before the migrations run/.test(line)) {
      return;
    }
    const enumName = /^(.*): The enum type is left out, since a draft makes none$/.exec(line)?.[1];
    if (enumName !== undefined) {
      const isNamed = ({ name }: Enum) => shown(name) === enumName;
      this.leftOutEnums.add(schema.enums[this.position(schema.enums, isNamed, line)]!);
      return;
    }
    const tables = schema.tables.filter(({ name }) => line.startsWith(`${shown(name)}: `));
    // Of `a` and `a: b` the longer name.
    const [table] = tables.sort((first, second) => second.name.length - first.name.length);
    if (!table) {
      throw new Error(`The comment names no table: ${line}`);
    }
    this.readOmission(table, line.slice(shown(table.name).length + 2), line);
  }

  private readOmission(table: Table, what: string, line: string): void {
    if (otherComments.some((pattern) => pattern.test(what))) {
      return;
    }
    const refusedCounter = table.columns.find(({ name }) =>
      what.startsWith(`The column ${shown(name)} does not count, since `),
    );
    if (refusedCounter) {
      // Another comment may leave the first counter out too, so this one would seem to be the first.
      refusedCounter.auto_increment = false;
      return;
    }
    const newTableName = /^the table is named (.*), since Laravel cannot name it so$/.exec(what);
    if (newTableName) {
      this.newNames.set(table, newTableName[1]!);
    } else if (what.startsWith("The comment is left out, since a draft has none of a table: ")) {
      table.comment = "";
    } else if (what.startsWith("The foreign key ")) {
      this.changeForeignKey(table, what, line);
    } else if (/^The (index|unique index|primary key) /.test(what)) {
      this.changeIndex(table, what, line);
    } else if (what.startsWith("The check ")) {
      this.leaveOutCheck(table, what, line);
    } else {
      this.changeColumn(table, what, line);
    }
  }

  private changeForeignKey(table: Table, what: string, line: string): void {
    const { relationships, tables } = this.document.schema;
    const isNamed = (relationship: Relationship) => {
      const to = tables.find(({ id }) => id === relationship.to.table_id);
      return (
        relationship.from.table_id === table.id &&
        relationship.kind !== "many_to_many" &&
        to !== undefined &&
        what.startsWith(`${shown(foreignKeyText(relationship, table, to))} `)
      );
    };
    if (what.includes(" is left out, since ")) {
      // Of two that are the same the first one stays.
      relationships.splice(this.lastPosition(relationships, isNamed, line), 1);
      return;
    }
    if (what.includes(" has no actions, since ")) {
      const refused = relationships[this.position(relationships, isNamed, line)]!;
      refused.on_delete = null;
      refused.on_update = null;
      return;
    }
    const lost = this.lostWords(what, line);
    const relationship = relationships[this.position(relationships, isNamed, line)]!;
    for (const word of lost) {
      if (word === "ON DELETE SET DEFAULT") {
        relationship.on_delete = null;
      } else if (word === "ON UPDATE SET DEFAULT") {
        relationship.on_update = null;
      } else if (word !== "name") {
        throw new Error(`The comment says something new: ${line}`);
      }
    }
  }

  private changeIndex(table: Table, what: string, line: string): void {
    const isNamed = (index: Index) => what.startsWith(`${indexText(table, index)} `);
    if (what.includes(" is left out, since ")) {
      table.indexes.splice(this.lastPosition(table.indexes, isNamed, line), 1);
      return;
    }
    const lost = this.lostWords(what, line);
    const index = table.indexes[this.position(table.indexes, isNamed, line)]!;
    for (const word of lost) {
      if (word === "order") {
        index.parts.forEach((part) => {
          part.order = "asc";
        });
      } else if (word === "length") {
        index.parts.forEach((part) => {
          if ("column_id" in part) {
            delete part.length;
          }
        });
      } else if (word === "method") {
        index.method = null;
      } else if (word === "comment") {
        index.comment = "";
      } else if (word !== "name") {
        throw new Error(`The comment says something new: ${line}`);
      }
    }
  }

  private leaveOutCheck(table: Table, what: string, line: string): void {
    const isNamed = ({ name, expression }: Check) =>
      what ===
      shown(
        `The check ${name ? `${name} ` : ""}(${expression}) is left out, since a draft has no checks`,
      );
    const checks = [table.checks, ...table.columns.map((column) => column.checks)].find((each) =>
      each.some(isNamed),
    );
    if (!checks) {
      throw new Error(`The comment names nothing of the diagram: ${line}`);
    }
    checks.splice(checks.findIndex(isNamed), 1);
  }

  private changeColumn(table: Table, what: string, line: string): void {
    const columns = table.columns.filter(({ name }) => what.startsWith(`${shown(name)} `));
    const [column] = columns.sort((first, second) => second.name.length - first.name.length);
    if (!column) {
      throw new Error(`The comment names no column: ${line}`);
    }
    const change = what.slice(shown(column.name).length + 1);
    const newName = /^is named (.*), since a draft cannot name it so$/.exec(change)?.[1];
    const word = /^is written as (\S+), since /.exec(change)?.[1];
    if (newName !== undefined) {
      this.newNames.set(column, newName);
    } else if (word !== undefined) {
      this.changeType(column, word, line);
    } else if (change.startsWith("takes any text, since ")) {
      column.type =
        this.document.dialect === "sqlserver"
          ? {
              name: "nvarchar",
              // A set is a text of any length there.
              params: ["name" in column.type && column.type.name === "set" ? "max" : 255],
              array_dims: 0,
            }
          : { name: "text", params: [], array_dims: 0 };
    } else if (change.startsWith("counts from 1 by 1, since ")) {
      column.identity = null;
    } else if (change.startsWith("does not count, since ")) {
      column.auto_increment = false;
    } else if (change.startsWith("is not unsigned, since ")) {
      column.unsigned = false;
    } else if (change.startsWith("is not unique, since ")) {
      column.unique = false;
    } else if (change.startsWith("has no default, since ")) {
      column.default = null;
    } else if (change.startsWith("has no comment, since ")) {
      column.comment = "";
    } else {
      throw new Error(`The comment says something new: ${line}`);
    }
  }

  private changeType(column: Column, word: string, line: string): void {
    if (word === "enum") {
      // PostgreSQL's enum type: Laravel makes a text with a check on the same values (D8).
      const values = this.enumValues(column.type).map(
        (value) => `'${value.replaceAll("'", "''")}'`,
      );
      column.type = { name: "varchar", params: [255], array_dims: 0 };
      column.checks.push({
        id: `${column.id}-values`,
        name: null,
        expression: `${column.name} = ANY (ARRAY[${values.join(", ")}][])`,
      });
      return;
    }
    const { dialect } = this.document;
    const type = (dialect === "sqlserver" && sqlserverTypesOfWords[word]) || typesOfWords[word];
    if (!type) {
      throw new Error(`The comment names a type this test does not know: ${line}`);
    }
    column.type = { name: type.name, params: type.params ?? [], array_dims: 0 };
    column.unsigned = word.startsWith("unsigned");
  }

  private enumValues(type: ColumnType): string[] {
    if (!("enum_id" in type)) {
      return type.values ?? [];
    }
    const namedEnum = this.document.schema.enums.find(({ id }) => id === type.enum_id)!;
    return namedEnum.values.map(({ name }) => name);
  }

  private lostWords(what: string, line: string): string[] {
    const lost = / loses its ([^()]*), since a draft cannot say that$/.exec(what)?.[1];
    if (lost === undefined) {
      throw new Error(`The comment says something new: ${line}`);
    }
    return lost.split(", ");
  }

  private position<Named>(
    named: readonly Named[],
    isNamed: (each: Named) => boolean,
    line: string,
  ): number {
    const position = named.findIndex(isNamed);
    if (position === -1) {
      throw new Error(`The comment names nothing of the diagram: ${line}`);
    }
    return position;
  }

  private lastPosition<Named>(
    named: readonly Named[],
    isNamed: (each: Named) => boolean,
    line: string,
  ): number {
    this.position(named, isNamed, line);
    return named.findLastIndex(isNamed);
  }
}

/**
 * Without the names of keys, indexes and checks: Laravel gives them all, and the comments say which
 * of the diagram's are lost.
 */
export function withoutNames(diagram: Diagram): Diagram {
  const unnamed = <Named extends { name: string | null }>(each: Named): Named => ({
    ...each,
    name: null,
  });
  return {
    ...diagram,
    schema: {
      ...diagram.schema,
      tables: diagram.schema.tables.map((table) => ({
        ...table,
        indexes: table.indexes.map(unnamed),
        checks: table.checks.map(unnamed),
        columns: table.columns.map((column) => ({
          ...column,
          checks: column.checks.map(unnamed),
        })),
      })),
      relationships: diagram.schema.relationships.map(unnamed),
    },
  };
}

/**
 * What Laravel's words write otherwise with the same meaning, which no comment says (D15): SQLite's
 * `boolean` is a `tinyint(1)`, and PostgreSQL's `now()` is `CURRENT_TIMESTAMP`.
 */
function inLaravelsWords(diagram: Diagram): Diagram {
  const inWords = (column: Column): Column => {
    const { type, default: value } = column;
    if (diagram.dialect === "sqlite" && "name" in type && type.name.toLowerCase() === "boolean") {
      return { ...column, type: { ...type, name: "tinyint", params: [1] } };
    }
    const isNow =
      diagram.dialect === "postgresql" &&
      value?.kind === "expression" &&
      value.value.toLowerCase() === "now()";
    return isNow ? { ...column, default: { ...value, value: "CURRENT_TIMESTAMP" } } : column;
  };
  const tables = diagram.schema.tables.map((table) => ({
    ...table,
    columns: table.columns.map(inWords),
  }));
  return { ...diagram, schema: { ...diagram.schema, tables } };
}

export function asBlueprintMakesIt(diagram: Diagram, draftText: string): Diagram {
  const document = inLaravelsWords(new CommentReader(diagram).read(omissionLines(draftText)));
  return withoutNames(asLaravelMakesIt(document));
}
