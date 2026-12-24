// Every way to write a `Ref` (CM-12.1): each operator with `?` on neither, either and both sides,
// and the labels its ends show, the written order kept: the left side's first.
type RelationshipForm = { name: string; operator: string; ends: [string, string] };

export const relationshipForms: RelationshipForm[] = [
  { name: "one_to_many", operator: "<", ends: ["1", "1..*"] },
  { name: "one_to_many_left", operator: "?<", ends: ["0..1", "1..*"] },
  { name: "one_to_many_right", operator: "<?", ends: ["1", "0..*"] },
  { name: "one_to_many_both", operator: "?<?", ends: ["0..1", "0..*"] },
  { name: "many_to_one", operator: ">", ends: ["1..*", "1"] },
  { name: "many_to_one_left", operator: "?>", ends: ["0..*", "1"] },
  { name: "many_to_one_right", operator: ">?", ends: ["1..*", "0..1"] },
  { name: "many_to_one_both", operator: "?>?", ends: ["0..*", "0..1"] },
  { name: "one_to_one", operator: "-", ends: ["1", "1"] },
  { name: "one_to_one_left", operator: "?-", ends: ["0..1", "1"] },
  { name: "one_to_one_right", operator: "-?", ends: ["1", "0..1"] },
  { name: "one_to_one_both", operator: "?-?", ends: ["0..1", "0..1"] },
  { name: "many_to_many", operator: "<>", ends: ["1..*", "1..*"] },
  { name: "many_to_many_left", operator: "?<>", ends: ["0..*", "1..*"] },
  { name: "many_to_many_right", operator: "<>?", ends: ["1..*", "0..*"] },
  { name: "many_to_many_both", operator: "?<>?", ends: ["0..*", "0..*"] },
];

const tableCode = (tableName: string) =>
  [
    `Table ${tableName} {`,
    "  id int [pk]",
    ...relationshipForms.map(({ name }) => `  ${name} int`),
    "}",
  ].join("\n");

/** Two tables with a column for each form, and a `Ref` named after its form between them. */
export const relationshipFormsCode = [
  tableCode("left_side"),
  tableCode("right_side"),
  ...relationshipForms.map(
    ({ name, operator }) => `Ref ${name}: left_side.${name} ${operator} right_side.${name}`,
  ),
].join("\n\n");
