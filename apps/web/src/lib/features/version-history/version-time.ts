/** When a version was tagged, in words such as "Dec 23, 2026, 7:01 PM" in the user's locale (VH-02.1). */
export function describeTaggedTime(taggedAt: string, locale?: string): string {
  const time = new Date(taggedAt);
  if (Number.isNaN(time.getTime())) {
    return taggedAt;
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(time);
}
