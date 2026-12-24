// A side of a comparison (VH-08.2): the diagram as it is open, or one of its versions. Its key is
// the value of a choice in the bar's selectors.
import { compareListMessages } from "#lib/i18n/compare-list-messages.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import type { VersionSummary } from "#lib/storage/version-storage.ts";

import { describeTaggedTime } from "../version-time.ts";

export type CompareSide = { kind: "current" } | { kind: "version"; versionId: string };

/** The two sides compared; `base` is the one drawn as the older. */
export type CompareSides = { base: CompareSide; other: CompareSide };

export type SideChoice = { key: string; label: string };

const currentKey = "current";
const versionKeyStart = "version:";

export function sideKey(side: CompareSide): string {
  return side.kind === "current" ? currentKey : `${versionKeyStart}${side.versionId}`;
}

export function sideFromKey(key: string): CompareSide {
  return key === currentKey
    ? { kind: "current" }
    : { kind: "version", versionId: key.slice(versionKeyStart.length) };
}

export function swapSides({ base, other }: CompareSides): CompareSides {
  return { base: other, other: base };
}

export function isCurrentASide({ base, other }: CompareSides): boolean {
  return base.kind === "current" || other.kind === "current";
}

/** What a side is called in the title and above its column of the list. */
export function sideName(side: CompareSide, versions: readonly VersionSummary[]): string {
  if (side.kind === "current") {
    return editorMessages.versionHistory.compare.currentDiagram;
  }
  return versions.find(({ id }) => id === side.versionId)?.name ?? "";
}

/** What a selector offers: the current diagram, then every version, newest first. */
export function sideChoices(versions: readonly VersionSummary[]): SideChoice[] {
  return [
    { key: currentKey, label: compareListMessages.currentDiagram },
    ...versions.map((version) => ({
      key: sideKey({ kind: "version", versionId: version.id }),
      label: editorMessages.versionHistory.versionRow(
        version.name,
        describeTaggedTime(version.taggedAt),
      ),
    })),
  ];
}

/**
 * The versions to offer: those in the list, and any in use that has left it, such as one deleted in
 * another browser while it is compared, so that its name still stands in the selector.
 */
export function offeredVersions(
  versions: readonly VersionSummary[],
  knownVersions: ReadonlyMap<string, VersionSummary>,
  sidesInUse: readonly CompareSide[],
): VersionSummary[] {
  const listedIds = new Set(versions.map(({ id }) => id));
  const goneIds = new Set(
    sidesInUse.flatMap((side) =>
      side.kind === "version" && !listedIds.has(side.versionId) ? [side.versionId] : [],
    ),
  );
  if (goneIds.size === 0) {
    return [...versions];
  }
  const goneVersions = [...goneIds].flatMap((id) => knownVersions.get(id) ?? []);
  return [...versions, ...goneVersions].sort(
    (first, second) => Date.parse(second.taggedAt) - Date.parse(first.taggedAt),
  );
}
