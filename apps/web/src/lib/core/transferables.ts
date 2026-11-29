// Large data travels as transferable ArrayBuffers, not copies (09-core-interface.md, Message
// envelope): file bytes in `open` and `import.parse`, output in `serialize` and `export`.

/** The ArrayBuffers among a payload's or result's top-level fields. */
export function transferablesOf(value: unknown): ArrayBuffer[] {
  if (value === null || typeof value !== "object") {
    return [];
  }
  return Object.values(value).filter((field): field is ArrayBuffer => field instanceof ArrayBuffer);
}
