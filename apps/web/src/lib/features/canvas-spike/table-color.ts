// SPIKE-01 (#305): the theme token for a table's hex color, so the spike nodes use the same
// `--table-*` tokens as the design preview.
import { spikeTableColors } from "./generate-spike-diagram.ts";

const tokenNames = ["blue", "teal", "amber", "rose", "violet", "green"];

export function tableColorToken(color: string | null): string {
  const index = color ? spikeTableColors.indexOf(color) : -1;
  return index >= 0 ? `var(--table-${tokenNames[index]})` : "var(--muted-foreground)";
}
