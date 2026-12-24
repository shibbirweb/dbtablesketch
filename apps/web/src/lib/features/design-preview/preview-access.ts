// The design preview's pretend server for sharing (SH-02): it answers like the real one and keeps
// nothing, so a link it makes opens "This diagram is not shared.".
import { DiagramAccess } from "#lib/features/sharing/diagram-access.svelte.ts";

/** 22 URL-safe characters from 16 random bytes, as the server makes them. */
function pretendShareId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export function createPreviewAccess(): DiagramAccess {
  const access = new DiagramAccess({
    setVisibility: async (visibility) => ({
      visibility,
      shareId: visibility === "public" ? pretendShareId() : null,
    }),
    makeNewLink: async () => ({ visibility: "public", shareId: pretendShareId() }),
  });
  access.take({ visibility: "private", shareId: null });
  return access;
}
