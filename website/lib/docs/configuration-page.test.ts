// The configuration page of the user docs has a row for every setting of the server, with the
// server's own default, and no row for a setting that does not exist.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const repositoryFolder = join(import.meta.dir, "..", "..", "..");
const settingsSource = readFileSync(
  join(repositoryFolder, "crates", "dbtablesketch-server", "src", "config.rs"),
  "utf8",
);
const configurationPage = readFileSync(
  join(repositoryFolder, "docs", "wiki", "self-hosting", "configuration.md"),
  "utf8",
);

type Setting = { variable: string; defaultText: string };

/** What the page says for a setting whose default is not a value. */
const notSet = "Not set";

/** Every `SettingDefinition` constant in `config.rs`, as the page should show it. */
function settingsOfTheServer(source: string): Setting[] {
  const definitions = source.matchAll(
    /^pub const \w+_SETTING: SettingDefinition = SettingDefinition \{([\s\S]*?)^\};/gm,
  );
  return [...definitions].map(([, definition = ""]) => {
    const variable = /variable: "([^"]+)"/.exec(definition)?.[1] ?? "";
    const defaultValue = /SettingDefault::Value\("([^"]*)"\)/.exec(definition)?.[1];
    return { variable, defaultText: defaultValue === undefined ? notSet : `\`${defaultValue}\`` };
  });
}

/** The variable and default of each row of the table under "Every setting". */
function settingsOnThePage(page: string): Setting[] {
  const section = page.split(/^## /m).find((part) => part.startsWith("Every setting\n")) ?? "";
  return section
    .split("\n")
    .filter((line) => line.startsWith("| `"))
    .map((line) => {
      const [variable = "", defaultText = ""] = line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim());
      return { variable: variable.replaceAll("`", ""), defaultText };
    });
}

function byVariable(first: Setting, second: Setting): number {
  return first.variable.localeCompare(second.variable);
}

describe("configuration page", () => {
  test("WS-03.4 the page has every setting of the server with its default", () => {
    const settings = settingsOfTheServer(settingsSource);
    const variablesInTheSource = new Set(settingsSource.match(/"DBTABLESKETCH_[A-Z_]+"/g));
    expect(settings.length).toBeGreaterThan(0);
    expect(settings.length).toBe(variablesInTheSource.size);
    expect(settingsOnThePage(configurationPage).toSorted(byVariable)).toEqual(
      settings.toSorted(byVariable),
    );
  });
});
