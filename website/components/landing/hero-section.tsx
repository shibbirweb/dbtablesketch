import { MousePointer2Icon, ServerIcon } from "lucide-react";

import { repositoryUrl } from "@/lib/community-links";
import {
  designDatabases,
  exportFormats,
  namesInSentence,
  sqlImportDatabases,
} from "@/lib/landing/product-facts";
import type { ShownRelease } from "@/lib/download/shown-release";
import { appUrl, downloadPageUrl } from "@/lib/layout.shared";

import { ErDiagramIllustration } from "./er-diagram-illustration";

/**
 * The landing page's first screen: what DBTableSketch does today, beside a schema on its grid.
 * Open the app is its only button until a release has a Docker image; with the shown release
 * (WS-07.2, which always has one) a Self-host button beside it opens `/download/` (WS-07.9).
 */
export function HeroSection({ shownRelease }: { shownRelease: ShownRelease | null }) {
  return (
    <section id="hero" className="relative overflow-hidden border-b">
      <div
        aria-hidden="true"
        className="blueprint-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,black_40%,transparent_80%)]"
      />
      <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pt-16 pb-16 sm:pt-20 xl:grid-cols-[1fr_auto] xl:pt-24">
        <div className="flex flex-col items-start gap-6">
          <a
            href={repositoryUrl}
            className="inline-flex items-center gap-2 rounded-md border bg-fd-card px-3 py-1 font-mono text-xs text-fd-muted-foreground transition-colors hover:text-fd-foreground"
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-key" />
            -- in early development, follow along on GitHub
          </a>
          <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl">
            Design your database on a{" "}
            <span className="font-mono font-semibold text-blueprint">canvas</span>
          </h1>
          <p className="max-w-xl text-lg text-fd-muted-foreground">
            An open source database diagram tool. Draw tables and relationships for{" "}
            {namesInSentence(designDatabases)}, import DBML, a Rails schema.rb or a SQL dump from{" "}
            {namesInSentence(sqlImportDatabases)}, and export {namesInSentence(exportFormats)}. Your
            diagrams are saved in this browser or in files on your device, and it all runs in your
            browser.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={appUrl}
              className="inline-flex items-center gap-2 rounded-md bg-blueprint px-5 py-2.5 text-sm font-medium text-fd-background shadow-sm transition-opacity hover:opacity-90"
            >
              <MousePointer2Icon aria-hidden="true" className="size-4" />
              Open the app
            </a>
            {shownRelease !== null && (
              <a
                href={downloadPageUrl}
                className="inline-flex items-center gap-2 rounded-md border bg-fd-card px-5 py-2.5 text-sm font-medium text-fd-foreground shadow-sm transition-colors hover:bg-fd-accent"
              >
                <ServerIcon aria-hidden="true" className="size-4" />
                Self-host
              </a>
            )}
          </div>
          <p className="font-mono text-xs text-fd-muted-foreground">
            runs in your browser · AGPL-3.0
          </p>
        </div>
        <ErDiagramIllustration />
      </div>
    </section>
  );
}
