# Part 1: About dialog

## Goal

Help > About DBTableSketch opens an About dialog with the version, the channel, the license and links to the source code and the docs, on the preview and the real editor, from one shared component (PG-10.3, D3).

## Read first

- `README.md` (rules, base, D3).
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 70 (PG-10.3).
- `apps/web/src/lib/features/canvas-ui/shortcuts-sheet.svelte` (the dialog to copy).
- `apps/web/src/lib/app-info.ts`.

## Known facts

- Checked 2026-12-06 on `7867c66`: `app-info.ts` exports `appVersion`, `appChannel` (`__APP_VERSION__`, `__APP_CHANNEL__`, defined in `apps/web/vite.config.ts:41` and `:42` from `apps/web/package.json`'s version and `PUBLIC_APP_CHANNEL`, `dev` by default), `sourceCodeUrl` and `docsUrl`.
- The Help menu lists `help.keyboardShortcuts`, `help.docs`, `help.about` for both editors (`features/shell/menu-bar.svelte:105`); `help.about` is already a `CommandId` (`commands/command-registry.ts:68`) and its label is `messages.menus.about`, "About DBTableSketch" (`i18n/en.ts:345`).
- The preview registers `{ id: "help.about", label: labels.about }` with no `run` (`features/design-preview/preview-editor.svelte:570`); the real editor registers no `help.about` command (`commands/editor-commands.ts:511` to `:522` has the two other Help commands).
- The shortcuts sheet is wired the same way on both pages: real editor state `isShortcutsSheetOpen` (`features/shell/diagram-editor.svelte:258`), the option `openShortcutsSheet` (`:318`, declared in `editor-commands.ts:43`, destructured at `:104`, used at `:516`), the component rendered at `diagram-editor.svelte:1062`; preview state `isShortcutsDialogOpen` (`design-preview/editor-preview-state.svelte.ts:68`), rendered through `design-preview/shortcuts-dialog.svelte` at `preview-editor.svelte:975`.
- The e2e build uses `PUBLIC_APP_CHANNEL: "dev"` (`apps/web/playwright.config.ts:50`). The NV-11.1 test (`tests/e2e/canvas-behavior.spec.ts:625` to `:640`) opens a Help item on both sides.

## Code

- Files:
  - `apps/web/src/lib/features/canvas-ui/about-dialog.svelte` (new), copying `shortcuts-sheet.svelte`'s `Dialog.Root` / `Dialog.Content` / `Dialog.Header` structure, `Dialog.Content class="sm:max-w-md"`:
    ```svelte
    <script lang="ts">
      // Help > About DBTableSketch (PG-10.3): the version, the channel, the license and links to the
      // source code and the docs. Shared by the preview and the real editor.
      import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
      import { appChannel, appVersion, docsUrl, sourceCodeUrl } from "#lib/app-info.ts";
      import { messages } from "#lib/i18n/en.ts";
      let { isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (isOpen: boolean) => void } = $props();
      const labels = messages.aboutDialog;
    </script>
    <Dialog.Root open={isOpen} {onOpenChange}>
      <Dialog.Content class="sm:max-w-md">
        <Dialog.Header>
          <Dialog.Title>{labels.title}</Dialog.Title>
          <Dialog.Description class="text-sm text-muted-foreground">{labels.description}</Dialog.Description>
        </Dialog.Header>
        <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm" data-testid="about-details">
          <dt class="text-muted-foreground">{labels.version}</dt><dd data-testid="about-version">{appVersion}</dd>
          <dt class="text-muted-foreground">{labels.channel}</dt><dd data-testid="about-channel">{appChannel}</dd>
          <dt class="text-muted-foreground">{labels.license}</dt><dd>{labels.licenseName}</dd>
        </dl>
        <div class="flex flex-wrap gap-4 text-sm">
          <a class="underline underline-offset-4 hover:text-foreground" href={sourceCodeUrl} target="_blank" rel="noopener noreferrer">{labels.sourceCode}</a>
          <a class="underline underline-offset-4 hover:text-foreground" href={docsUrl} target="_blank" rel="noopener noreferrer">{labels.docs}</a>
        </div>
      </Dialog.Content>
    </Dialog.Root>
    ```
  - `apps/web/src/lib/i18n/en.ts`: a new top-level `aboutDialog` object right after `shortcutsSheet` (`:783`):
    ```ts
    aboutDialog: {
      title: "About DBTableSketch",
      description: "An open source database diagram app.",
      version: "Version",
      channel: "Channel",
      license: "License",
      licenseName: "AGPL-3.0",
      sourceCode: "Source code",
      docs: "Documentation",
    },
    ```
  - `apps/web/src/lib/commands/editor-commands.ts`: option `/** Opens the About dialog (PG-10.3). */ openAboutDialog: () => void;` after `openShortcutsSheet` (`:43`), destructured after `openShortcutsSheet` (`:104`), and a command after `help.docs` (`:522`): `{ id: "help.about", label: labels.about, run: openAboutDialog },`.
  - `apps/web/src/lib/features/shell/diagram-editor.svelte`: `import AboutDialog from "#lib/features/canvas-ui/about-dialog.svelte";` beside the `ShortcutsSheet` import (`:56`); `let isAboutDialogOpen = $state(false);` after `isShortcutsSheetOpen` (`:258`); `openAboutDialog: () => (isAboutDialogOpen = true),` after `openShortcutsSheet` (`:318`); `<AboutDialog isOpen={isAboutDialogOpen} onOpenChange={(isOpen) => (isAboutDialogOpen = isOpen)} />` right after `<ShortcutsSheet ... />` (`:1062`).
  - `apps/web/src/lib/features/design-preview/editor-preview-state.svelte.ts`: `/** Whether the About dialog is open (PG-10.3). */ isAboutDialogOpen = $state(false);` after `isShortcutsDialogOpen` (`:68`).
  - `apps/web/src/lib/features/design-preview/preview-editor.svelte`: import `AboutDialog` from `#lib/features/canvas-ui/about-dialog.svelte`; `:570` becomes `{ id: "help.about", label: labels.about, run: () => (editor.isAboutDialogOpen = true) },`; render `<AboutDialog isOpen={editor.isAboutDialogOpen} onOpenChange={(isOpen) => (editor.isAboutDialogOpen = isOpen)} />` right after `<ShortcutsDialog />` (`:975`).
  - Any other caller of `createEditorCommands` that type-checks its options (find with `grep -rn "openShortcutsSheet" apps/web/src`) gets `openAboutDialog` too; test fakes pass `openAboutDialog: () => {}`.
  - `apps/web/tests/e2e/help-about.spec.ts` (new):
    ```ts
    import { readFileSync } from "node:fs";
    import { expect, test } from "@playwright/test";
    import { openSample, sides } from "./canvas-behavior-pages";
    const appVersion = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version as string;
    for (const side of sides) {
      test(`PG-10.3 Help > About shows the version and channel and links the source code and docs (${side})`, async ({ page }) => {
        await openSample(page, side);
        await page.getByRole("button", { name: "Help", exact: true }).click();
        await page.getByRole("menuitem", { name: "About DBTableSketch" }).click();
        const about = page.getByRole("dialog", { name: "About DBTableSketch" });
        await expect(about).toBeVisible();
        await expect(about.getByTestId("about-version")).toHaveText(appVersion);
        await expect(about.getByTestId("about-channel")).toHaveText("dev");
        await expect(about.getByRole("link", { name: "Source code" })).toHaveAttribute("href", "https://github.com/shibbirweb/dbtablesketch");
        await expect(about.getByRole("link", { name: "Documentation" })).toHaveAttribute("href", "https://shibbir.me/dbtablesketch/docs/");
        await expect(about.getByRole("link", { name: "Source code" })).toHaveAttribute("target", "_blank");
        await page.keyboard.press("Escape");
        await expect(about).toHaveCount(0);
      });
    }
    ```
    Check how other specs read JSON files (`grep -rn "readFileSync" apps/web/tests/e2e | head -3`) and copy their import style if it differs.
- Pattern to copy: `canvas-ui/shortcuts-sheet.svelte` (the dialog), the shortcuts sheet wiring listed in Known facts, `canvas-behavior.spec.ts:625` (a Help item on both sides).

## Steps

1. `git pull` on `feat/static-mode-on-pages`.
2. Follow the Code section.
3. `bun run check`, and vitest for any test file whose fake options changed.
4. Add a CHANGELOG line under Unreleased (Help > About shows the version and channel, with links to the source code and documentation). Commit (`feat:[#249] add Help > About with the version, channel and links`) with Status and Handoff, push, wait for CI and fix what this part broke.

## Done when

- `help-about.spec.ts` passes in CI on both sides; every other check passes.

## Review before ending

- Open the menu-bar code once more: Help > About is enabled on both editors (no "not built yet" toast on the preview).
- Tick this part in README Status and rewrite README Handoff.
