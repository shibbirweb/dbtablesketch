import { expect, test } from "vitest";

import { readDiagramLink } from "./diagram-link.ts";
import { hashSafeToDecode } from "./hash-safe-to-decode.ts";

test("PG-04.5 a badly encoded hash becomes one that decodes and is still a wrong link", () => {
  for (const hash of ["", "#ddl=a%20%25", "#users"]) {
    expect(hashSafeToDecode(hash)).toBe(hash);
  }
  for (const hash of ["#ddl=%", "#ddl=%E0%A4%A", "#ddl=100%&x"]) {
    const safeHash = hashSafeToDecode(hash);
    expect(() => decodeURIComponent(safeHash)).not.toThrow();
    expect(readDiagramLink(new URL(`https://example.test/${safeHash}`))).toBe("wrong_link");
  }
});
