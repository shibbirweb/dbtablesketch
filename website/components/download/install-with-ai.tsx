import { installWithAiPrompt } from "@/lib/download/install-with-ai";
import { loadShownRelease } from "@/lib/download/load-shown-release";
import type { ShownRelease } from "@/lib/download/shown-release";

import { CopyCommandButton } from "./copy-command-button";

/**
 * WS-05.2, WS-07.7: the Install with AI prompt with its Copy button, on `/download/` and the
 * getting started page (`<InstallWithAi />` in docs/wiki/getting-started.md). Nothing without a
 * shown release (D3 of the download-page plan): the prompt installs that release.
 */
export function InstallWithAi({ release = loadShownRelease() }: { release?: ShownRelease | null }) {
  if (release === null) {
    return null;
  }
  const prompt = installWithAiPrompt(release);
  return (
    <section aria-labelledby="install-with-ai" className="grid gap-3" data-testid="install-with-ai">
      <h2 id="install-with-ai" className="text-xl font-semibold">
        Install with AI
      </h2>
      <p className="text-fd-muted-foreground">
        Copy this prompt into an AI coding agent on the computer where DBTableSketch should run. It
        checks the computer, asks you Docker or a binary, shows each command before it runs it, and
        starts the server.
      </p>
      <div className="not-prose flex items-start gap-2 rounded-md border bg-fd-muted p-3">
        <pre className="min-w-0 flex-1 font-mono text-sm whitespace-pre-wrap wrap-anywhere text-fd-foreground">
          <code data-testid="install-with-ai-prompt">{prompt}</code>
        </pre>
        <CopyCommandButton text={prompt} label="Copy the Install with AI prompt" />
      </div>
    </section>
  );
}
