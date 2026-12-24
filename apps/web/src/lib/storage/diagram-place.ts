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
  /** A diagram's docs (DC-01); the addresses below it are features/docs/docs-addresses.ts's. */
  docsPath(diagramId: string): ResolvedAddress;
  /**
   * The name this browser remembers something of this place under (the diagram open last, a
   * diagram's view, its tab lock): the playground's are its own, so a server's diagram and a
   * playground diagram with the same id never mix.
   */
  rememberedName(name: string): string;
  /**
   * Asks for the most tables a diagram here may have (PG-02), null for no cap. Only the playground
   * has it: nothing is asked or counted anywhere else.
   */
  readTableCap?: () => Promise<number | null>;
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
    docsPath: (diagramId) =>
      resolve("/d/[id]/docs/[...tablePath]", { id: diagramId, tablePath: "" }),
    rememberedName: (name) => name,
  };
}

/**
 * The playground on a server (PG-01): this browser's diagrams, under `/draw`. `readTableCap` asks
 * the server for the cap its admin set (`PlaygroundClient`).
 */
export function createPlaygroundPlace(readTableCap: () => Promise<number | null>): DiagramPlace {
  return {
    kind: "browser",
    readTableCap,
    get listPath() {
      return resolve("/draw");
    },
    diagramPath: (diagramId) => resolve("/draw/d/[id]", { id: diagramId }),
    versionPath: (diagramId, versionId) =>
      resolve("/draw/d/[id]/versions/[versionId]", { id: diagramId, versionId }),
    docsPath: (diagramId) =>
      resolve("/draw/d/[id]/docs/[...tablePath]", { id: diagramId, tablePath: "" }),
    rememberedName: (name) => `playground.${name}`,
  };
}
