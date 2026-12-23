import type { ReactNode } from "react";

import { dockerRunCommand, serverAddress } from "@/lib/download/download-commands";
import type { ShownRelease } from "@/lib/download/shown-release";
import { exportFormats, namesInSentence, sqlImportDatabases } from "@/lib/landing/product-facts";
import { appUrl, downloadPageUrl } from "@/lib/layout.shared";

import { QuickStartTabs } from "./quick-start-tabs";
import { SectionHeading } from "./section-heading";
import { WindowDots } from "./window-dots";

type QuickStartStep = {
  /** The terminal-like line shown above the step's sentence. */
  command: string;
  sentence: ReactNode;
};

const linkClassName = "font-medium text-blueprint underline underline-offset-4";

const browserSteps: QuickStartStep[] = [
  {
    command: "open",
    sentence: (
      <>
        <a href={appUrl} className={linkClassName}>
          Open the app
        </a>
        . Nothing to install and no account to make.
      </>
    ),
  },
  {
    command: "import dump.sql",
    sentence: `Draw tables on the canvas, or paste or drop DBML, a Rails schema.rb or a SQL dump from ${namesInSentence(sqlImportDatabases)}.`,
  },
  {
    command: "export",
    sentence: `Export it as ${namesInSentence(exportFormats, "and")}, or keep it saved in the browser.`,
  },
];

/** WS-07.9: the Docker command and the address to open, from the Download page's own source. */
function dockerSteps(release: ShownRelease): QuickStartStep[] {
  return [
    {
      command: dockerRunCommand(release),
      sentence: (
        <>
          Run DBTableSketch {release.version} with Docker. Your diagrams stay in the{" "}
          <code>dbtablesketch-data</code> volume.
        </>
      ),
    },
    {
      command: `open ${serverAddress}`,
      sentence: `Open ${serverAddress}, where setup starts.`,
    },
  ];
}

const binariesSteps: QuickStartStep[] = [
  {
    command: "download",
    sentence: (
      <>
        Get the file for your OS from the{" "}
        <a href={downloadPageUrl} className={linkClassName}>
          Download page
        </a>
        , with its size, its SHA-256 and the commands that start it.
      </>
    ),
  },
];

/** A panel's steps, each a terminal-like line above its sentence; the caret ends the last one. */
function QuickStartSteps({ panelId, steps }: { panelId: string; steps: QuickStartStep[] }) {
  return (
    <ol data-quick-start-steps={panelId} className="flex flex-col gap-6 p-6 font-mono text-sm">
      {steps.map((step, index) => (
        <li key={step.command} className="flex gap-4">
          <span className="w-5 shrink-0 text-fd-muted-foreground">{index + 1}.</span>
          <div className="flex min-w-0 flex-col gap-1.5">
            <p data-quick-start-command className="text-fd-foreground [overflow-wrap:anywhere]">
              <span className="text-blueprint">$</span> {step.command}
              {index === steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className="terminal-caret ml-1 inline-block h-4 w-2 translate-y-0.5 bg-blueprint"
                />
              )}
            </p>
            <p className="font-sans text-fd-muted-foreground">{step.sentence}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * The quick start. Without a shown release, one Browser panel, since the app runs in the browser
 * (WS-02.1). Once a release has a Docker image (WS-07.9), a real tab list: Browser, Docker with
 * WS-07.3's command, and Binaries, which links the Download page.
 */
export function QuickStartSection({ shownRelease }: { shownRelease: ShownRelease | null }) {
  return (
    <section
      id="quick-start"
      aria-labelledby="quick-start-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20"
    >
      {shownRelease === null ? (
        <SectionHeading
          headingId="quick-start-heading"
          query="-- no install, no account"
          title="Start in your browser"
          description="Three steps from an empty page to a diagram you can share."
        />
      ) : (
        <SectionHeading
          headingId="quick-start-heading"
          query="-- in your browser or on your server"
          title="Start in your browser, or self-host"
          description="Open the app with nothing to install, or run your own server with Docker or a binary."
        />
      )}
      <div className="mt-10 overflow-hidden rounded-lg border bg-fd-card shadow-sm">
        {shownRelease === null ? (
          <>
            <div className="flex items-end gap-3 border-b bg-blueprint-soft px-4 pt-2">
              <WindowDots />
              <span
                data-quick-start-tab="browser"
                className="-mb-px rounded-t-md border border-b-0 bg-fd-card px-4 py-1.5 font-mono text-xs text-fd-foreground"
              >
                browser
              </span>
            </div>
            <QuickStartSteps panelId="browser" steps={browserSteps} />
          </>
        ) : (
          <QuickStartTabs
            tabs={[
              {
                id: "browser",
                panel: <QuickStartSteps panelId="browser" steps={browserSteps} />,
              },
              {
                id: "docker",
                panel: <QuickStartSteps panelId="docker" steps={dockerSteps(shownRelease)} />,
              },
              {
                id: "binaries",
                panel: <QuickStartSteps panelId="binaries" steps={binariesSteps} />,
              },
            ]}
          />
        )}
      </div>
    </section>
  );
}
