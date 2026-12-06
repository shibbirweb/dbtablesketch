// "saved 5 minutes ago" for the diagram list (PG-08.2): relative while recent, a date after a
// week. Uses the browser's Intl formatters, so the wording follows the language (TH-02 later).
const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;

/** How long ago a diagram was saved, in words, such as "5 minutes ago" or "Nov 3, 2026". */
export function describeSavedTime(savedAt: string, now: Date, locale = "en"): string {
  const saved = new Date(savedAt);
  const elapsed = now.getTime() - saved.getTime();
  if (Number.isNaN(elapsed)) {
    return savedAt;
  }
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (elapsed < minute) {
    return relative.format(0, "second");
  }
  if (elapsed < hour) {
    return relative.format(-Math.floor(elapsed / minute), "minute");
  }
  if (elapsed < day) {
    return relative.format(-Math.floor(elapsed / hour), "hour");
  }
  if (elapsed < 7 * day) {
    return relative.format(-Math.floor(elapsed / day), "day");
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(saved);
}

/** The current date and time as ISO 8601, for `savedAt` and draft times. */
export function currentTimeIso(): string {
  return new Date().toISOString();
}

/** The ISO 8601 time a number of milliseconds before another ISO 8601 time. */
export function timeIsoBefore(timeIso: string, milliseconds: number): string {
  return new Date(Date.parse(timeIso) - milliseconds).toISOString();
}
