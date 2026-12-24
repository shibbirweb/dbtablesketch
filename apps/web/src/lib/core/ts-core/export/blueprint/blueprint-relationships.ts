// The foreign keys and relationships of a Laravel Blueprint draft (EX-04.3, EX-04.6). Blueprint 2.13
// makes a `belongsTo` of every column with `foreign:` and of every `uuid` column that ends with
// `_id`, and names its methods itself, so a key stands only where the migration and the model come
// out right; what does not is named in the omissions.
import type { Diagram, Id, ReferentialAction, Relationship } from "@dbtablesketch/core-protocol";

import { CascadeTree, refusesCascadePaths, type KeyActions } from "../../validation/cascade-tree";
import { dialectDisplayNames } from "../dialect-display-names";
import type { LaravelDialect } from "../laravel/laravel-column-types";
import { impliedName, isForeignKey } from "../laravel/laravel-keys";
import { primaryKeyColumnIds } from "../primary-key";
import { foreignKeyText } from "../refused-by-database";
import { manyToManyText } from "../sql/write-sql";
import { draftValue, shown } from "./blueprint-columns";
import { defaultSchemaName } from "./blueprint-comments";
import { definitionOf, entryOf, type DraftTable } from "./draft-table";
import { plainModelName, regularPluralOf, singularOf, snakeName } from "./model-names";

/** The word of each action; Blueprint has none for `SET DEFAULT`. */
const actionWords: Record<ReferentialAction, string | null> = {
  cascade: "cascade",
  restrict: "restrict",
  set_null: "null",
  no_action: "no_action",
  set_default: null,
};

/** The methods a model has already that a table or a column may be named like. */
const modelMethods =
  "append boot booted booting casts created creating decrement delete deleted deleting destroy except " +
  "factory fill fillable fresh guard increment is load observe on only push query refresh reguard " +
  "replicate replicating retrieved save saved saving through touch touches unguard unguarded update " +
  "updated updating with";

/** A foreign key over one column, by the draft's names. */
type DraftKey = {
  from: DraftTable;
  to: DraftTable;
  columnName: string;
  /** The table it names, without the schema the database looks in by itself. */
  tableName: string;
  /** The column it names. */
  toColumnName: string;
};

/** What a method is called in PHP, which reads its letters in any case. */
const methodKey = (name: string): string =>
  name.replace(/[^\p{Alphabetic}\p{N}]/gu, "").toLowerCase();

/** Whether PHP takes the name, in camel case, for a method or a class. */
const isPhpName = (name: string): boolean =>
  /^[\p{Alphabetic}\p{N}_]+$/u.test(name) && /^_*[^\p{N}_]/u.test(name);

/** What Blueprint names the relationship of a column: the text before the last `_id`. */
function relationshipName(columnName: string): string {
  const end = columnName.lastIndexOf("_id");
  return end === -1 ? columnName : columnName.slice(0, end);
}

/** Whether an entry can name the relationship of the column, which Blueprint finds by `<name>_id`. */
const isNamedByEntry = (columnName: string): boolean =>
  columnName.endsWith("_id") && columnName === columnName.toLowerCase();

/** Whether Laravel finds the column by the name of the relationship's method. */
const isFoundByMethod = (columnName: string): boolean =>
  isNamedByEntry(columnName) && !/^_|_[^a-z]/.test(columnName);

/**
 * Whether Blueprint leaves the table of a `uuid` key to Laravel, which takes the plural of the
 * column's name and its `id`, and that may be another one.
 */
function isTableGuessedWrong({ columnName, tableName, toColumnName }: DraftKey): boolean {
  if (!columnName.endsWith(`_${toColumnName}`)) {
    return false;
  }
  const start = columnName.slice(0, -toColumnName.length - 1);
  const lowerTableName = tableName.toLowerCase();
  if (![lowerTableName, singularOf(lowerTableName)].includes(start.toLowerCase())) {
    return false;
  }
  const lastWord = start.slice(start.lastIndexOf("_") + 1);
  const plural = regularPluralOf(lastWord);
  return (
    toColumnName !== "id" ||
    plural === null ||
    `${start.slice(0, start.length - lastWord.length)}${plural}` !== tableName
  );
}

/** Whether the definition is of the type whose key Blueprint makes with the column. */
const isUuid = (definition: string): boolean => /^uuid( |$)/.test(definition);

class RelationshipWriter {
  /** The methods of each model, with the column or relationship each is of. */
  private readonly methods = new Map<DraftTable, Map<string, string>>();
  private readonly columnKeys = new Map<DraftTable, Set<string>>();
  private readonly tablePositions: ReadonlyMap<DraftTable, number>;
  private readonly cascades: CascadeTree;

  constructor(
    private readonly drafts: ReadonlyMap<Id, DraftTable>,
    private readonly laravel: LaravelDialect,
    private readonly lateForeignKeys: ReadonlySet<Id>,
  ) {
    this.tablePositions = new Map([...drafts.values()].map((draft, position) => [draft, position]));
    this.cascades = new CascadeTree(drafts.size);
    for (const draft of drafts.values()) {
      const methods = new Map(modelMethods.split(" ").map((name) => [name, ""]));
      for (const { key, definition } of draft.entries) {
        const name = relationshipName(key);
        const isMade = key.endsWith("_id") && definition && isUuid(definition);
        if (isMade && isPhpName(name) && !methods.has(methodKey(name))) {
          methods.set(methodKey(name), key);
        }
      }
      this.methods.set(draft, methods);
      this.columnKeys.set(draft, new Set([...draft.columnNames.values()].map(methodKey)));
    }
  }

  /** Writes the foreign key on its column, or says why not; gives the key when both models get it. */
  addForeignKey(relationship: Relationship, from: DraftTable, to: DraftTable): DraftKey | null {
    const text = shown(foreignKeyText(relationship, from.table, to.table));
    const leaveOut = (reason: string) => {
      from.omissions.push(`${text} is left out, since ${reason}`);
    };
    const [columnId = "", ...otherColumnIds] = relationship.from.column_ids;
    const columnName = from.columnNames.get(columnId);
    const toColumnName = to.columnNames.get(relationship.to.column_ids[0] ?? "");
    if (otherColumnIds.length > 0 || columnName === undefined || toColumnName === undefined) {
      leaveOut("a draft has only keys of one column");
      return null;
    }
    const entry = entryOf(from, columnName);
    if (!entry?.definition || columnName === "id") {
      leaveOut(`Blueprint makes no key of a column named ${columnName}`);
      return null;
    }
    if (/^uuid:| foreign:/.test(entry.definition)) {
      leaveOut(`${columnName} is a key already`);
      return null;
    }
    const schemaStart = `${defaultSchemaName(this.laravel)}.`;
    const ownTableName = to.model.tableName;
    const tableName = ownTableName.startsWith(schemaStart)
      ? ownTableName.slice(schemaStart.length)
      : ownTableName;
    const key: DraftKey = { from, to, columnName, tableName, toColumnName };
    const reason = this.reasonWithoutKey(key, relationship);
    if (reason !== null) {
      leaveOut(reason);
      return this.keepsRelationship(key, entry.definition) ? this.nameModel(key) : null;
    }
    const belongsTo = this.belongsTo(key);
    // Of a `uuid` column Blueprint makes the method with a key and without one.
    const isMadeAnyway =
      isUuid(entry.definition) && columnName.endsWith("_id") && toColumnName === "id";
    if (belongsTo === null && !isMadeAnyway) {
      leaveOut("the model has another method of the name it gets");
      return null;
    }
    if (belongsTo) {
      from.relationships.belongsTo.push(belongsTo);
    }
    if (isUuid(entry.definition)) {
      entry.definition = this.uuidWithKey(key, entry.definition);
    }
    entry.definition += ` foreign:${draftValue(`${tableName}.${toColumnName}`)}`;
    if (plainModelName(tableName) !== to.model.name) {
      from.omissions.push(
        `The factory has to take ${to.model.name} for ${columnName}, since Blueprint names another model`,
      );
    }
    const lost = relationship.name ? ["name"] : [];
    const { on_delete, on_update } = this.writtenActions(relationship, from, to, text);
    for (const [word, sql, action] of [
      ["onDelete", "ON DELETE", on_delete],
      ["onUpdate", "ON UPDATE", on_update],
    ] as const) {
      const isRestrict = action === "restrict" && !this.laravel.sql.hasRestrict;
      const actionWord = action && actionWords[isRestrict ? "no_action" : action];
      if (actionWord) {
        entry.definition += ` ${word}:${actionWord}`;
      } else if (action) {
        lost.push(`${sql} SET DEFAULT`);
      }
    }
    if (lost.length > 0) {
      from.omissions.push(`${text} loses its ${lost.join(", ")}, since a draft cannot say that`);
    }
    return key;
  }

  /** The key's actions, or none when the database refuses them with those of the keys before. */
  private writtenActions(
    { on_delete, on_update }: Relationship,
    from: DraftTable,
    to: DraftTable,
    text: string,
  ): KeyActions {
    const { dialect } = this.laravel;
    // The draft has no `SET DEFAULT`, so it closes nothing.
    const said = (action: ReferentialAction | null) => (action === "set_default" ? null : action);
    const conflict =
      refusesCascadePaths(dialect) &&
      this.cascades.join(this.tablePositions.get(to)!, this.tablePositions.get(from)!, {
        on_delete: said(on_delete),
        on_update: said(on_update),
      });
    if (!conflict) {
      return { on_delete, on_update };
    }
    from.omissions.push(
      `${text} has no actions, since ${dialectDisplayNames[dialect]} refuses a second path of actions to a table`,
    );
    return { on_delete: null, on_update: null };
  }

  /** Why the migrations could not make the key, or null when they do. */
  private reasonWithoutKey(key: DraftKey, { id }: Relationship): string | null {
    const { from, to, columnName, tableName, toColumnName } = key;
    const { sql, dialect, hasUnsigned: isMysqlFamily, namesPrimaryKeys } = this.laravel;
    if (tableName.includes(".")) {
      return "a draft names no schema in a key";
    }
    if (![columnName, tableName, toColumnName].every(isPhpName)) {
      return "a draft cannot name it";
    }
    if (this.lateForeignKeys.has(id)) {
      return `${shown(to.table.name)} is made later`;
    }
    if (from === to && !this.isKeyThereAtOnce(to, toColumnName)) {
      return `Blueprint makes it before the key of ${toColumnName}`;
    }
    const isNameTooLong =
      impliedName(from.model.tableName, [columnName], "foreign").length > sql.maximumNameLength;
    if ((isMysqlFamily || namesPrimaryKeys) && isNameTooLong) {
      return `the name Laravel gives it is too long for ${dialectDisplayNames[dialect]}`;
    }
    return isUuid(definitionOf(from, columnName)) && isTableGuessedWrong(key)
      ? `Blueprint may take ${columnName} for a key to another table`
      : null;
  }

  /** Whether the key a table's foreign key to itself names is made with the table. */
  private isKeyThereAtOnce({ table, ...draft }: DraftTable, toColumnName: string): boolean {
    const { sql, hasUnsigned: isMysqlFamily } = this.laravel;
    if (sql.foreignKeysInTable) {
      return true;
    }
    const primaryKey = primaryKeyColumnIds(table);
    const isPrimaryKey =
      primaryKey.length === 1 && draft.columnNames.get(primaryKey[0]!) === toColumnName;
    // MySQL's tables are made with their primary key, the others only with a counting one.
    return (
      isPrimaryKey &&
      (isMysqlFamily ||
        /^(id|\w*ncrements)( |$)| autoIncrement/.test(
          definitionOf({ table, ...draft }, toColumnName),
        ))
    );
  }

  /** Whether the models can have the relationship without the key: `uuid:User` names the model. */
  private keepsRelationship({ from, columnName, toColumnName }: DraftKey, definition: string) {
    const name = relationshipName(columnName);
    return (
      isUuid(definition) &&
      toColumnName === "id" &&
      isFoundByMethod(columnName) &&
      isPhpName(name) &&
      this.methods.get(from)!.get(methodKey(name)) === columnName
    );
  }

  private nameModel(key: DraftKey): DraftKey {
    const entry = entryOf(key.from, key.columnName)!;
    entry.definition = `uuid:${key.to.model.name}${(entry.definition || "").slice("uuid".length)}`;
    return key;
  }

  /**
   * The entry of the key under `belongsTo:`, an empty text where Blueprint makes the relationship of
   * the column alone, or null when the model would have two methods of one name.
   */
  private belongsTo(key: DraftKey): string | null {
    const { from, to, columnName, tableName, toColumnName } = key;
    const { name: modelName } = to.model;
    const methods = this.methods.get(from)!;
    const name = relationshipName(columnName);
    const isFree = (method: string) => {
      const owner = methods.get(methodKey(method));
      return isPhpName(method) && (owner === undefined || owner === columnName);
    };
    if (toColumnName === "id" && isNamedByEntry(columnName)) {
      // The other form names the method after the model.
      const forms = [
        { method: name, entry: snakeName(modelName) === name ? modelName : `${modelName}:${name}` },
        { method: modelName, entry: `${modelName}.id:${name}` },
      ].filter(({ method }) => isFree(method));
      const columnKeys = this.columnKeys.get(from)!;
      const form = forms.find(({ method }) => !columnKeys.has(methodKey(method))) ?? forms[0];
      if (!form) {
        return null;
      }
      methods.set(methodKey(form.method), columnName);
      if (form.method !== name || !isFoundByMethod(columnName)) {
        this.sayCall(from, to, "belongsTo", modelName, [columnName]);
      }
      return form.entry;
    }
    const method = toColumnName === "id" ? name : singularOf(tableName.toLowerCase());
    if (!isFree(method)) {
      return null;
    }
    methods.set(methodKey(method), columnName);
    const columns = toColumnName === "id" ? [columnName] : [columnName, toColumnName];
    if (toColumnName === "id" || plainModelName(tableName) !== modelName) {
      this.sayCall(from, to, "belongsTo", modelName, columns);
    }
    return "";
  }

  /** Says the call of a relationship that Blueprint makes without its columns. */
  private sayCall(
    draft: DraftTable,
    other: DraftTable,
    word: string,
    modelName: string,
    columnNames: readonly string[],
  ): void {
    const callArguments = [
      `${modelName}::class`,
      ...columnNames.map((columnName) => `'${columnName}'`),
    ];
    draft.omissions.push(
      `The relationship to ${shown(other.table.name)} has to be ${word}(${callArguments.join(", ")}) in the model, since a draft cannot say its column`,
    );
  }

  /**
   * The definition of a `uuid` column that gets a key: Blueprint puts the other modifiers behind the
   * key, where Laravel does not read them.
   */
  private uuidWithKey({ from, columnName }: DraftKey, definition: string): string {
    for (const word of ["default", "comment"]) {
      if (definition.includes(` ${word}:`)) {
        from.omissions.push(`${columnName} has no ${word}, since Blueprint loses it on a uuid key`);
      }
    }
    for (const word of ["primary", "unique"]) {
      if (definition.endsWith(` ${word}`)) {
        from.indexes.push({ word, columnNames: [columnName] });
      }
    }
    return definition.startsWith("uuid nullable") ? "uuid nullable" : "uuid";
  }

  /** Says which methods Blueprint makes of `uuid` columns that PHP cannot read or a model has. */
  sayRefusedMethods(): void {
    for (const [draft, methods] of this.methods) {
      const named = new Set(methods.values());
      for (const { key, definition } of draft.entries) {
        if (key.endsWith("_id") && definition && /^uuid\b/.test(definition) && !named.has(key)) {
          draft.omissions.push(
            `The relationship Blueprint makes of ${shown(key)} has to be named otherwise in the model, which cannot have its method`,
          );
        }
      }
    }
  }

  /** Adds the other side of a key, `hasMany` or `hasOne`, to the model it names. */
  addOtherSide(
    { from, to, columnName, toColumnName }: DraftKey,
    { kind }: Relationship,
    isOneOfSeveral: boolean,
  ): void {
    const word = kind === "one_to_one" ? "hasOne" : "hasMany";
    const { name: modelName } = from.model;
    const isFoundByModel = `${snakeName(to.model.name)}_id` === columnName;
    const childName = snakeName(modelName);
    const longName = `${relationshipName(columnName)}_${childName}`;
    const forms =
      toColumnName === "id"
        ? [
            ...(isOneOfSeveral && !isFoundByModel ? [] : [{ method: childName, entry: modelName }]),
            { method: longName, entry: `${modelName}:${longName}` },
          ]
        : [{ method: childName, entry: `${childName}.${toColumnName}:${columnName}` }];
    const methods = this.methods.get(to)!;
    const columnKeys = this.columnKeys.get(to)!;
    const keysOf = (method: string): string[] => {
      const start = method.slice(0, method.lastIndexOf("_") + 1);
      const lastWord = method.slice(start.length);
      const plural = word === "hasOne" ? lastWord : regularPluralOf(lastWord);
      // Of a plural that is not known, the ones it may be.
      const names =
        plural === null
          ? [method, `${method}s`, `${method}es`, from.table.name]
          : [`${start}${plural}`];
      return names.map(methodKey);
    };
    const form = forms.find(({ method }) =>
      keysOf(method).every((key) => !methods.has(key) && !columnKeys.has(key)),
    );
    if (!form) {
      to.omissions.push(
        `The relationship to ${shown(from.table.name)} by ${columnName} is left out, since the model has another of its name`,
      );
      return;
    }
    keysOf(form.method).forEach((key) => methods.set(key, form.entry));
    to.relationships[word].push(form.entry);
    if (toColumnName === "id" && !isFoundByModel) {
      this.sayCall(to, from, word, modelName, [columnName]);
    }
  }
}

/**
 * Adds the foreign keys and relationships to the models. `document` is the export without what the
 * database refuses, `wholeDocument` has the tables outside of it too, and `lateForeignKeys` are the
 * ones whose table is made after theirs.
 */
export function addRelationships(
  drafts: ReadonlyMap<Id, DraftTable>,
  document: Diagram,
  wholeDocument: Diagram,
  laravel: LaravelDialect,
  lateForeignKeys: ReadonlySet<Id>,
): void {
  const writer = new RelationshipWriter(drafts, laravel, lateForeignKeys);
  const exported = new Map(document.schema.relationships.map((each) => [each.id, each]));
  const wholeTables = new Map(wholeDocument.schema.tables.map((table) => [table.id, table]));
  const written: { key: DraftKey; relationship: Relationship }[] = [];
  for (const wholeRelationship of wholeDocument.schema.relationships) {
    const from = drafts.get(wholeRelationship.from.table_id);
    const to = drafts.get(wholeRelationship.to.table_id);
    const toTable = wholeTables.get(wholeRelationship.to.table_id);
    if (!from || !toTable) {
      continue;
    }
    const relationship = exported.get(wholeRelationship.id);
    if (!isForeignKey(wholeRelationship)) {
      if (to) {
        from.omissions.push(shown(manyToManyText(from.table, toTable)));
      }
    } else if (!to || !relationship) {
      const text = foreignKeyText(wholeRelationship, from.table, toTable);
      from.omissions.push(
        shown(`${text} is left out, since ${toTable.name} is not in this export`),
      );
    } else {
      const key = writer.addForeignKey(relationship, from, to);
      if (key) {
        written.push({ key, relationship });
      }
    }
  }
  for (const { key, relationship } of written) {
    const isOneOfSeveral = written.some(
      ({ key: other }) => other !== key && other.from === key.from && other.to === key.to,
    );
    writer.addOtherSide(key, relationship, isOneOfSeveral);
  }
  writer.sayRefusedMethods();
}
