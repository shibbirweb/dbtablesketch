// Applies upgrade steps in version order (CR-06.2).
import type { DocumentJson, UpgradeStep } from "./upgrade-steps";

export type UpgradeResult =
  { ok: true; document: DocumentJson } | { ok: false; missingFromVersion: number };

/** Problems with a set of steps: two steps for one version, or a version below 0. */
export function upgradeStepProblems(steps: readonly UpgradeStep[]): string[] {
  const problems: string[] = [];
  const seen = new Set<number>();
  for (const step of steps) {
    if (!Number.isInteger(step.fromVersion) || step.fromVersion < 0) {
      problems.push(`Step "${step.summary}" has an invalid fromVersion ${step.fromVersion}`);
    }
    if (seen.has(step.fromVersion)) {
      problems.push(`Two steps upgrade from version ${step.fromVersion}`);
    }
    seen.add(step.fromVersion);
  }
  return problems;
}

/**
 * Upgrades a copy of `document` from its `format_version` to `targetVersion`, one step per
 * version, in version order whatever the order of `steps`. Fails when a step is missing.
 */
export function upgradeDocument(
  document: DocumentJson,
  targetVersion: number,
  steps: readonly UpgradeStep[],
): UpgradeResult {
  const problems = upgradeStepProblems(steps);
  if (problems.length > 0) {
    throw new Error(`Invalid upgrade steps: ${problems.join("; ")}`);
  }
  const stepByVersion = new Map(steps.map((step) => [step.fromVersion, step]));
  let upgraded = structuredClone(document);
  let version = Number(upgraded.format_version);
  while (version < targetVersion) {
    const step = stepByVersion.get(version);
    if (!step) {
      return { ok: false, missingFromVersion: version };
    }
    upgraded = step.upgrade(upgraded);
    version += 1;
    upgraded.format_version = version;
  }
  return { ok: true, document: upgraded };
}
