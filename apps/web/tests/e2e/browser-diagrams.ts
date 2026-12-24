// Where an end-to-end test finds the diagrams kept in the browser: the static build's list and
// editor, or a server's playground (PG-01) with its own addresses and database. Shared steps take
// one of them, the static build's when not given.
import { basePath } from "../../playwright.config";

import {
  browserDatabaseName,
  playgroundDatabaseName,
} from "../../src/lib/storage/browser-database.ts";

export type BrowserDiagrams = {
  /** The diagram list. */
  listAddress: string;
  /** A diagram's editor. */
  diagramAddress: (diagramId: string) => string;
  databaseName: string;
};

export const staticBuildDiagrams: BrowserDiagrams = {
  listAddress: `${basePath}/`,
  diagramAddress: (diagramId) => `${basePath}/d/${diagramId}`,
  databaseName: browserDatabaseName,
};

export const playgroundDiagrams: BrowserDiagrams = {
  listAddress: "/draw",
  diagramAddress: (diagramId) => `/draw/d/${diagramId}`,
  databaseName: playgroundDatabaseName,
};
