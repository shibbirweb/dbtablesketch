import { GitHubLogoIcon } from "@radix-ui/react-icons";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { LinkItemType } from "fumadocs-ui/layouts/shared";
import { BugIcon, LightbulbIcon } from "lucide-react";
import type { ReactNode } from "react";

import { bugReportUrl, featureRequestUrl, repositoryUrl } from "@/lib/community-links";
import { baseOptions } from "@/lib/layout.shared";
import { source } from "@/lib/source";

/** Small sidebar icons; `!` beats the link's own `[&_svg]:size-4.5`. */
const sidebarIconClassName = "size-3.5!";

/** GitHub and the feedback forms as icons in the docs sidebar footer, as in SendMock. */
const sidebarIconLinks: LinkItemType[] = [
  {
    type: "icon",
    label: "DBTableSketch on GitHub",
    text: "GitHub",
    icon: <GitHubLogoIcon className={sidebarIconClassName} />,
    url: repositoryUrl,
    external: true,
  },
  {
    type: "icon",
    label: "Request a feature",
    text: "Request a feature",
    icon: <LightbulbIcon className={sidebarIconClassName} />,
    url: featureRequestUrl,
    external: true,
  },
  {
    type: "icon",
    label: "Report a bug",
    text: "Report a bug",
    icon: <BugIcon className={sidebarIconClassName} />,
    url: bugReportUrl,
    external: true,
  },
];

/**
 * Header links the docs sidebar leaves out: the page tree already is the docs and ends with the
 * changelog (docs/wiki/meta.json), and GitHub sits with the icons below.
 */
const linksTheSidebarAlreadyHas = new Set<string | undefined>([
  repositoryUrl,
  "/docs",
  "/changelog",
]);

export default function Layout({ children }: { children: ReactNode }) {
  const sharedOptions = baseOptions();

  return (
    <DocsLayout
      tree={source.getPageTree()}
      {...sharedOptions}
      links={[
        ...(sharedOptions.links ?? []).filter(
          (linkItem) => !("url" in linkItem && linksTheSidebarAlreadyHas.has(linkItem.url)),
        ),
        ...sidebarIconLinks,
      ]}
    >
      {children}
    </DocsLayout>
  );
}
