// The Updates section's text that is not a fixed message (SV-08.6, SV-08.7): the upgrade command
// for the install method and the check and release times. Uses the browser's Intl formatters, so
// the wording follows the language (TH-02 later).
import type {
  UpdateCheckChannel,
  UpdateInstallMethod,
} from "#lib/server-api/update-check-client.ts";

/** The server image the Docker upgrade command pulls. */
export const DOCKER_IMAGE = "ghcr.io/shibbirweb/dbtablesketch";

/**
 * The command that upgrades this install: `docker pull` of the channel's tag for the image, or
 * null for a binary install, where the page links to the release's binaries instead.
 */
export function upgradeCommand(
  channel: UpdateCheckChannel,
  installMethod: UpdateInstallMethod,
): string | null {
  if (installMethod !== "docker") {
    return null;
  }
  const tag = channel === "beta" ? "beta" : "latest";
  return `docker pull ${DOCKER_IMAGE}:${tag}`;
}

function describeTime(
  isoTime: string,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): string {
  const time = new Date(isoTime);
  if (Number.isNaN(time.getTime())) {
    return isoTime;
  }
  return new Intl.DateTimeFormat(locale, options).format(time);
}

/** When a check ran, such as "Dec 16, 2026, 10:00 AM"; the raw text when it does not parse. */
export function describeCheckTime(isoTime: string, locale = "en"): string {
  return describeTime(isoTime, locale, { dateStyle: "medium", timeStyle: "short" });
}

/** When a release was published, such as "Dec 15, 2026"; the raw text when it does not parse. */
export function describeReleaseDate(isoTime: string, locale = "en"): string {
  return describeTime(isoTime, locale, { dateStyle: "medium" });
}
