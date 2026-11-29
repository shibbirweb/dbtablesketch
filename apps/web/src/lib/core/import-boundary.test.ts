// CR-02.3: a lint rule keeps UI code away from the core's internals, so the UI can only reach the
// document through CoreClient.
import { ESLint } from "eslint";
import { describe, expect, test } from "vitest";

const repositoryRoot = new URL("../../../../../", import.meta.url).pathname;
const eslint = new ESLint({ cwd: repositoryRoot });

async function importProblems(filePath: string, source: string): Promise<string[]> {
  const [result] = await eslint.lintText(source, { filePath: `${repositoryRoot}${filePath}` });
  return (result?.messages ?? [])
    .filter((message) => message.ruleId === "no-restricted-imports")
    .map((message) => message.message);
}

describe("core import boundary", () => {
  test("CR-02.3 UI code cannot import the core's internals", async () => {
    const forbidden = [
      'import { createTypescriptCore } from "#lib/core/ts-core";',
      'import { CoreState } from "#lib/core/ts-core/core-state";',
      'import { CoreClient } from "#lib/core/core-client";',
      'import { CoreClient } from "$lib/core/core-client";',
      'import { runOperations } from "../../core/ts-core/run-operations";',
      'import { workerTransport } from "../../core/worker-transport";',
    ];
    for (const source of forbidden) {
      expect(
        await importProblems(
          "apps/web/src/lib/features/canvas/example.ts",
          `${source}\nexport {};\n`,
        ),
        source,
      ).toHaveLength(1);
    }
  });

  test("CR-02.3 UI code may import CoreClient from #lib/core, and the core may import its own parts", async () => {
    expect(
      await importProblems(
        "apps/web/src/lib/features/canvas/example.ts",
        'import { CoreClient } from "#lib/core";\nexport type Client = CoreClient;\n',
      ),
    ).toEqual([]);
    expect(
      await importProblems(
        "apps/web/src/lib/core/example.ts",
        'import { createTypescriptCore } from "./ts-core";\nexport const core = createTypescriptCore;\n',
      ),
    ).toEqual([]);
  });
});
