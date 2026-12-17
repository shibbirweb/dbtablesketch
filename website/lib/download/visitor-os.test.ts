import { describe, expect, test } from "bun:test";
import { join } from "node:path";

import { fixtureReleaseSource, readShownRelease } from "../../scripts/fetch-shown-release";
import { type OsGroup, osGroups } from "./download-commands";
import { orderForVisitor, visitorOs } from "./visitor-os";

const fixtureFolder = join(import.meta.dir, "..", "..", "scripts", "fixtures", "releases");

const userAgents = {
  macos:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  windows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  linux:
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  android:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  unknown: "UnknownBrowser/1.0",
};

async function betaGroups(): Promise<OsGroup[]> {
  const result = await readShownRelease(
    fixtureReleaseSource(join(fixtureFolder, "beta-with-manifest.json")),
  );
  if (!("shownRelease" in result) || result.shownRelease === null) {
    throw new Error("The beta fixture has no shown release");
  }
  return osGroups(result.shownRelease.archives);
}

function describeOrder(groups: OsGroup[]): string[] {
  return groups.map(
    (group) => `${group.os}: ${group.archives.map((archive) => archive.architecture).join(" ")}`,
  );
}

describe("visitor's OS", () => {
  test("WS-07.5 the user agent names macOS, Windows and Linux", () => {
    expect(visitorOs({ userAgent: userAgents.macos })).toBe("macos");
    expect(visitorOs({ userAgent: userAgents.windows })).toBe("windows");
    expect(visitorOs({ userAgent: userAgents.linux })).toBe("linux");
  });

  test("WS-07.5 Android, iOS and an unknown browser give no OS", () => {
    expect(visitorOs({ userAgent: userAgents.android })).toBeNull();
    expect(visitorOs({ userAgent: userAgents.android, platform: "Linux" })).toBeNull();
    expect(visitorOs({ userAgent: userAgents.iphone })).toBeNull();
    expect(visitorOs({ userAgent: userAgents.unknown })).toBeNull();
    expect(visitorOs({ userAgent: userAgents.unknown, platform: "" })).toBeNull();
    expect(visitorOs({ userAgent: userAgents.unknown, platform: "Chrome OS" })).toBeNull();
  });

  test("WS-07.5 the platform decides only when the user agent names no OS", () => {
    expect(visitorOs({ userAgent: userAgents.unknown, platform: "macOS" })).toBe("macos");
    expect(visitorOs({ userAgent: userAgents.unknown, platform: "Windows" })).toBe("windows");
    expect(visitorOs({ userAgent: userAgents.windows, platform: "Linux" })).toBe("windows");
  });
});

describe("binaries ordered for the visitor", () => {
  test("WS-07.5 the manifest's order is the build's: Linux, macOS, Windows", async () => {
    expect(describeOrder(await betaGroups())).toEqual([
      "linux: x86_64 aarch64",
      "macos: x86_64 aarch64",
      "windows: x86_64",
    ]);
  });

  test("WS-07.5 on macOS its group comes first with aarch64 before x86_64", async () => {
    const groups = await betaGroups();
    expect(describeOrder(orderForVisitor(groups, "macos", null))).toEqual([
      "macos: aarch64 x86_64",
      "linux: x86_64 aarch64",
      "windows: x86_64",
    ]);
    expect(describeOrder(orderForVisitor(groups, "macos", "arm"))[0]).toBe("macos: aarch64 x86_64");
  });

  test("WS-07.5 on macOS with an x86 CPU x86_64 comes first", async () => {
    expect(describeOrder(orderForVisitor(await betaGroups(), "macos", "x86"))[0]).toBe(
      "macos: x86_64 aarch64",
    );
  });

  test("WS-07.5 on Windows and Linux their group comes first, its archives as listed", async () => {
    const groups = await betaGroups();
    expect(describeOrder(orderForVisitor(groups, "windows", "x86"))).toEqual([
      "windows: x86_64",
      "linux: x86_64 aarch64",
      "macos: x86_64 aarch64",
    ]);
    expect(describeOrder(orderForVisitor(groups, "linux", "arm"))).toEqual([
      "linux: x86_64 aarch64",
      "macos: x86_64 aarch64",
      "windows: x86_64",
    ]);
  });

  test("WS-07.5 an unknown OS keeps the manifest's order", async () => {
    const groups = await betaGroups();
    expect(orderForVisitor(groups, null, null)).toEqual(groups);
    expect(orderForVisitor(groups, null, "x86")).toEqual(groups);
  });
});
