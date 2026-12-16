// The Updates section's upgrade command and time text.
import { describe, expect, test } from "vitest";

import {
  describeCheckTime,
  describeReleaseDate,
  DOCKER_IMAGE,
  upgradeCommand,
} from "./update-check-text";

describe("the upgrade command", () => {
  test("SV-08.6 a stable Docker install pulls the latest tag", () => {
    expect(upgradeCommand("stable", "docker")).toBe(`docker pull ${DOCKER_IMAGE}:latest`);
    expect(DOCKER_IMAGE).toBe("ghcr.io/shibbirweb/dbtablesketch");
  });

  test("SV-08.6 a beta Docker install pulls the beta tag", () => {
    expect(upgradeCommand("beta", "docker")).toBe(
      "docker pull ghcr.io/shibbirweb/dbtablesketch:beta",
    );
  });

  test("SV-08.6 a binary install has no command, so the page links to the binaries", () => {
    expect(upgradeCommand("stable", "binary")).toBeNull();
    expect(upgradeCommand("beta", "binary")).toBeNull();
  });
});

describe("the check and release times", () => {
  test("SV-08.7 a check time shows its date and time", () => {
    const isoTime = "2026-12-16T10:05:00Z";
    expect(describeCheckTime(isoTime)).toBe(
      new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(
        new Date(isoTime),
      ),
    );
    expect(describeCheckTime(isoTime)).toContain("2026");
  });

  test("SV-08.7 a time that does not parse shows as it came", () => {
    expect(describeCheckTime("not a time")).toBe("not a time");
    expect(describeReleaseDate("")).toBe("");
  });

  test("SV-08.6 a release date shows only the date", () => {
    expect(describeReleaseDate("2026-12-15T12:00:00Z", "en-US")).toBe("Dec 15, 2026");
  });
});
