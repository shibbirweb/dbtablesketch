import {
  ArrowLeftRightIcon,
  ArrowRightIcon,
  CheckIcon,
  FileJsonIcon,
  GaugeIcon,
  HardDriveIcon,
  KeyboardIcon,
  type LucideIcon,
  MoonIcon,
  ShieldCheckIcon,
  SquareMousePointerIcon,
  SunIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import {
  exportFormats,
  importFormats,
  namesInSentence,
  sqlImportDatabases,
} from "@/lib/landing/product-facts";
import { cn } from "@/lib/utils";

import { SchemaTableCard } from "./schema-table-card";
import { SectionHeading } from "./section-heading";

type FeatureCard = {
  id: string;
  title: string;
  description: string;
  Icon: LucideIcon;
  /** A small static picture drawn from the site's own pieces; hidden from screen readers. */
  scene: () => ReactNode;
  /** Wide cards span two columns from tablet width up. */
  isWide?: boolean;
};

const chipClassName = "rounded border bg-fd-card px-2 py-0.5 font-mono text-[11px] shadow-sm";

function CanvasEditorScene() {
  return (
    <div className="flex flex-col items-center justify-center sm:flex-row">
      <SchemaTableCard
        tableName="users"
        className="w-40"
        columns={[
          { name: "id", type: "bigint", key: "primary" },
          { name: "email", type: "varchar" },
        ]}
      />
      <span className="block h-6 w-px bg-blueprint sm:h-px sm:w-8" />
      <SchemaTableCard
        tableName="orders"
        isSelected
        className="w-40"
        columns={[
          { name: "id", type: "bigint", key: "primary" },
          { name: "user_id", type: "bigint", key: "foreign" },
        ]}
      />
    </div>
  );
}

function ImportAndExportScene() {
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
      <div className="flex flex-wrap justify-center gap-1.5">
        {importFormats.map((format) => (
          <span key={format.id} className={chipClassName}>
            {format.name}
          </span>
        ))}
      </div>
      <ArrowRightIcon className="size-4 rotate-90 text-blueprint sm:rotate-0" />
      <span className="rounded-md border-2 border-blueprint bg-fd-card px-3 py-1 font-mono text-xs font-semibold">
        diagram
      </span>
      <ArrowRightIcon className="size-4 rotate-90 text-blueprint sm:rotate-0" />
      <div className="flex max-w-56 flex-wrap justify-center gap-1.5">
        {exportFormats.map((format) => (
          <span key={format.id} className={chipClassName}>
            {format.name}
          </span>
        ))}
      </div>
    </div>
  );
}

function SavingScene() {
  return (
    <div className="flex w-full max-w-56 items-center gap-2 rounded-md border bg-fd-card px-3 py-2 font-mono text-[11px] shadow-sm">
      <FileJsonIcon className="size-4 shrink-0 text-blueprint" />
      <span className="truncate text-fd-foreground">diagram.dbts.json</span>
      <span className="ml-auto flex items-center gap-1 text-fd-muted-foreground">
        <CheckIcon className="size-3 text-blueprint" />
        saved
      </span>
    </div>
  );
}

function SchemaChecksScene() {
  return (
    <div className="flex w-full max-w-56 flex-col gap-2 rounded-md border bg-fd-card p-2.5 text-[11px] shadow-sm">
      <span className="flex items-center gap-1.5 font-mono text-fd-foreground">
        <TriangleAlertIcon className="size-3.5 shrink-0 text-key" />
        orders.user_id has no index
      </span>
      <span className="self-start rounded border border-blueprint px-2 py-0.5 font-medium text-blueprint">
        Add an index
      </span>
    </div>
  );
}

function LargeDiagramsScene() {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="grid grid-cols-12 gap-0.5">
        {Array.from({ length: 48 }, (_, tableIndex) => (
          <span
            key={tableIndex}
            className={cn(
              "h-2 w-3 rounded-[1px] border border-blueprint/50 bg-blueprint-soft",
              tableIndex % 7 === 3 && "bg-blueprint/40",
            )}
          />
        ))}
      </div>
      <span className="font-mono text-[11px] text-fd-muted-foreground">2,000 tables</span>
    </div>
  );
}

function KeyboardAndThemesScene() {
  const keyCapClassName =
    "rounded border border-b-2 bg-fd-card px-2 py-0.5 font-mono text-[11px] text-fd-foreground";
  return (
    <div className="flex items-center gap-4">
      <span className="flex items-center gap-1">
        <kbd className={keyCapClassName}>Mod</kbd>
        <kbd className={keyCapClassName}>/</kbd>
      </span>
      <span className="flex overflow-hidden rounded-md border shadow-sm">
        <span className="flex size-7 items-center justify-center bg-fd-background">
          <SunIcon className="size-3.5 text-key" />
        </span>
        <span className="flex size-7 items-center justify-center bg-fd-foreground">
          <MoonIcon className="size-3.5 text-fd-background" />
        </span>
      </span>
    </div>
  );
}

/** The six cards, one per thing the real editor does today (Known facts of the plan's part 3). */
const featureCards: FeatureCard[] = [
  {
    id: "canvas-editor",
    title: "Canvas editor",
    description:
      "Draw tables, columns and relationships on the canvas, gather tables in groups and add notes. Align and space tables, and undo any change.",
    Icon: SquareMousePointerIcon,
    scene: CanvasEditorScene,
    isWide: true,
  },
  {
    id: "import-and-export",
    title: "Import and export",
    description: `Import a SQL dump from ${namesInSentence(sqlImportDatabases)} or a diagram saved as JSON, and export ${namesInSentence(exportFormats, "and")}.`,
    Icon: ArrowLeftRightIcon,
    scene: ImportAndExportScene,
    isWide: true,
  },
  {
    id: "saving",
    title: "Saving on this device",
    description:
      "Diagrams autosave in the browser or in a linked file or folder on this device. Nothing is sent to a server.",
    Icon: HardDriveIcon,
    scene: SavingScene,
  },
  {
    id: "schema-checks",
    title: "Schema checks",
    description:
      "The Issues panel lists errors and warnings with their table, each table shows a badge, and many issues fix in one click.",
    Icon: ShieldCheckIcon,
    scene: SchemaChecksScene,
  },
  {
    id: "large-diagrams",
    title: "Large diagrams",
    description:
      "Pan and zoom stay smooth with 2,000 tables, and the Memory and performance panel shows how the editor is doing.",
    Icon: GaugeIcon,
    scene: LargeDiagramsScene,
  },
  {
    id: "keyboard-and-themes",
    title: "Keyboard and themes",
    description:
      "Light and dark themes, shortcuts that follow your keyboard layout, a Keyboard shortcuts sheet, and names and announcements for screen readers.",
    Icon: KeyboardIcon,
    scene: KeyboardAndThemesScene,
  },
];

/** What the editor does today, as a grid of six cards (07-site.md, Features). */
export function FeaturesSection() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="scroll-mt-20 border-y bg-fd-card/50"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-20">
        <SectionHeading
          headingId="features-heading"
          query="SELECT feature FROM editor WHERE works_today;"
          title="What you can do today"
          description="Everything here works in the app now, for everyone, with no account."
        />
        <ul data-feature-list className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {featureCards.map((card) => (
            <li
              key={card.id}
              data-feature={card.id}
              className={cn(
                "flex flex-col overflow-hidden rounded-lg border bg-fd-background shadow-sm",
                card.isWide && "md:col-span-2",
              )}
            >
              <div
                aria-hidden="true"
                className="blueprint-grid flex min-h-36 items-center justify-center border-b px-4 py-6"
              >
                {card.scene()}
              </div>
              <div className="flex flex-col gap-2 p-5">
                <h3 className="flex items-center gap-2 font-semibold">
                  <card.Icon aria-hidden="true" className="size-4 text-blueprint" />
                  {card.title}
                </h3>
                <p className="text-sm text-fd-muted-foreground">{card.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
