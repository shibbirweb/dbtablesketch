// The upgrade steps registry (docs/plans/06-data-model.md, File format). Each step takes a
// document from `fromVersion` to `fromVersion + 1`. To add one when the format changes: write
// `from-<n>-to-<n+1>.ts` exporting an UpgradeStep, list it below, bump currentFormatVersion,
// update the schema and keep the old fixtures so every step stays tested.
import { fromVersion1To2 } from "./from-1-to-2";
import { fromVersion2To3 } from "./from-2-to-3";
import { fromVersion3To4 } from "./from-3-to-4";
import { fromVersion4To5 } from "./from-4-to-5";
import { fromVersion5To6 } from "./from-5-to-6";
import { fromVersion6To7 } from "./from-6-to-7";
import { fromVersion7To8 } from "./from-7-to-8";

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

/** Every step the app ships, from format version 1 (the first) on. */
export const upgradeSteps: readonly UpgradeStep[] = [
  fromVersion1To2,
  fromVersion2To3,
  fromVersion3To4,
  fromVersion4To5,
  fromVersion5To6,
  fromVersion6To7,
  fromVersion7To8,
];
