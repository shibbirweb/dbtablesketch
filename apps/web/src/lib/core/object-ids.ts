// Ids for new objects, made by the client so the UI can focus a new name at once
// (09-core-interface.md, Editing: apply): UUIDv7, a 48-bit millisecond timestamp, then random
// bits, so ids sort by creation time and never clash across devices (06-data-model.md, IDs).
export function newObjectId(nowMilliseconds: number = Date.now()): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let timestamp = nowMilliseconds;
  for (let position = 5; position >= 0; position--) {
    bytes[position] = timestamp % 256;
    timestamp = Math.floor(timestamp / 256);
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
