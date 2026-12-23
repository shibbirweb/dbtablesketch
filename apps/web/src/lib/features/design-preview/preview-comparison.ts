// What compare mode shows in the design preview (VH-05.2): the online shop and the same shop some
// weeks later, whichever version is compared and whatever was edited. The pair has a change of
// every kind; the core's `diff` is proven on it too (packages/core-protocol/fixtures/document-diff/).
import olderShop from "../../../../../../packages/core-protocol/fixtures/document-diff/online-shop.base.dbts.json";
import newerShop from "../../../../../../packages/core-protocol/fixtures/document-diff/online-shop.other.dbts.json";

function bytesOf(document: unknown): ArrayBuffer {
  return new TextEncoder().encode(JSON.stringify(document)).buffer as ArrayBuffer;
}

export async function readPreviewSides(): Promise<{ base: ArrayBuffer; other: ArrayBuffer }> {
  return { base: bytesOf(olderShop), other: bytesOf(newerShop) };
}
