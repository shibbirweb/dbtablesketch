import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { longestLinkLength } from "#lib/features/diagram-links/longest-link.ts";
import * as downloads from "#lib/features/import-export/download-file.ts";

import { CodeActions, createCodeCommands, type CodeActionsPage } from "./code-actions.ts";

const code = "// The shop\nTable users {\n  id int [pk]\n}\n";

function actionsOn(
  sync: { errorCount?: number; hasEditor?: boolean; text?: string } = {},
  page: Partial<CodeActionsPage> = {},
) {
  const format = vi.fn(async (): Promise<string | null> => null);
  const saveToFile = vi.fn();
  const actions = new CodeActions(
    {
      errorCount: sync.errorCount ?? 0,
      hasEditor: sync.hasEditor ?? true,
      whenSent: async () => undefined,
      wholeText: async () => sync.text ?? code,
      format,
    },
    {
      diagramName: () => "Online shop",
      dialect: () => "postgresql",
      isEditable: () => true,
      appAddress: () => "https://example.com/app/",
      saveToFile,
      snapshotLink: () => null,
      ...page,
    },
  );
  return { actions, format, saveToFile };
}

describe("what can be done with the code", () => {
  const writeText = vi.fn<(text: string) => Promise<void>>(async () => undefined);
  beforeEach(() => vi.stubGlobal("navigator", { clipboard: { writeText } }));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    writeText.mockClear();
  });

  test("CM-08.2 Format needs an editor, a diagram that can change and a code without errors", async () => {
    const isAvailable = (actions: CodeActions) => createCodeCommands(actions)[0]!.isAvailable!();
    expect(isAvailable(actionsOn().actions)).toBe(true);
    expect(isAvailable(actionsOn({ hasEditor: false }).actions)).toBe(false);
    expect(isAvailable(actionsOn({}, { isEditable: () => false }).actions)).toBe(false);
    const { actions, format } = actionsOn({ errorCount: 1 });
    expect(isAvailable(actions)).toBe(false);
    const reason = "Fix the errors to format the code.";
    expect(actions.formatProblem).toBe(reason);
    expect(createCodeCommands(actions)[0]!.unavailableReason!()).toBe(reason);
    await actions.format();
    expect(format).not.toHaveBeenCalled();
  });

  test("CM-10.2 Download gives the code as written, and says how many errors it has", async () => {
    const download = vi.spyOn(downloads, "downloadBlob").mockImplementation(() => {});
    const warning = vi.spyOn(toast, "warning").mockReturnValue(1);
    await actionsOn().actions.download();
    expect(warning).not.toHaveBeenCalled();
    await actionsOn({ errorCount: 2 }).actions.download();
    expect(warning).toHaveBeenCalledWith("Downloaded online-shop.dbml. The code has 2 errors.");
    for (const [fileName, file] of download.mock.calls) {
      expect(fileName).toBe("online-shop.dbml");
      expect(file.type).toMatch(/^text\/plain/);
      expect(await file.text()).toBe(code);
    }
    expect(download).toHaveBeenCalledTimes(2);
  });

  test("CM-11.1 Copy DBML link puts the link on the clipboard", async () => {
    await actionsOn().actions.copyLink();
    expect(writeText).toHaveBeenCalledWith(
      `https://example.com/app/?driver=pgsql#dbml=${encodeURIComponent(code)}`,
    );
  });

  test("CM-11.2 a code too large for a link copies nothing and offers Save to file", async () => {
    const error = vi.spyOn(toast, "error").mockReturnValue(1);
    const { actions, saveToFile } = actionsOn({ text: "a".repeat(longestLinkLength) });
    await actions.copyLink();
    expect(writeText).not.toHaveBeenCalled();
    const [message, options] = error.mock.calls[0]!;
    expect(message).toBe("This diagram is too large for a link.");
    const action = options!.action as { label: string; onClick: (event: MouseEvent) => void };
    expect(action.label).toBe("Save to file");
    action.onClick({} as MouseEvent);
    expect(saveToFile).toHaveBeenCalledTimes(1);
  });

  test("CM-11.2 where a snapshot link can be made, it is offered beside Save to file", async () => {
    const error = vi.spyOn(toast, "error").mockReturnValue(1);
    const openSnapshotLink = vi.fn();
    const { actions, saveToFile } = actionsOn(
      { text: "a".repeat(longestLinkLength) },
      { snapshotLink: () => openSnapshotLink },
    );
    await actions.copyLink();
    expect(writeText).not.toHaveBeenCalled();
    type ToastButton = { label: string; onClick: (event: MouseEvent) => void };
    const options = error.mock.calls[0]![1]!;
    const [snapshotButton, fileButton] = [options.action, options.cancel] as ToastButton[];
    expect(snapshotButton!.label).toBe("Snapshot link");
    snapshotButton!.onClick({} as MouseEvent);
    expect(openSnapshotLink).toHaveBeenCalledTimes(1);
    expect(saveToFile).not.toHaveBeenCalled();
    expect(fileButton!.label).toBe("Save to file");
    fileButton!.onClick({} as MouseEvent);
    expect(saveToFile).toHaveBeenCalledTimes(1);
  });

  test("CM-11.1 a code that would open nothing gets no link", async () => {
    await actionsOn({ errorCount: 1 }).actions.copyLink();
    await actionsOn({ text: "\n" }).actions.copyLink();
    expect(writeText).not.toHaveBeenCalled();
  });
});
