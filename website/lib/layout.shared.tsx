import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";

import { DbTableSketchLogo } from "@/components/dbtablesketch-logo";
import { GithubStarBadge } from "@/components/github-star-badge";
import { basePath } from "@/lib/base-path";
import { repositoryUrl } from "@/lib/community-links";

export { basePath };

/** The app, a separate build at <base>/app/ (scripts/build-pages-site.ts). */
export const appUrl = `${basePath}/app/`;

/**
 * Navigation shared by the landing page and the docs, as in SendMock. Every item is a link item,
 * so Fumadocs renders it inside a list item.
 */
export function baseOptions(): BaseLayoutProps {
  return {
    // One button per choice (light, dark, system): each sets exactly what it shows. The default
    // switch is a single button that flips the theme wherever it is clicked.
    themeSwitch: { mode: "light-dark-system" },
    nav: {
      title: (
        <>
          <DbTableSketchLogo />
          <span className="font-semibold">DBTableSketch</span>
        </>
      ),
    },
    links: [
      { text: "Docs", url: "/docs" },
      { text: "Changelog", url: "/changelog" },
      // The app is a separate build: an external link is a plain anchor, not a Next route.
      { text: "Open the app", url: appUrl, external: true },
      {
        type: "icon",
        // The label matches the visible text (WCAG 2.5.3, label in name).
        label: "GitHub",
        text: "GitHub",
        icon: <GithubStarBadge />,
        url: repositoryUrl,
        external: true,
      },
    ],
  };
}
