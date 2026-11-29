import { GitHubLogoIcon } from "@radix-ui/react-icons";
import Link from "next/link";

import { DbTableSketchLogo } from "@/components/dbtablesketch-logo";
import { FooterWordmark } from "@/components/footer-wordmark";
import {
  bugReportUrl,
  discussionsUrl,
  featureRequestUrl,
  repositoryUrl,
} from "@/lib/community-links";
import { appUrl } from "@/lib/layout.shared";

type FooterLink = {
  label: string;
  href: string;
  /** GitHub and the app are outside the Next.js site. */
  isExternal?: boolean;
};

const footerColumns: { heading: string; links: FooterLink[] }[] = [
  {
    heading: "product",
    links: [
      { label: "Open the app", href: appUrl, isExternal: true },
      { label: "Docs", href: "/docs" },
      { label: "Changelog", href: "/changelog" },
    ],
  },
  {
    heading: "get_started",
    links: [
      { label: "Introduction", href: "/docs" },
      { label: "Getting started", href: "/docs/getting-started" },
    ],
  },
  {
    heading: "community",
    links: [
      { label: "Discussions", href: discussionsUrl, isExternal: true },
      { label: "Report an issue", href: bugReportUrl, isExternal: true },
      { label: "Request a feature", href: featureRequestUrl, isExternal: true },
      { label: "Star on GitHub", href: repositoryUrl, isExternal: true },
    ],
  },
];

const footerLinkClassName = "text-fd-muted-foreground transition-colors hover:text-fd-foreground";

function FooterLinkItem({ footerLink }: { footerLink: FooterLink }) {
  if (footerLink.isExternal) {
    return (
      <a href={footerLink.href} className={footerLinkClassName}>
        {footerLink.label}
      </a>
    );
  }
  return (
    <Link href={footerLink.href} className={footerLinkClassName}>
      {footerLink.label}
    </Link>
  );
}

/** The site footer, laid out as table cells: the project, then one column per link group. */
export function SiteFooter() {
  return (
    <footer className="border-t bg-fd-card/40">
      <div className="mx-auto grid w-full max-w-6xl px-4 py-12 text-sm lg:grid-cols-[1.3fr_3fr]">
        <div className="flex flex-col gap-4 pb-8 lg:pr-8 lg:pb-0">
          <Link href="/" className="flex w-fit items-center gap-2">
            <DbTableSketchLogo />
            <span className="text-base font-semibold">DBTableSketch</span>
          </Link>
          <p className="max-w-xs text-fd-muted-foreground">
            Design your database visually or in code, in your browser or on your own server.
          </p>
          <a
            href={repositoryUrl}
            aria-label="DBTableSketch on GitHub"
            className="w-fit rounded-md border p-2 text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-foreground"
          >
            <GitHubLogoIcon aria-hidden="true" className="size-4" />
          </a>
        </div>
        <nav
          aria-label="Footer"
          className="grid overflow-hidden rounded-lg border bg-fd-card sm:grid-cols-3"
        >
          {footerColumns.map((footerColumn) => (
            <div
              key={footerColumn.heading}
              className="border-b last:border-b-0 sm:border-r sm:border-b-0 sm:last:border-r-0"
            >
              <h2 className="border-b bg-blueprint-soft px-4 py-2 font-mono text-xs font-medium">
                {footerColumn.heading}
              </h2>
              <ul>
                {footerColumn.links.map((footerLink) => (
                  <li key={footerLink.label} className="border-b px-4 py-2 last:border-b-0">
                    <FooterLinkItem footerLink={footerLink} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t">
        <p className="mx-auto w-full max-w-6xl px-4 py-5 font-mono text-xs text-fd-muted-foreground">
          -- open source under the AGPL-3.0 license; every feature is free
        </p>
      </div>
      <FooterWordmark />
    </footer>
  );
}
