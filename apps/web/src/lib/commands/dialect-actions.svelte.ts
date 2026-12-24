// Switching the diagram's dialect from the status bar (DB-14.1): one `dialect.change` through the
// core, one undo step (D14). The core converts the types, defaults and enums and reports every
// column without an exact match, which the Issues panel lists while the diagram stays in that
// dialect (DB-14.2).
import type { DialectChangeReport } from "@dbtablesketch/core-protocol";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import type { DialectSwitchReport } from "#lib/features/issues/dialect-change-issues.ts";
import type { SwitchableDialect } from "#lib/features/shell/switchable-dialects.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { isSchemaEditable } from "./apply-edit.ts";
import type { SchemaPause } from "./schema-pause.ts";

type Dependencies = {
  session: CoreSession;
  /** Whether the diagram can be edited here now (not read-only, not edited in another tab). */
  isEditable: () => boolean;
  /** Why the schema cannot change now though the diagram can (CM-04.7). */
  schemaPause?: SchemaPause;
};

/** The core's report in the shape the Issues panel lists on both editors. */
export function switchReportOf(report: DialectChangeReport): DialectSwitchReport {
  return {
    toDialect: report.to,
    columns: report.columns_without_exact_match.map((column) => ({
      tableId: column.table_id,
      columnId: column.column_id,
      tableName: column.table_name,
      columnName: column.column_name,
      oldType: column.old_type,
      newType: column.new_type,
    })),
  };
}

export class DialectActions {
  /** The last switch's columns without an exact match (DB-14.2). */
  switchReport = $state.raw<DialectSwitchReport | null>(null);
  readonly #dependencies: Dependencies;

  constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  /** Whether the core can switch dialects; without it the status bar shows a plain badge. */
  get canChangeDialect(): boolean {
    return this.#dependencies.session.can("op:dialect.change");
  }

  /** Switches the diagram to the dialect as one undo step; returns whether the core took it. */
  async changeDialect(dialect: SwitchableDialect): Promise<boolean> {
    const { session } = this.#dependencies;
    if (!isSchemaEditable(this.#dependencies) || session.dialect === dialect) {
      return false;
    }
    try {
      const applied = await session.apply(messages.dialectChanged(messages.dialectNames[dialect]), [
        { op: "dialect.change", dialect },
      ]);
      if (applied.dialect_change) {
        this.switchReport = switchReportOf(applied.dialect_change);
      }
      return true;
    } catch (error) {
      toast.error(messages.tableEditing.notChanged, { description: (error as Error).message });
      return false;
    }
  }
}
