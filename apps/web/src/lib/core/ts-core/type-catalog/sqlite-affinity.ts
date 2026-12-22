// SQLite's type affinity (DB-10.3): SQLite takes any type name and reads only the affinity the
// name gives, by the rules of https://www.sqlite.org/datatype3.html, section 3.1.
export type SqliteAffinity = "integer" | "text" | "blob" | "real" | "numeric";

/** The rules in SQLite's order: the first whose text the name contains wins. */
const affinityRules: readonly { affinity: SqliteAffinity; namesContaining: string[] }[] = [
  { affinity: "integer", namesContaining: ["int"] },
  { affinity: "text", namesContaining: ["char", "clob", "text"] },
  { affinity: "blob", namesContaining: ["blob"] },
  { affinity: "real", namesContaining: ["real", "floa", "doub"] },
];

/** The affinity SQLite gives a type name, ignoring case; no name is blob. */
export function sqliteAffinity(typeName: string): SqliteAffinity {
  const wanted = typeName.trim().toLowerCase();
  if (wanted === "") {
    return "blob";
  }
  const matchingRule = affinityRules.find((rule) =>
    rule.namesContaining.some((part) => wanted.includes(part)),
  );
  return matchingRule?.affinity ?? "numeric";
}
