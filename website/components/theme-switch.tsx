"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { type ComponentProps, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

const themeChoices = [
  { theme: "light", label: "Light", Icon: SunIcon },
  { theme: "dark", label: "Dark", Icon: MoonIcon },
] as const;

const subscribeToNothing = () => () => {};

/**
 * Light or dark, one button each: a button sets exactly the theme it shows, and clicking the
 * current one keeps it. Replaces Fumadocs' switch (lib/layout.shared.tsx); the theme follows the
 * system until a button is clicked. Which button is pressed is known only in the browser.
 */
export function ThemeSwitch({ className, ...props }: ComponentProps<"div">) {
  const { resolvedTheme, setTheme } = useTheme();
  const isInBrowser = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
  const currentTheme = isInBrowser ? resolvedTheme : undefined;

  return (
    <div
      role="group"
      aria-label="Theme"
      data-theme-toggle=""
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md border bg-fd-card p-0.5",
        className,
      )}
      {...props}
    >
      {themeChoices.map(({ theme, label, Icon }) => {
        const isCurrent = currentTheme === theme;
        return (
          <button
            key={theme}
            type="button"
            aria-label={label}
            aria-pressed={isCurrent}
            onClick={() => setTheme(theme)}
            className={cn(
              "rounded-[5px] p-1.5 text-fd-muted-foreground transition-colors hover:text-fd-foreground",
              isCurrent && "bg-blueprint-soft text-blueprint hover:text-blueprint",
            )}
          >
            <Icon aria-hidden="true" className="size-3.5" />
          </button>
        );
      })}
    </div>
  );
}
