import { dockerRunCommand, serverAddress } from "@/lib/download/download-commands";
import type { ShownRelease } from "@/lib/download/shown-release";

import { CopyCommandButton } from "./copy-command-button";

/** WS-07.3: the Docker command first, its Copy button and the address to open. */
export function DockerSection({ release }: { release: ShownRelease }) {
  const command = dockerRunCommand(release);
  return (
    <section aria-labelledby="docker-heading" className="grid gap-3" data-testid="docker-command">
      <h2 id="docker-heading" className="text-xl font-semibold">
        Docker
      </h2>
      <p className="text-fd-muted-foreground">
        Run the server with Docker. Your diagrams stay in the <code>dbtablesketch-data</code>{" "}
        volume.
      </p>
      <div className="flex items-start gap-2 rounded-md border bg-fd-muted p-3">
        <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-sm text-fd-foreground">
          <code data-testid="docker-command-text">{command}</code>
        </pre>
        <CopyCommandButton command={command} label="Copy the Docker command" />
      </div>
      <p>
        Then open <code className="font-mono text-blueprint">{serverAddress}</code>, where setup
        starts.
      </p>
    </section>
  );
}
