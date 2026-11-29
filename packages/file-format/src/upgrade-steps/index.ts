// The upgrade steps registry (docs/plans/06-data-model.md, File format). Each step takes a
// document from `fromVersion` to `fromVersion + 1`. To add one when the format changes: write
// `from-<n>-to-<n+1>.ts` exporting an UpgradeStep, list it below, bump currentFormatVersion,
// update the schema and keep the old fixtures so every step stays tested.

/** A parsed diagram file of any version, before it is known to follow the current schema. */
export type DocumentJson = Record<string, unknown>;

export type UpgradeStep = {
  /** The version this step reads; it writes `fromVersion + 1`. */
  fromVersion: number;
  /** What changed in the format, for the changelog and the tests. */
  summary: string;
  /** Pure: returns the upgraded document. It may change its argument, which is a private copy. */
  upgrade: (document: DocumentJson) => DocumentJson;
};

/** Every step the app ships. Format version 1 is the first, so there are none yet. */
export const upgradeSteps: readonly UpgradeStep[] = [];
