// The dialects the status bar's menu switches a diagram between (DB-14.1).
export const switchableDialects = ["postgresql", "mysql"] as const;

export type SwitchableDialect = (typeof switchableDialects)[number];

export function isSwitchableDialect(value: string): value is SwitchableDialect {
  return (switchableDialects as readonly string[]).includes(value);
}
