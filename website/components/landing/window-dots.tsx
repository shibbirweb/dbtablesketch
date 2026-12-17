/** The quick start window's three dots, drawn as in a terminal. */
export function WindowDots() {
  return (
    <span aria-hidden="true" className="flex gap-1.5 pb-2.5">
      <span className="size-2.5 rounded-full border border-blueprint/60" />
      <span className="size-2.5 rounded-full border border-blueprint/60" />
      <span className="size-2.5 rounded-full border border-blueprint/60" />
    </span>
  );
}
