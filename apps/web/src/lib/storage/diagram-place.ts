// Where the open diagrams are kept (D22, PG-01): in this browser or on the server, with the
// addresses of their pages. Whatever is about keeping diagrams (saving, autosave, versions, the
// list, addresses) asks this place, provided beside the storage (storage-context.ts);
// `isServerMode` (app-info.ts) says only which build this is. The addresses are written here and
// nowhere else.
import { resolve } from "$app/paths";

/** A route's address with the app's base path, as `resolve` gives it. */
type ResolvedAddress = ReturnType<typeof resolve>;

export type DiagramPlace = {
  /** Who keeps the diagrams: this browser's storage or the server. */
  readonly kind: "browser" | "server";
  /** The diagram list, where Close and the logo lead. */
  readonly listPath: ResolvedAddress;
  /** A diagram's editor. */
  diagramPath(diagramId: string): ResolvedAddress;
  /** A tagged version's own page (VH-03). */
  versionPath(diagramId: string, versionId: string): ResolvedAddress;
};

/** The place whose pages are the app's main ones, `/` and `/d/<id>`. */
export function createDiagramPlace(kind: DiagramPlace["kind"]): DiagramPlace {
  return {
    kind,
    get listPath() {
      return resolve("/");
    },
    diagramPath: (diagramId) => resolve("/d/[id]", { id: diagramId }),
    versionPath: (diagramId, versionId) =>
      resolve("/d/[id]/versions/[versionId]", { id: diagramId, versionId }),
  };
}
