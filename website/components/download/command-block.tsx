/** Shell lines in a code block, one per line, each selectable as plain text. */
export function CommandBlock({ commands }: { commands: string[] }) {
  return (
    <pre className="overflow-x-auto rounded-md border bg-fd-muted px-3 py-2 font-mono text-sm text-fd-foreground">
      <code>{commands.join("\n")}</code>
    </pre>
  );
}
