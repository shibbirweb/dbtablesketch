import defaultMdxComponents from "fumadocs-ui/mdx";
import type { MDXComponents } from "mdx/types";
import type { AnchorHTMLAttributes, ComponentType } from "react";

import { InstallWithAi } from "@/components/download/install-with-ai";
import { repositoryUrl } from "@/lib/community-links";
import { basePath } from "@/lib/layout.shared";

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    // `<InstallWithAi />` in docs/wiki (D3 of the download-page plan): renders nothing until a
    // release is shown.
    InstallWithAi: () => <InstallWithAi />,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

type AnchorProps = AnchorHTMLAttributes<HTMLAnchorElement>;

/**
 * Where a docs/wiki link that leaves the wiki folder (written for GitHub, such as
 * `../../CHANGELOG.md`) points on the website: the changelog page, or the file on GitHub. Other
 * links get undefined and are handled by Fumadocs.
 */
export function repositoryFileLink(href: string): string | undefined {
  const repositoryPath = /^(?:\.\.\/){2,}(.+)$/.exec(href)?.[1];
  if (repositoryPath === undefined) {
    return undefined;
  }
  return repositoryPath === "CHANGELOG.md"
    ? `${basePath}/changelog/`
    : `${repositoryUrl}/blob/develop/${repositoryPath}`;
}

/**
 * Links in docs/wiki Markdown, as in SendMock: `/app/...` goes to the app (a separate build, so
 * a plain anchor with the base path), links out of the wiki folder go to the changelog page or
 * GitHub, and everything else, including relative `.md` links, goes through Fumadocs' relative
 * link.
 */
export function createDocsLink(RelativeLink: ComponentType<AnchorProps>) {
  return function DocsLink({ href, children, ...anchorProps }: AnchorProps) {
    const repositoryLink = href ? repositoryFileLink(href) : undefined;
    if (repositoryLink !== undefined) {
      return (
        <a href={repositoryLink} {...anchorProps}>
          {children}
        </a>
      );
    }
    if (href?.startsWith("/app")) {
      return (
        <a href={`${basePath}${href}`} {...anchorProps}>
          {children}
        </a>
      );
    }
    return (
      <RelativeLink href={href} {...anchorProps}>
        {children}
      </RelativeLink>
    );
  };
}

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
