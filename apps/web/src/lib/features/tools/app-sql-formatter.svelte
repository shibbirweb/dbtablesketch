<script lang="ts">
  // The SQL formatter with a core of its own, its remembered options and the way to SQL to diagram
  // (TL-01.6). The app and the design preview differ in the addresses only.
  import { untrack } from "svelte";

  import { goto } from "$app/navigation";

  import { appVersion } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";

  import { handOverToolText, takeHandedOverText } from "./handed-over-text.ts";
  import SqlFormatterPage from "./sql-formatter-page.svelte";
  import { SqlFormatterPreferences } from "./sql-formatter-preferences.svelte.ts";
  import type { ToolText } from "./tool-pages.ts";

  type Props = {
    /** The resolved address of the tools list. */
    toolsHref: string;
    /** The resolved address of SQL to diagram. */
    sqlToDiagramHref: string;
  };

  let { toolsHref, sqlToDiagramHref }: Props = $props();

  const preferences = new SqlFormatterPreferences();
  const enteredBefore = untrack(() => takeHandedOverText("sql-formatter"));

  async function startSession(): Promise<CoreSession> {
    const session = new CoreSession(startCoreWorker());
    await session.start(appVersion);
    return session;
  }

  async function turnIntoDiagram(formatted: ToolText, enteredText: string) {
    handOverToolText("sql-to-diagram", formatted);
    // Back finds the text as it was entered.
    handOverToolText("sql-formatter", { text: enteredText, dialect: formatted.dialect });
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller
    await goto(sqlToDiagramHref);
  }
</script>

<SqlFormatterPage
  {toolsHref}
  {startSession}
  {preferences}
  initialText={enteredBefore?.text ?? null}
  onTurnIntoDiagram={turnIntoDiagram}
/>
