// Writes a painted image as a PNG file away from the page (SH-04.2), so packing millions of pixels
// never holds the page up.

self.onmessage = async ({ data: picture }: MessageEvent<ImageBitmap>) => {
  try {
    const canvas = new OffscreenCanvas(picture.width, picture.height);
    canvas.getContext("bitmaprenderer")?.transferFromImageBitmap(picture);
    self.postMessage(await canvas.convertToBlob({ type: "image/png" }));
  } catch {
    self.postMessage(null);
  }
};
