// The fonts' license asks for its text and their copyright lines beside the files, so both builds
// ship them as `licenses/pdf-fonts.txt`; this keeps that file in step with the packages.
import { readFileSync } from "node:fs";

import { expect, test } from "vitest";

const appFolder = new URL("../../../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, appFolder), "utf8");
const licenseStart = "This Font Software is licensed";

test.each(["ibm-plex-sans", "ibm-plex-mono", "noto-sans-math"])(
  "DC-05.3 the license and the copyright of %s are shipped with the app",
  (family) => {
    const shipped = read("static/licenses/pdf-fonts.txt");
    const [copyright = "", license = ""] = read(`node_modules/@fontsource/${family}/LICENSE`).split(
      licenseStart,
    );
    expect(copyright).toContain("Copyright");
    expect(license).toContain("SIL OPEN FONT LICENSE");
    expect(shipped).toContain(copyright.trim());
    expect(shipped).toContain(`${licenseStart}${license}`.trim());
  },
);
