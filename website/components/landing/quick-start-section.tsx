import type { ReactNode } from "react";

import { exportFormats, namesInSentence, sqlImportDatabases } from "@/lib/landing/product-facts";
import { appUrl } from "@/lib/layout.shared";

import { SectionHeading } from "./section-heading";

type QuickStartStep = {
  /** The terminal-like line shown above the step's sentence. */
  command: string;
  sentence: ReactNode;
};

const quickStartSteps: QuickStartStep[] = [
  {
    command: "open",
    sentence: (
      <>
        <a href={appUrl} className="font-medium text-blueprint underline underline-offset-4">
          Open the app
        </a>
        . Nothing to install and no account to make.
      </>
    ),
  },
  {
    command: "import dump.sql",
    sentence: `Draw tables on the canvas, or paste or drop a SQL dump from ${namesInSentence(sqlImportDatabases)}.`,
  },
  {
    command: "export",
    sentence: `Export it as ${namesInSentence(exportFormats, "and")}, or keep it saved in the browser.`,
  },
];

/**
 * The quick start for the first beta: one Browser panel, since the app runs in the browser today.
 * The Docker tab and its Install with AI prompt join with the Docker image in Phase 1b (D7, D8),
 * which is when the label becomes a real tab list.
 */
export function QuickStartSection() {
  return (
    <section
      id="quick-start"
      aria-labelledby="quick-start-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20"
    >
      <SectionHeading
        headingId="quick-start-heading"
        query="-- no install, no account"
        title="Start in your browser"
        description="Three steps from an empty page to a diagram you can share."
      />
      <div className="mt-10 overflow-hidden rounded-lg border bg-fd-card shadow-sm">
        <div className="flex items-end gap-3 border-b bg-blueprint-soft px-4 pt-2">
          <span aria-hidden="true" className="flex gap-1.5 pb-2.5">
            <span className="size-2.5 rounded-full border border-blueprint/60" />
            <span className="size-2.5 rounded-full border border-blueprint/60" />
            <span className="size-2.5 rounded-full border border-blueprint/60" />
          </span>
          <span
            data-quick-start-tab="browser"
            className="-mb-px rounded-t-md border border-b-0 bg-fd-card px-4 py-1.5 font-mono text-xs text-fd-foreground"
          >
            browser
          </span>
        </div>
        <ol className="flex flex-col gap-6 p-6 font-mono text-sm">
          {quickStartSteps.map((step, index) => (
            <li key={step.command} className="flex gap-4">
              <span className="w-5 shrink-0 text-fd-muted-foreground">{index + 1}.</span>
              <div className="flex flex-col gap-1.5">
                <p className="text-fd-foreground">
                  <span className="text-blueprint">$</span> {step.command}
                  {index === quickStartSteps.length - 1 && (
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
      </div>
    </section>
  );
}
