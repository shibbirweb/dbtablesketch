// The words of the check editors in the Tables list (CO-20.1, CO-20.2), apart from `en.ts` since
// the editors load when they are first shown. An owner is a column (`price`) or a table.
export const checkMessages = {
  field: "Check",
  section: "Checks",
  sectionOf: (tableName: string) => `Checks of ${tableName}`,
  expressionPlaceholder: "e.g. price > 0",
  namePlaceholder: "Name (optional)",
  add: "Add check",
  addTo: (ownerName: string) => `Add check to ${ownerName}`,
  newCheckOf: (ownerName: string) => `New check of ${ownerName}`,
  checkOf: (position: number, ownerName: string) => `Check ${position} of ${ownerName}`,
  expressionOf: (checkLabel: string) => `${checkLabel}: expression`,
  nameOf: (checkLabel: string) => `${checkLabel}: name`,
  deleteCheckOf: (position: number, ownerName: string) =>
    `Delete check ${position} of ${ownerName}`,
  discard: "Discard the new check",
  // Undo labels, the same on both pages; the owner is `products.price` or `products`.
  labels: {
    added: (ownerPath: string) => `Check added to ${ownerPath}`,
    changed: (ownerPath: string) => `Check changed on ${ownerPath}`,
    deleted: (ownerPath: string) => `Check deleted from ${ownerPath}`,
  },
};
