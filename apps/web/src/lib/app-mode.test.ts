import { describe, expect, test } from "vitest";

import { appModeFromBuildSetting } from "./app-mode";

describe("app mode", () => {
  test("a build without PUBLIC_APP_MODE is the static mode", () => {
    expect(appModeFromBuildSetting(undefined)).toBe("static");
    expect(appModeFromBuildSetting("")).toBe("static");
  });

  test("PUBLIC_APP_MODE names the static or the server mode", () => {
    expect(appModeFromBuildSetting("static")).toBe("static");
    expect(appModeFromBuildSetting("server")).toBe("server");
  });

  test("any other PUBLIC_APP_MODE stops the build with a message", () => {
    expect(() => appModeFromBuildSetting("Server")).toThrow(
      'PUBLIC_APP_MODE is "Server": set it to "static" or "server", or leave it unset for "static"',
    );
  });
});
