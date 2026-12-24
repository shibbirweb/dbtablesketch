// Compression by the browser itself, for the PDF's streams and the fonts' tables: both formats use
// zlib's.
async function pipe(bytes: Uint8Array<ArrayBuffer>, through: ReadableWritablePair) {
  const stream = new Blob([bytes]).stream().pipeThrough(through);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  return pipe(bytes, new CompressionStream("deflate"));
}

export function inflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  return pipe(bytes, new DecompressionStream("deflate"));
}
