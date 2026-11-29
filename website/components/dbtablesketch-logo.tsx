import { cn } from "@/lib/utils";

/**
 * The DBTableSketch mark: a table card with its header row, a column divider and an amber key
 * dot for the primary key, in blueprint blue. Decorative; the name sits beside it.
 */
export function DbTableSketchLogo({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-blueprint text-fd-background",
        className,
      )}
    >
      <svg viewBox="0 0 32 32" className="size-full" xmlns="http://www.w3.org/2000/svg">
        <rect
          x="6.5"
          y="7.5"
          width="19"
          height="17"
          rx="2"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path d="M6.5 12.5h19M13 12.5v12" stroke="currentColor" strokeWidth="2" />
        <circle cx="9.75" cy="16.5" r="1.6" fill="var(--key)" />
      </svg>
    </span>
  );
}
