// Every format of the export dialog downloads from the real editor (EX-11.2), under the name the
// dialog shows and with its media type; SQL from a diagram of each dialect, since a format of
// another dialect asks to switch first (EX-11.3).
import { test } from "@playwright/test";

import { openSample } from "./canvas-behavior-pages";
import { generateDiagram, openDiagramFile } from "./canvas-diagrams";
import { downloadEveryFormat, downloadSql } from "./export-every-format-pages";

test("EX-11.2 every format downloads with the name the dialog shows and its media type", async ({
  page,
}) => {
  await openSample(page, "real");
  await downloadEveryFormat(page);
});

const sqlFormats = [
  { dialect: "mysql", formatLabel: "MySQL" },
  { dialect: "mariadb", formatLabel: "MariaDB" },
  { dialect: "postgresql", formatLabel: "PostgreSQL" },
  { dialect: "sqlserver", formatLabel: "SQL Server" },
  { dialect: "sqlite", formatLabel: "SQLite" },
];

for (const { dialect, formatLabel } of sqlFormats) {
  test(`EX-11.2 a ${formatLabel} diagram downloads as SQL with the name shown and its media type`, async ({
    page,
  }) => {
    await openDiagramFile(page, generateDiagram(2, { dialect }));
    await downloadSql(page, formatLabel);
  });
}
