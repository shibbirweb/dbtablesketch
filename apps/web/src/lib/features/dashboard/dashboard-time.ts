// The dashboard card's edited and created times (DM-11.2): "just now", "5 minutes ago",
// "3 hours ago", "yesterday", "4 days ago", then a date ("2 Dec 2026") from 7 days on, with the
// exact local date and time for the tooltip. The static list keeps its own wording (saved-time.ts).
import { messages } from "#lib/i18n/en.ts";

const minute = 60 * 1000;
const hour = 60 * minute;

/** Whole calendar days in local time from one date to a later one (0 on the same day). */
function calendarDaysBetween(earlier: Date, later: Date): number {
  const earlierDay = new Date(earlier.getFullYear(), earlier.getMonth(), earlier.getDate());
  const laterDay = new Date(later.getFullYear(), later.getMonth(), later.getDate());
  // Rounded, since a day across a daylight saving change is 23 or 25 hours long.
  return Math.round((laterDay.getTime() - earlierDay.getTime()) / (24 * hour));
}

/** How long ago a diagram was edited or created, such as "5 minutes ago" or "2 Dec 2026". */
export function describeDashboardTime(isoTime: string, now: Date, locale = "en-GB"): string {
  const time = new Date(isoTime);
  const elapsed = now.getTime() - time.getTime();
  if (Number.isNaN(elapsed)) {
    return isoTime;
  }
  // A time a little ahead of this browser's clock also reads "just now".
  if (elapsed < minute) {
    return messages.dashboard.justNow;
  }
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (elapsed < hour) {
    return relative.format(-Math.floor(elapsed / minute), "minute");
  }
  const daysAgo = calendarDaysBetween(time, now);
  if (daysAgo === 0) {
    return relative.format(-Math.floor(elapsed / hour), "hour");
  }
  if (daysAgo < 7) {
    // One day back reads "yesterday" with `numeric: "auto"`.
    return relative.format(-daysAgo, "day");
  }
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(time);
}

/** The exact local date and time, for the tooltip; the raw text when it is not a date. */
export function describeExactTime(isoTime: string, locale = "en-GB"): string {
  const time = new Date(isoTime);
  if (Number.isNaN(time.getTime())) {
    return isoTime;
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: "full", timeStyle: "short" }).format(time);
}
