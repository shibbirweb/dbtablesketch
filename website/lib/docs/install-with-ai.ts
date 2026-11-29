// The Install with AI prompt on the getting started page (WS-05.2, 07-site.md) may only use
// commands its guide documents. These read both from docs/wiki/ so a test can compare them.

/** The lines of every fenced code block in the given language (`sh`, `text`). */
export function codeBlockLines(markdown: string, language: string): string[] {
  const lines: string[] = [];
  const blockPattern = new RegExp(`^( *)\`\`\`${language}\\n([\\s\\S]*?)^\\1\`\`\``, "gm");
  for (const match of markdown.matchAll(blockPattern)) {
    const indentation = match[1] ?? "";
    for (const line of (match[2] ?? "").replace(/\n$/, "").split("\n")) {
      lines.push(line.startsWith(indentation) ? line.slice(indentation.length) : line);
    }
  }
  return lines;
}

/** The text of the prompt: the `text` code block under the "Install with AI" heading. */
export function installWithAiPrompt(gettingStartedMarkdown: string): string {
  const section = /^## Install with AI\n([\s\S]*?)(?=^## )/m.exec(gettingStartedMarkdown)?.[1];
  if (section === undefined) {
    throw new Error('The getting started page has no "## Install with AI" section.');
  }
  return codeBlockLines(section, "text").join("\n");
}

/** The commands the prompt lets the agent run: its lines that start with `$ `. */
export function promptCommands(prompt: string): string[] {
  return prompt
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("$ "))
    .map((line) => line.slice(2).trim());
}

/** The commands the guide documents: every line of its `sh` code blocks. */
export function guideCommands(guideMarkdown: string): string[] {
  return codeBlockLines(guideMarkdown, "sh")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}
