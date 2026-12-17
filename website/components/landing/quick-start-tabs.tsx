"use client";

import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";

import { WindowDots } from "./window-dots";

export type QuickStartTab = {
  /** `browser`, `docker` or `binaries`: the tab's label and the end of its ids. */
  id: string;
  /** Rendered on the server, so every panel's text is in the page without JavaScript. */
  panel: ReactNode;
};

/** The arrow keys, Home and End move the selection along the tab list (WAI-ARIA tabs pattern). */
function tabIndexAfterKey(key: string, currentIndex: number, tabCount: number): number | null {
  if (key === "ArrowRight") {
    return (currentIndex + 1) % tabCount;
  }
  if (key === "ArrowLeft") {
    return (currentIndex - 1 + tabCount) % tabCount;
  }
  if (key === "Home") {
    return 0;
  }
  if (key === "End") {
    return tabCount - 1;
  }
  return null;
}

/**
 * The quick start's tab list once a release has a Docker image (WS-07.9): Browser, Docker and
 * Binaries in one window frame. The first tab is selected; the others' panels are hidden by a
 * class, which the `noscript` style undoes, so without JavaScript every panel shows, the first one
 * on top.
 */
export function QuickStartTabs({ tabs }: { tabs: QuickStartTab[] }) {
  const [selectedTabId, setSelectedTabId] = useState(tabs[0]?.id ?? "");
  const tabButtons = useRef(new Map<string, HTMLButtonElement>());

  function selectTabAfterKey(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    const nextIndex = tabIndexAfterKey(event.key, currentIndex, tabs.length);
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    if (nextTab === undefined) {
      return;
    }
    setSelectedTabId(nextTab.id);
    tabButtons.current.get(nextTab.id)?.focus();
  }

  return (
    <>
      <noscript>
        <style>{"[data-quick-start-panel] { display: block; }"}</style>
      </noscript>
      <div className="flex items-end gap-3 border-b bg-blueprint-soft px-4 pt-2">
        <WindowDots />
        <div role="tablist" aria-label="Ways to start" className="flex gap-1">
          {tabs.map((tab, index) => {
            const isSelected = tab.id === selectedTabId;
            return (
              <button
                key={tab.id}
                ref={(tabButton) => {
                  if (tabButton === null) {
                    tabButtons.current.delete(tab.id);
                  } else {
                    tabButtons.current.set(tab.id, tabButton);
                  }
                }}
                type="button"
                role="tab"
                id={`quick-start-tab-${tab.id}`}
                aria-selected={isSelected}
                aria-controls={`quick-start-panel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                data-quick-start-tab={tab.id}
                onClick={() => setSelectedTabId(tab.id)}
                onKeyDown={(event) => selectTabAfterKey(event, index)}
                className={
                  isSelected
                    ? "-mb-px rounded-t-md border border-b-0 bg-fd-card px-4 py-1.5 font-mono text-xs text-fd-foreground"
                    : "rounded-t-md border border-transparent px-4 py-1.5 font-mono text-xs text-fd-muted-foreground transition-colors hover:text-fd-foreground"
                }
              >
                {tab.id}
              </button>
            );
          })}
        </div>
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`quick-start-panel-${tab.id}`}
          aria-labelledby={`quick-start-tab-${tab.id}`}
          data-quick-start-panel={tab.id}
          tabIndex={0}
          className={tab.id === selectedTabId ? undefined : "hidden"}
        >
          {tab.panel}
        </div>
      ))}
    </>
  );
}
