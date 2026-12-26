// The words of SQL Server's identity columns (CO-07) in the Tables list, on the canvas and in the
// undo history, the same on both pages.
export const identityMessages = {
  /** The auto increment badge's tooltip, as the database writes it (CO-07.3). */
  badge: (seed: number, increment: number) => `IDENTITY(${seed},${increment})`,
  /** What the attributes row shows and what its button is called (CO-07.2). */
  numbers: (seed: number, increment: number) => `(${seed},${increment})`,
  changeOf: (numbers: string, columnName: string) =>
    `${numbers} Change the seed and increment of ${columnName}`,
  fieldsOf: (columnName: string) => `Seed and increment of ${columnName}`,
  seed: "Seed",
  increment: "Increment",
  seedNotWhole: "The seed must be a whole number",
  incrementNotWhole: "The increment must be a whole number",
  incrementIsZero: "The increment cannot be 0",
  // The core's words for a refused identity, for the design preview (CO-07.4).
  tableHasOne: (tableName: string, columnName: string) =>
    `Table ${tableName} already has an identity column (${columnName}); a table can have only one`,
};
