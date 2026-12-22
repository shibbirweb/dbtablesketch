// The dialects the real editor's status bar menu switches a diagram between (DB-14.1, DB-02.1, DB-10.1).
export const switchableDialects = ["postgresql", "mysql", "mariadb", "sqlite"] as const;

export type SwitchableDialect = (typeof switchableDialects)[number];
