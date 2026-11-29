// Every user-facing string, in one place from the start (11-ui-architecture.md, Strings and
// localization), so adding languages later (TH-02) does not mean rewriting components.
export const messages = {
  appName: "DBTableSketch",
  tagline: "Design database diagrams by drawing or by writing DBML.",
  versionLabel: (version: string, channel: string) => `Version ${version} (${channel})`,
  toggleTheme: "Toggle light and dark theme",
  editorComingSoon: "The diagram editor is coming soon.",
  editorTitle: (diagramId: string) => `Diagram ${diagramId}`,
  backToDiagrams: "Back to your diagrams",
  sourceCode: "Source code",
};
