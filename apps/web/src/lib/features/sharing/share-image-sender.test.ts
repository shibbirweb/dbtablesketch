// When the share image is sent (SH-04.2, SH-04.5), with drawing and uploading under the test's hand.
import { describe, expect, test } from "vitest";

import { ShareImageSender } from "./share-image-sender.ts";

const image = new Blob(["image"], { type: "image/png" });

/** Lets every step that waits for nothing else run. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1) {
    await Promise.resolve();
  }
}

/** A sender on a pretend server whose saved revision the test sets. */
function senderOn(server: { revision: number; isPublic: boolean }) {
  const uploads: number[] = [];
  const failures: Error[] = [];
  const unfinishedDrawings: (() => void)[] = [];
  let drawingCount = 0;
  const sender = new ShareImageSender({
    isPublic: () => server.isPublic,
    draw: () => {
      drawingCount += 1;
      const { revision } = server;
      return new Promise((resolve) => unfinishedDrawings.push(() => resolve({ revision, image })));
    },
    upload: async (revision) => {
      const failure = failures.shift();
      if (failure) {
        throw failure;
      }
      uploads.push(revision);
    },
    waitForIdle: async () => undefined,
  });
  return {
    sender,
    uploads,
    failures,
    drawingCount: () => drawingCount,
    finishDrawing: async () => {
      unfinishedDrawings.shift()?.();
      await settle();
    },
  };
}

describe("ShareImageSender", () => {
  test("SH-04.2 a request sends the image with the revision it was drawn from", async () => {
    const { sender, uploads, finishDrawing } = senderOn({ revision: 4, isPublic: true });
    sender.request();
    await settle();
    await finishDrawing();
    expect(uploads).toEqual([4]);
  });

  test("SH-04.2 a save while an image is drawn makes that image unnecessary", async () => {
    const server = { revision: 1, isPublic: true };
    const { sender, uploads, drawingCount, finishDrawing } = senderOn(server);
    sender.request();
    await settle();
    // Two saves during one drawing are one more image.
    server.revision = 2;
    sender.request();
    server.revision = 3;
    sender.request();
    await finishDrawing();
    expect(uploads).toEqual([]);
    await finishDrawing();
    expect(uploads).toEqual([3]);
    expect(drawingCount()).toBe(2);
  });

  test("SH-04.5 a failed upload is dropped without an error, and the next save sends again", async () => {
    const server = { revision: 1, isPublic: true };
    const { sender, uploads, failures, drawingCount, finishDrawing } = senderOn(server);
    failures.push(new Error("The disk is full."));
    sender.request();
    await settle();
    await finishDrawing();
    expect(uploads).toEqual([]);
    expect(drawingCount()).toBe(1);

    server.revision = 2;
    sender.request();
    await settle();
    await finishDrawing();
    expect(uploads).toEqual([2]);
  });

  test("SH-04.5 a drawing that fails is dropped too", async () => {
    const uploads: number[] = [];
    let isBroken = true;
    const sender = new ShareImageSender({
      isPublic: () => true,
      draw: () => {
        if (isBroken) {
          throw new Error("No canvas");
        }
        return Promise.resolve({ revision: 2, image });
      },
      upload: async (revision) => void uploads.push(revision),
      waitForIdle: async () => undefined,
    });
    sender.request();
    await settle();
    isBroken = false;
    sender.request();
    await settle();
    expect(uploads).toEqual([2]);
  });

  test("SH-04.2 a private diagram is not drawn, and one made private meanwhile is not sent", async () => {
    const server = { revision: 1, isPublic: false };
    const { sender, uploads, drawingCount, finishDrawing } = senderOn(server);
    sender.request();
    await settle();
    expect(drawingCount()).toBe(0);

    server.isPublic = true;
    sender.request();
    await settle();
    server.isPublic = false;
    await finishDrawing();
    expect(drawingCount()).toBe(1);
    expect(uploads).toEqual([]);
  });
});
