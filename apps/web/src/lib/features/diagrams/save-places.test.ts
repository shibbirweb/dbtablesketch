// Where Save as keeps a diagram and what the save status says (PG-11.1 to PG-11.3).
import { describe, expect, test } from "vitest";

import {
  describeSavePlace,
  describeSaveStatus,
  describeStorageProblem,
  diagramFileName,
  initialSavePlace,
  linkedFilePath,
  savePlacesFor,
} from "./save-places.ts";

describe("save places", () => {
  test("PG-11.1 This device and Browser are offered with the File System Access API, Browser and Download without it", () => {
    expect(savePlacesFor(true)).toEqual(["device", "browser"]);
    expect(savePlacesFor(false)).toEqual(["browser", "download"]);
  });

  test("PG-11.2 the dialog selects the place used last when it is offered", () => {
    expect(initialSavePlace(["device", "browser"], "browser")).toBe("browser");
    expect(initialSavePlace(["browser", "download"], "download")).toBe("download");
    // Not offered here (another browser), or never chosen: the first offered place.
    expect(initialSavePlace(["browser", "download"], "device")).toBe("browser");
    expect(initialSavePlace(["device", "browser"], null)).toBe("device");
  });

  test("the file name gets the diagram extension once", () => {
    expect(diagramFileName("Online shop")).toBe("Online shop.dbts.json");
    expect(diagramFileName(" orders.dbts.json ")).toBe("orders.dbts.json");
  });
});

describe("save status", () => {
  const now = new Date("2026-12-06T12:00:00.000Z");

  test("PG-11.3 the status says unsaved or saved and where", () => {
    expect(describeSaveStatus({ kind: "never_saved" }, now)).toBe("not saved yet");
    expect(
      describeSaveStatus(
        { kind: "saved", place: "browser", fileName: null, savedAt: "2026-12-06T11:58:00.000Z" },
        now,
      ),
    ).toBe("saved 2 minutes ago · in this browser");
    expect(
      describeSaveStatus({ kind: "unsaved", place: "download", fileName: "orders.dbts.json" }, now),
    ).toBe("unsaved changes · in this browser and downloaded");
    expect(
      describeSaveStatus({ kind: "saving", place: "download", fileName: "orders.dbts.json" }, now),
    ).toBe("saving... · in this browser and downloaded");
  });

  test("PG-11.3 the status leaves out the place while the top bar shows the linked file", () => {
    expect(
      describeSaveStatus(
        {
          kind: "saved",
          place: "device",
          fileName: "orders.dbts.json",
          savedAt: "2026-12-06T12:00:00.000Z",
        },
        now,
      ),
    ).toBe("saved now");
    expect(
      describeSaveStatus({ kind: "unsaved", place: "device", fileName: "orders.dbts.json" }, now),
    ).toBe("unsaved changes");
    expect(
      describeSaveStatus({ kind: "saving", place: "device", fileName: "orders.dbts.json" }, now),
    ).toBe("saving...");
    // No file name, so no badge: the status still says where.
    expect(describeSaveStatus({ kind: "unsaved", place: "device", fileName: null }, now)).toBe(
      "unsaved changes · on this device",
    );
  });

  test("SV-06.9 a diagram saved on the server says its state with no place words", () => {
    expect(
      describeSaveStatus(
        { kind: "saved", place: "server", fileName: null, savedAt: "2026-12-06T11:58:00.000Z" },
        now,
      ),
    ).toBe("saved 2 minutes ago");
    expect(describeSaveStatus({ kind: "unsaved", place: "server", fileName: null }, now)).toBe(
      "unsaved changes",
    );
    expect(describeSaveStatus({ kind: "saving", place: "server", fileName: null }, now)).toBe(
      "saving...",
    );
    expect(describeSavePlace("server", null)).toBe("on this server");
  });

  test("SV-06.11 a failed server save says not saved, with no place words", () => {
    expect(
      describeSaveStatus(
        { kind: "not_saved", place: "server", fileName: null, reason: "Could not reach it." },
        now,
      ),
    ).toBe("not saved");
  });

  test("PG-09.8 a linked file's path is its folder and file name, or the file name alone", () => {
    expect(linkedFilePath({ folderName: "Projects", fileName: "orders.dbts.json" })).toBe(
      "Projects/orders.dbts.json",
    );
    expect(linkedFilePath({ folderName: null, fileName: "orders.dbts.json" })).toBe(
      "orders.dbts.json",
    );
  });

  test("a file on this device without a known name says on this device", () => {
    expect(describeSavePlace("device", null)).toBe("on this device");
    expect(describeSavePlace("browser", "ignored.dbts.json")).toBe("in this browser");
  });

  test("DM-03.1 a failed save on the server never names the browser", () => {
    expect(describeStorageProblem("not_found", true)).not.toContain("browser");
    expect(describeStorageProblem("failed", true)).not.toContain("browser");
    expect(describeStorageProblem("offline", true)).toContain("server");
    // Static mode keeps its sentences (PG-08.5).
    expect(describeStorageProblem("failed", false)).toContain("Browser storage");
    expect(describeStorageProblem("full", false)).toContain("Browser storage is full");
  });
});
