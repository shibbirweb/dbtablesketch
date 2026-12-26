<script lang="ts">
  // One column of the table open in the Tables list (CO-02.1): name and type fields, the
  // nullable toggle (`?`, as on the canvas), the key type, the attributes toggle that opens the
  // attributes row as in the design preview (CO-04.2) and a `...` menu with Link to (a
  // relationship drawn by keyboard, RL-01), Edit link to ... for each of its links (the popup
  // opened by keyboard, TH-04.1), the comment field (CO-12), the attributes row,
  // moving (CO-13.2), adding a column below and deleting (CO-14). An enum or set column shows
  // its values row under it (CO-09.3); on PostgreSQL the values and the name are its named
  // enum's, shared by every column using it (CO-09.5). Keyboard: Enter in the name moves to the
  // type; Enter in the type moves to the enum's values, the next column, or adds one after the
  // last; Ctrl/Cmd+Enter adds a column below. A change is saved
  // (one undo step) when the field is left, not on every keystroke. The grip at the row's left
  // edge drags the column to a new place (CO-13.1); Alt+ArrowUp and Alt+ArrowDown anywhere in
  // the row, or the arrow keys on the grip, move it one place (CO-13.2). Focusing the row
  // highlights the column here and on the canvas (CO-17). With Show comment fields on, every
  // row shows its comment field (CO-12.4); with Show link details on, a column that is a line's
  // end shows its links as pills that open the relationship (RL-08.2). An unlinked `<name>_id`
  // column the core reports shows the design preview's "Link to <table>.<column>?" under it, which
  // links it as one undo step (RL-01.3).
  import ArrowDownIcon from "@lucide/svelte/icons/arrow-down";
  import ArrowUpIcon from "@lucide/svelte/icons/arrow-up";
  import CircleDashedIcon from "@lucide/svelte/icons/circle-dashed";
  import CopyIcon from "@lucide/svelte/icons/copy";
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
  import FingerprintIcon from "@lucide/svelte/icons/fingerprint";
  import GripVerticalIcon from "@lucide/svelte/icons/grip-vertical";
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import LinkIcon from "@lucide/svelte/icons/link";
  import ListTreeIcon from "@lucide/svelte/icons/list-tree";
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import Settings2Icon from "@lucide/svelte/icons/settings-2";
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import type { Column, Id, SuggestedLink, Table } from "@dbtablesketch/core-protocol";
  import { tick } from "svelte";

  import { page } from "$app/state";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { useColumnActions } from "#lib/commands/column-actions.svelte.ts";
  import { useRelationshipActions } from "#lib/commands/relationship-actions.svelte.ts";
  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { copyDocsLink } from "#lib/features/docs/copy-docs-link.ts";
  import { docsColumnAddress } from "#lib/features/docs/docs-addresses.ts";
  import { linkToSuggestedTarget, suggestedLinkLabel } from "#lib/features/issues/issue-fixes.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { shownNameOf } from "#lib/features/canvas-ui/name-with-schema.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useCoreSession } from "#lib/state/core-session.svelte.ts";
  import { useDiagramEnums } from "#lib/state/diagram-enums.svelte.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { useTableDetails } from "#lib/state/table-details.svelte.ts";
  import { useTypeCatalog } from "#lib/state/type-catalog.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { attachedLinksOf, type AttachedLink } from "./attached-links.ts";
  import { columnAttributeSummary } from "./column-attribute-summary.ts";
  import ColumnAttributesRow from "./column-attributes-row.svelte";
  import ColumnAttributesToggle from "./column-attributes-toggle.svelte";
  import ColumnCommentField from "./column-comment-field.svelte";
  import { columnKeyType, columnKeyTypes, type ColumnKeyType } from "./column-keys.ts";
  import ColumnTypePicker from "./column-type-picker.svelte";
  import LinkColumnDialog from "./link-column-dialog.svelte";
  import { catalogTypeOf, typeSupports, typeText } from "./column-type-text.ts";
  import { defaultText } from "./default-values.ts";
  import EnumValuesRow from "./enum-values-row.svelte";
  import { callsItIdentity, canBeIdentity, identityOf } from "./identity-rules.ts";
  import { loadCheckEditor } from "./load-check-editor.ts";
  import { usesMysqlRules } from "./mysql-rules.ts";
  import { canCountInSqlite, sqliteAffinity } from "./sqlite-rules.ts";

  type Props = {
    table: Table;
    column: Column;
    columnPosition: number;
    dialectName: string;
    /** Whether a line starts at this column, marked with a link in its name field. */
    isForeignKey?: boolean;
    /** The column the core suggests linking this one to (RL-01.3), if any. */
    suggestedLink?: SuggestedLink | undefined;
    /** Whether this row is being dragged, whether any row of the list is, and how far this row
     * has moved from its place (following the pointer, or moved aside, CO-13.3). */
    isDragged: boolean;
    isDragging: boolean;
    shiftY: number;
    onGripPointerDown: (event: PointerEvent) => void;
  };

  let {
    table,
    column,
    columnPosition,
    dialectName,
    isForeignKey = false,
    suggestedLink,
    isDragged,
    isDragging,
    shiftY,
    onGripPointerDown,
  }: Props = $props();

  const actions = useColumnActions();
  const relationshipActions = useRelationshipActions();
  const details = useTableDetails();
  const selection = useSelectionState();
  const catalog = useTypeCatalog();
  const namedEnums = useDiagramEnums();
  const session = useCoreSession();
  const index = useDiagramIndex();
  const layout = useLayoutState();
  const viewport = useViewportState();
  const place = useDiagramPlace();

  let rowElement = $state<HTMLLIElement | null>(null);
  let nameField = $state<HTMLInputElement | null>(null);
  let commentField = $state<ReturnType<typeof ColumnCommentField> | null>(null);
  let isEditingComment = $state(false);
  let isLinkDialogOpen = $state(false);
  /** The attributes row (CO-04.2), opened by its toggle on the row or from the ... menu. */
  let areAttributesOpen = $state(false);
  let isCheckDraftOpen = $state(false);
  /**
   * The column's links, read when its `...` menu opens, each with an Edit link item (TH-04.1),
   * and while Show link details is on, for its link pills (RL-08.2).
   */
  let attachedLinks = $state.raw<AttachedLink[]>([]);
  /** Edit link was chosen: the closing menu leaves focus to the relationship popup. */
  let isPopupTakingFocus = false;
  /** The type change saving now, if any, so Enter in the type can wait for it. */
  let typeChange: Promise<unknown> | null = null;

  const keyType = $derived(columnKeyType(table, column));
  /**
   * The suggested target as "<table>.<column>" while the diagram can be edited, read for this
   * row only (a large diagram has hundreds of suggestions, P2).
   */
  const linkSuggestionLabel = $derived(
    suggestedLink && actions.isEditable
      ? suggestedLinkLabel(suggestedLink, {
          tableName: (tableId) => shownNameOf(index.get(tableId)) || undefined,
          loadedTable: (tableId) => details.table(tableId),
        })
      : undefined,
  );

  /** Links the column to its suggestion and selects nothing, as the design preview. */
  function linkToSuggestion(target: SuggestedLink) {
    void linkToSuggestedTarget({ tableId: table.id, columnId: column.id }, target, {
      tableDetail: async (tableId) => {
        const detail = await session.objectDetail(tableId).catch(() => null);
        return detail?.kind === "table" ? detail.table : null;
      },
      link: (source, linkTarget, names) =>
        relationshipActions.link(source, linkTarget, names, false, false),
    });
  }
  const isSelected = $derived(selection.selectedColumnId === column.id);
  const isLast = $derived(columnPosition === table.columns.length - 1);

  const isMySql = $derived(usesMysqlRules(catalog.catalog?.dialect));
  const isSqlite = $derived(catalog.catalog?.dialect === "sqlite");
  const columnTypeText = $derived(typeText(column.type, namedEnums.names));
  /** On SQL Server, the column's seed and increment when it is an identity column (CO-07). */
  const isSqlserver = $derived(catalog.catalog?.dialect === "sqlserver");
  const identity = $derived(isSqlserver ? identityOf(column) : null);
  const isCounting = $derived(column.auto_increment || identity !== null);
  /** SQLite counts in one key only, and SQL Server in whole numbers (DB-10.4, CO-07.1). */
  const canCount = $derived(
    typeSupports(catalog.catalog, column.type, "auto_increment") &&
      (!isSqlite || canCountInSqlite(table, column)) &&
      (!isSqlserver || canBeIdentity(columnTypeText)),
  );
  /** On SQLite the type field's tooltip says the affinity its name gives (DB-10.3). */
  const typeTooltip = $derived(
    isSqlite && "name" in column.type
      ? editorMessages.sqliteTypes.affinityOf(columnTypeText, sqliteAffinity(column.type.name))
      : undefined,
  );
  /** The named enum the column uses (PostgreSQL, CO-09.5), once the enums have loaded. */
  const namedEnum = $derived(
    "enum_id" in column.type ? namedEnums.get(column.type.enum_id) : undefined,
  );
  /** On PostgreSQL the picker lists the diagram's named enums too (CO-09.5). */
  const namedEnumChoices = $derived(
    catalog.catalog?.dialect === "postgresql"
      ? namedEnums.enums.map((candidate) => ({
          name: candidate.name,
          description:
            candidate.values.map((value) => value.name).join(", ") || messages.enumNoValues,
        }))
      : [],
  );
  /** An enum or set column's own values (CO-09.3), or its named enum's (CO-09.5). */
  const enumValues = $derived(
    namedEnum
      ? namedEnum.values.map((value) => value.name)
      : "name" in column.type && typeSupports(catalog.catalog, column.type, "values")
        ? (column.type.values ?? [])
        : null,
  );
  const defaultValueText = $derived(
    defaultText(
      column.default,
      catalogTypeOf(catalog.catalog, column.type)?.family,
      catalog.catalog,
    ),
  );
  const attributeSummary = $derived(
    columnAttributeSummary({
      defaultValue: defaultValueText,
      isAutoIncrement: isCounting,
      isUnsigned: column.unsigned && isMySql,
      checks: column.checks.map((check) => check.expression),
    }),
  );

  // A new column's name takes focus with its text selected (CO-01.1).
  $effect(() => {
    if (actions.columnNameToFocus === column.id && nameField) {
      actions.columnNameToFocus = null;
      nameField.focus();
      nameField.select();
    }
  });

  /** Copies the link of the column in the docs (CO-16.1), by the names the diagram has now. */
  function copyLinkToColumn() {
    const schemaName = index.get(table.id)?.schema_name ?? null;
    const docsAddress = place.docsPath(page.params.id ?? "");
    void copyDocsLink(
      docsColumnAddress(docsAddress, { schemaName, name: table.name }, column.name),
    );
  }

  function selectThisColumn() {
    if (selection.selectedColumnId !== column.id) {
      selection.selectColumn(table.id, column.id);
    }
  }

  function focusField(columnId: string, field: "name" | "type") {
    const input = document.querySelector<HTMLInputElement>(
      `[data-column-${field}="${CSS.escape(columnId)}"]`,
    );
    input?.focus();
    input?.select();
  }

  function addColumnBelow() {
    void actions.addColumn(table.id, columnPosition + 1);
  }

  async function saveName(input: HTMLInputElement) {
    const isRenamed = await actions.renameColumn(table, column, input.value);
    if (!isRenamed) {
      input.value = column.name;
    }
  }

  function handleNameKeyDown(event: KeyboardEvent) {
    const input = event.currentTarget as HTMLInputElement;
    if (event.key === "Escape") {
      input.value = column.name;
      return;
    }
    if (event.key !== "Enter") {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (input.value !== column.name) {
      void saveName(input);
    }
    if (event.metaKey || event.ctrlKey) {
      addColumnBelow();
    } else {
      focusField(column.id, "type");
    }
  }

  /** Reads the column's links for the menu when it opens. */
  async function loadAttachedLinks() {
    attachedLinks = await attachedLinksOf(session, table, column);
  }

  /**
   * Shows the table on the canvas, then selects the link, which opens its popup in focus, as the
   * design preview's Edit link does (TH-04.1).
   */
  function editLink(relationshipId: Id) {
    const entry = index.get(table.id);
    if (entry) {
      viewport.centerOn(entry);
    }
    selection.selectRelationship(relationshipId);
    layout.isRelationshipPopupFocusWanted = true;
    isPopupTakingFocus = true;
  }

  /** Opens the comment field under the row and focuses it (CO-12). */
  function startEditingComment() {
    isEditingComment = true;
    void tick().then(() => commentField?.focusAndSelect());
  }

  /**
   * After Enter in the type picker: an enum's values come next (CO-09.3), else the next
   * column's name, or a new column after the last.
   */
  async function moveOnFromType(withModifier: boolean) {
    if (!withModifier && typeChange) {
      await typeChange;
      await details.whenFetched(table.id);
      await tick();
    }
    const valueField = document.querySelector<HTMLInputElement>(
      `[data-enum-value-input="${CSS.escape(column.id)}"]`,
    );
    if (!withModifier && valueField) {
      valueField.focus();
      return;
    }
    const nextColumn = table.columns[columnPosition + 1];
    if (withModifier || !nextColumn) {
      addColumnBelow();
    } else {
      focusField(nextColumn.id, "name");
    }
  }

  /**
   * Moves the column one place and keeps focus where it was, since the row's elements move in
   * the page once the table's detail comes back.
   */
  async function moveBy(offset: number) {
    const focused = document.activeElement as HTMLElement | null;
    const selector = focused?.dataset.columnName
      ? `[data-column-name="${CSS.escape(column.id)}"]`
      : focused?.dataset.columnType
        ? `[data-column-type="${CSS.escape(column.id)}"]`
        : `[data-column-grip="${CSS.escape(column.id)}"]`;
    if (focused === nameField && nameField && nameField.value !== column.name) {
      await saveName(nameField);
    }
    const isMoved = await actions.moveColumn(table, column, columnPosition + offset);
    if (isMoved) {
      await details.whenFetched(table.id);
      await tick();
      document.querySelector<HTMLElement>(selector)?.focus();
    }
  }

  // While Show link details is on, the pills follow every change to the diagram (RL-08.2).
  $effect(() => {
    if (!layout.isLinkDetailsShown) {
      return;
    }
    void session.revision;
    let isCurrent = true;
    void attachedLinksOf(session, table, column).then((links) => {
      if (isCurrent) {
        attachedLinks = links;
      }
    });
    return () => {
      isCurrent = false;
    };
  });

  // The row listens for the move keys from any of its controls (they bubble up to it).
  $effect(() => {
    const row = rowElement;
    if (!row) {
      return;
    }
    const handleMoveKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
        return;
      }
      const isGrip = (event.target as HTMLElement).closest("[data-column-grip]") !== null;
      if (!event.altKey && !isGrip) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      void moveBy(event.key === "ArrowUp" ? -1 : 1);
    };
    row.addEventListener("keydown", handleMoveKey);
    return () => row.removeEventListener("keydown", handleMoveKey);
  });

  const keyIconClass = "size-3.5";
  const fieldClass =
    "h-8 min-w-0 rounded-md border bg-background px-2 font-mono text-[12.5px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none disabled:opacity-60";
  const iconButtonLook =
    "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
  /** A button that cannot be used in a read-only diagram looks dimmed. */
  const iconButton = `${iconButtonLook} disabled:pointer-events-none disabled:opacity-40`;
</script>

{#snippet keyIcon(shownKeyType: ColumnKeyType)}
  {#if shownKeyType === "primary"}
    <KeyRoundIcon aria-hidden="true" class="{keyIconClass} text-key" />
  {:else if shownKeyType === "unique"}
    <FingerprintIcon aria-hidden="true" class="{keyIconClass} text-blueprint" />
  {:else if shownKeyType === "index"}
    <ListTreeIcon aria-hidden="true" class="{keyIconClass} text-blueprint" />
  {:else}
    <CircleDashedIcon aria-hidden="true" class="{keyIconClass} opacity-60" />
  {/if}
{/snippet}

<li
  class="group/column rounded-md {isDragged
    ? 'relative z-10 bg-card shadow-lg ring-1 ring-blueprint/50 select-none'
    : isDragging
      ? 'motion-safe:transition-transform motion-safe:duration-150'
      : ''}"
  style={isDragging ? `transform: translateY(${shiftY}px);` : undefined}
  data-column-editor={column.id}
  data-selected={isSelected ? "" : undefined}
  bind:this={rowElement}
  onfocusin={selectThisColumn}
>
  <div class="flex items-center gap-1">
    <!-- Only the grip starts a drag, so the fields keep working. Shown on hover and focus, and
         always on touch screens, which have no hover. -->
    <button
      type="button"
      data-column-grip={column.id}
      class="-mr-0.5 flex h-8 w-3.5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground opacity-0 group-focus-within/column:opacity-100 group-hover/column:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none active:cursor-grabbing disabled:hidden pointer-coarse:opacity-100 {isDragged
        ? 'cursor-grabbing text-blueprint opacity-100'
        : ''}"
      aria-label={messages.columnGripOf(column.name)}
      title={messages.columnGripOf(column.name)}
      disabled={!actions.isEditable}
      onpointerdown={onGripPointerDown}
    >
      <GripVerticalIcon aria-hidden="true" class="size-3.5" />
    </button>
    <div class="relative min-w-0 flex-[11]">
      {#if isForeignKey}
        <LinkIcon
          aria-hidden="true"
          class="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-blueprint"
        />
      {/if}
      <input
        bind:this={nameField}
        data-column-name={column.id}
        class="{fieldClass} w-full {isForeignKey ? 'pl-6' : ''} {column.comment &&
        !layout.areCommentFieldsShown
          ? 'pr-7'
          : ''} {keyType === 'primary' ? 'font-semibold' : ''}"
        value={column.name}
        spellcheck="false"
        autocomplete="off"
        aria-label={messages.columnNameOf(column.name)}
        disabled={!actions.isEditable}
        onchange={(event) => void saveName(event.currentTarget)}
        onkeydown={handleNameKeyDown}
      />
      {#if column.comment && !layout.areCommentFieldsShown}
        <button
          type="button"
          class="absolute top-1/2 right-1 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
          aria-label={messages.editCommentOf(column.name)}
          title={column.comment}
          onclick={startEditingComment}
        >
          <MessageSquareIcon aria-hidden="true" class="size-3.5" />
        </button>
      {/if}
    </div>
    <ColumnTypePicker
      value={columnTypeText}
      tooltip={typeTooltip}
      columnId={column.id}
      ariaLabel={messages.columnTypeOf(column.name)}
      {dialectName}
      unlistedTypeNote={isSqlite
        ? (typeName) => editorMessages.sqliteTypes.anyTypeName(sqliteAffinity(typeName))
        : undefined}
      namedEnums={namedEnumChoices}
      isDisabled={!actions.isEditable}
      onFocus={selectThisColumn}
      onCommit={(typeTextValue) => {
        const change = actions.setColumnType(table, column, typeTextValue);
        typeChange = change;
        void change.finally(() => {
          if (typeChange === change) {
            typeChange = null;
          }
        });
      }}
      onEnter={(withModifier) => void moveOnFromType(withModifier)}
    />
    <!-- A primary key is never nullable: its ? is disabled but drawn as the design preview draws
         it, undimmed; only a read-only diagram dims it. -->
    <button
      type="button"
      class="{actions.isEditable
        ? iconButtonLook
        : iconButton} font-mono text-sm font-semibold aria-pressed:bg-warning/15 aria-pressed:text-warning"
      aria-pressed={column.nullable}
      aria-label={messages.columnNullableOf(column.name)}
      title={messages.nullableToggleHint}
      disabled={!actions.isEditable || keyType === "primary"}
      onclick={() => void actions.setNullable(table, column, !column.nullable)}
    >
      ?
    </button>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        class={iconButton}
        aria-label={messages.columnKeyTypeOf(column.name, messages.keyTypes[keyType])}
        title={messages.keyTypes[keyType]}
        disabled={!actions.isEditable}
      >
        {@render keyIcon(keyType)}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content class="w-44" align="end">
        <DropdownMenu.Label class="text-xs text-muted-foreground">
          {messages.keyType}
        </DropdownMenu.Label>
        <DropdownMenu.RadioGroup
          value={keyType}
          onValueChange={(chosen) =>
            void actions.setKeyType(table, column, chosen as ColumnKeyType)}
        >
          {#each columnKeyTypes as choice (choice)}
            <DropdownMenu.RadioItem value={choice} closeOnSelect>
              {@render keyIcon(choice)}
              {messages.keyTypes[choice]}
            </DropdownMenu.RadioItem>
          {/each}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
    <ColumnAttributesToggle
      columnId={column.id}
      columnName={column.name}
      {attributeSummary}
      isOpen={areAttributesOpen}
      onToggle={() => (areAttributesOpen = !areAttributesOpen)}
    />
    <DropdownMenu.Root
      onOpenChange={(isOpen) => {
        if (isOpen) {
          void loadAttachedLinks();
        }
      }}
    >
      <DropdownMenu.Trigger class={iconButton} aria-label={messages.columnMoreOf(column.name)}>
        <EllipsisIcon aria-hidden="true" class="size-4" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        class="w-60"
        align="end"
        onCloseAutoFocus={(event) => {
          if (isPopupTakingFocus) {
            isPopupTakingFocus = false;
            event.preventDefault();
          }
        }}
      >
        <DropdownMenu.Item
          disabled={!actions.isEditable}
          onSelect={() => (isLinkDialogOpen = true)}
        >
          <LinkIcon aria-hidden="true" />{messages.linkTo}…
        </DropdownMenu.Item>
        {#each attachedLinks as attachedLink (attachedLink.relationshipId)}
          <DropdownMenu.Item onSelect={() => editLink(attachedLink.relationshipId)}>
            <Settings2Icon aria-hidden="true" />{messages.editLinkTo(attachedLink.otherLabel)}
          </DropdownMenu.Item>
        {/each}
        <DropdownMenu.Item onSelect={startEditingComment}>
          <MessageSquareIcon aria-hidden="true" />{column.comment
            ? messages.editComment
            : messages.addComment}
        </DropdownMenu.Item>
        <DropdownMenu.Item onSelect={() => (areAttributesOpen = true)}>
          <SlidersHorizontalIcon aria-hidden="true" />{messages.columnAttributes.open}
        </DropdownMenu.Item>
        <DropdownMenu.Item onSelect={copyLinkToColumn}>
          <CopyIcon aria-hidden="true" />{editorMessages.docs.copyColumnLink}
        </DropdownMenu.Item>
        <DropdownMenu.Separator />
        <DropdownMenu.Item
          disabled={!actions.isEditable || columnPosition === 0}
          onSelect={() => void moveBy(-1)}
        >
          <ArrowUpIcon aria-hidden="true" />{messages.moveColumnUp}
          <DropdownMenu.Shortcut class="font-mono tracking-normal">
            {formatShortcut("Alt+↑")}
          </DropdownMenu.Shortcut>
        </DropdownMenu.Item>
        <DropdownMenu.Item disabled={!actions.isEditable || isLast} onSelect={() => void moveBy(1)}>
          <ArrowDownIcon aria-hidden="true" />{messages.moveColumnDown}
          <DropdownMenu.Shortcut class="font-mono tracking-normal">
            {formatShortcut("Alt+↓")}
          </DropdownMenu.Shortcut>
        </DropdownMenu.Item>
        <DropdownMenu.Item disabled={!actions.isEditable} onSelect={addColumnBelow}>
          <PlusIcon aria-hidden="true" />{messages.addColumnBelow}
          <DropdownMenu.Shortcut class="font-mono tracking-normal">
            {formatShortcut("Mod+Enter")}
          </DropdownMenu.Shortcut>
        </DropdownMenu.Item>
        <DropdownMenu.Separator />
        <DropdownMenu.Item
          variant="destructive"
          disabled={!actions.isEditable}
          onSelect={() => void actions.deleteColumn(table, column)}
        >
          <Trash2Icon aria-hidden="true" />{messages.deleteColumn}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  </div>
  {#if enumValues}
    <EnumValuesRow
      columnId={column.id}
      columnName={column.name}
      values={enumValues}
      namedEnum={namedEnum
        ? {
            name: namedEnum.name,
            sharedColumnCount: namedEnum.column_count,
            onRename: (enumName) => actions.renameEnum(table, namedEnum.id, enumName),
          }
        : undefined}
      isDisabled={!actions.isEditable}
      onValuesChange={async (values) => {
        if (namedEnum) {
          await actions.setEnumValues(table, namedEnum.id, values);
          return;
        }
        await actions.setValues(table, column, values);
        await details.whenFetched(table.id);
      }}
    />
  {/if}
  {#if areAttributesOpen}
    <!-- Only what the type takes, from the core's catalog (CO-04.1, CO-06, CO-08). -->
    <ColumnAttributesRow
      columnId={column.id}
      columnName={column.name}
      defaultValue={defaultValueText}
      isAutoIncrement={isCounting}
      {identity}
      isUnsigned={column.unsigned}
      showsAutoIncrement={canCount}
      showsUnsigned={typeSupports(catalog.catalog, column.type, "unsigned")}
      saysAutoIncrement={!callsItIdentity(catalog.catalog?.dialect)}
      isDisabled={!actions.isEditable}
      onDefaultValueChange={(defaultValue) => void actions.setDefault(table, column, defaultValue)}
      onAutoIncrementChange={(isAutoIncrement) =>
        actions.setAutoIncrement(table, column, isAutoIncrement)}
      onIdentityChange={(newIdentity) => actions.setIdentity(table, column, newIdentity)}
      onUnsignedChange={(isUnsigned) => void actions.setUnsigned(table, column, isUnsigned)}
      onClose={() => (areAttributesOpen = false)}
    >
      {#await loadCheckEditor() then { default: CheckEditor }}
        <CheckEditor {table} {column} bind:isDraftOpen={isCheckDraftOpen} />
      {/await}
    </ColumnAttributesRow>
  {/if}
  {#if isLinkDialogOpen}
    <LinkColumnDialog {table} {column} onClose={() => (isLinkDialogOpen = false)} />
  {/if}
  {#if isEditingComment || layout.areCommentFieldsShown}
    <ColumnCommentField
      bind:this={commentField}
      columnId={column.id}
      columnName={column.name}
      comment={column.comment}
      placeholder={layout.areCommentFieldsShown
        ? messages.addCommentPlaceholder
        : messages.commentOf(column.name)}
      nextColumnId={table.columns[columnPosition + 1]?.id}
      isDisabled={!actions.isEditable}
      onSave={(comment) => void actions.setComment(table, column, comment)}
      onLeave={() => (isEditingComment = false)}
    />
  {/if}
  {#if layout.isLinkDetailsShown && attachedLinks.length > 0}
    <ul class="mt-1 mb-1.5 ml-1 flex flex-wrap gap-1" aria-label={messages.linksOf(column.name)}>
      {#each attachedLinks as attachedLink (attachedLink.relationshipId)}
        <li>
          <button
            type="button"
            title={messages.editLinkTo(attachedLink.otherLabel)}
            onclick={() => editLink(attachedLink.relationshipId)}
            class="inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 font-mono text-[11px] hover:border-blueprint/60 hover:bg-blueprint-soft focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none {attachedLink.isFromThisColumn
              ? 'border-blueprint/35 bg-blueprint-soft/50 text-foreground'
              : 'border-border bg-background text-muted-foreground'}"
          >
            <span class="sr-only">{messages.editLinkPrefix}</span>
            <span aria-hidden="true" class={attachedLink.isFromThisColumn ? "text-blueprint" : ""}>
              {attachedLink.isFromThisColumn ? "→" : "←"}
            </span>
            <span>{attachedLink.otherLabel}</span>
            <span class="rounded bg-blueprint px-1 font-semibold text-primary-foreground">
              {attachedLink.kindFromThisSide}
            </span>
            {#if attachedLink.isOptional}
              <span class="rounded border border-warning px-1 text-foreground">
                {messages.optionalEnd}
              </span>
            {/if}
            {#if attachedLink.onDelete}
              <span class="text-muted-foreground">
                {messages.onDeleteShort}<span class="text-foreground"
                  >{messages.referentialActions[attachedLink.onDelete]}</span
                >
              </span>
            {/if}
            {#if attachedLink.onUpdate}
              <span class="text-muted-foreground">
                {messages.onUpdateShort}<span class="text-foreground"
                  >{messages.referentialActions[attachedLink.onUpdate]}</span
                >
              </span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  {#if suggestedLink && linkSuggestionLabel}
    {@const target = suggestedLink}
    <button
      type="button"
      class="mt-0.5 mb-1 ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11.5px] text-blueprint hover:bg-blueprint-soft"
      onclick={() => linkToSuggestion(target)}
    >
      <LinkIcon aria-hidden="true" class="size-3" />{messages.suggestLink(linkSuggestionLabel)}
    </button>
  {/if}
</li>
