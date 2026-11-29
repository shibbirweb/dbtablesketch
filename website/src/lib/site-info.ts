import { resolve } from "$app/paths";

export const sourceCodeUrl = "https://github.com/shibbirweb/dbtablesketch";

/**
 * The app of this site version, built separately into `<base>/app/` (scripts/build-pages-site.ts).
 * Links to it reload the page, since it is not part of the website's router.
 */
export function appUrl(): string {
  return `${resolve("/")}app/`;
}
