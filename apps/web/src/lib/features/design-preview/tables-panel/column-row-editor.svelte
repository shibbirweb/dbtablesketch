<script lang="ts">
  // One column in the open table of the Tables list (CO-02): name and type fields, the nullable
  // toggle (`?`, as on the canvas), the key type and a `...` menu with Link to, move and delete.
  // Keyboard: Enter in the name moves to the type; Enter in the type moves to the next column or
  // adds one after the last; Ctrl/Cmd+Enter adds a column below. A change is saved (one undo
  // step) when the field is left, not on every keystroke. The grip at the row's left edge drags
  // the column to a new place (CO-13.1); Alt+ArrowUp and Alt+ArrowDown anywhere in the row, or
  // the arrow keys on the grip, move it one place (CO-13.2).
  import ArrowDownIcon from "@lucide/svelte/icons/arrow-down";
  import ArrowUpIcon from "@lucide/svelte/icons/arrow-up";
  import CircleDashedIcon from "@lucide/svelte/icons/circle-dashed";
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
  import FingerprintIcon from "@lucide/svelte/icons/fingerprint";
  import GripVerticalIcon from "@lucide/svelte/icons/grip-vertical";
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import LinkIcon from "@lucide/svelte/icons/link";
  import ListTreeIcon from "@lucide/svelte/icons/list-tree";
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";
  import Settings2Icon from "@lucide/svelte/icons/settings-2";
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import UnlinkIcon from "@lucide/svelte/icons/unlink";
  import { tick } from "svelte";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import {
    PreviewDiagram,
    usePreviewDiagram,
  } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import { suggestedLinkTarget } from "#lib/features/design-preview/preview-issues.ts";
  import type {
    ColumnKeyType,
    SampleColumn,
    SampleTable,
  } from "#lib/features/design-preview/sample-schema.ts";
  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import ColumnTypePicker from "./column-type-picker.svelte";
  import ColumnAttributesRow from "./column-attributes-row.svelte";
  import EnumValuesRow from "./enum-values-row.svelte";
  import type { ColumnTypeDefinition } from "#lib/features/design-preview/postgresql-types.ts";
  import { dialectTypes } from "#lib/features/design-preview/preview-dialects.ts";
  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    table: SampleTable;
    column: SampleColumn;
    columnIndex: number;
    onFocusColumn: (columnId: string) => void;
    /** Whether this row is being dragged, and how far it has moved from its place. */
    isDragged: boolean;
    dragOffsetY: number;
    onGripPointerDown: (event: PointerEvent) => void;
  };

  let {
    table,
    column,
    columnIndex,
    onFocusColumn,
    isDragged,
    dragOffsetY,
    onGripPointerDown,
  }: Props = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();
  /** The dialect's types, and on PostgreSQL the diagram's named enums (feature 4). */
  const pickerTypes = $derived<ColumnTypeDefinition[]>([
    ...dialectTypes(diagram.dialect),
    ...(diagram.dialect === "postgresql"
      ? diagram.enums.map((namedEnum) => ({
          name: namedEnum.name,
          group: "enums" as const,
          aliases: [],
          description: namedEnum.values.join(", ") || messages.enumNoValues,
        }))
      : []),
  ]);
  const isEnumColumn = $derived(PreviewDiagram.isEnumColumn(column));

  let rowElement = $state<HTMLLIElement | null>(null);
  let nameField = $state<HTMLInputElement | null>(null);
  let commentField = $state<HTMLInputElement | null>(null);
  let isEditingComment = $state(false);
  /** The attributes row (feature 13), opened by its toggle on the row or from the ... menu. */
  let areAttributesOpen = $state(false);
  const attributeSummary = $derived(
    [
      column.defaultValue ? `default ${column.defaultValue}` : "",
      column.isAutoIncrement ? "auto increment" : "",
      column.isUnsigned && diagram.dialect === "mysql" ? "unsigned" : "",
    ]
      .filter((part) => part !== "")
      .join(", "),
  );
  const hasAttributes = $derived(attributeSummary !== "");
  let isCommentEditCancelled = false;

  /**
   * Opens the comment field under the row. Focus moves there after the menu that may have
   * opened it has handed focus back to its button.
   */
  function startEditingComment() {
    isEditingComment = true;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        commentField?.focus();
        commentField?.select();
      }),
    );
  }

  const keyTypes: ColumnKeyType[] = ["primary", "unique", "index", "none"];
  const isForeignKey = $derived(diagram.foreignKeyColumnIds.has(column.id));
  const linkSuggestion = $derived(suggestedLinkTarget(diagram, table, column));
  /** Every relationship this column is an end of, with the column at the other end. */
  const attachedLinks = $derived(
    diagram.relationships
      .filter(
        (relationship) =>
          relationship.fromColumnId === column.id || relationship.toColumnId === column.id,
      )
      .map((relationship) => {
        const isFromThisColumn = relationship.fromColumnId === column.id;
        const otherTableId = isFromThisColumn ? relationship.toTableId : relationship.fromTableId;
        const otherColumnId = isFromThisColumn
          ? relationship.toColumnId
          : relationship.fromColumnId;
        // The kind as seen from this column: the foreign key side reads N:1, the other 1:N.
        const cardinality =
          relationship.kind === "one_to_one" ? "1:1" : isFromThisColumn ? "N:1" : "1:N";
        return {
          relationship,
          isFromThisColumn,
          cardinality,
          otherLabel: `${diagram.table(otherTableId)?.name}.${diagram.column(otherTableId, otherColumnId)?.name}`,
        };
      }),
  );

  /** Shows the table on the canvas, then selects the link, which opens its popup in focus. */
  function editLink(relationshipId: string) {
    editor.locateTable(table.id);
    editor.select({ kind: "relationship", id: relationshipId });
    editor.isRelationshipPopupFocusWanted = true;
  }
  /** Columns this one can point at: the key columns of every table (the same table too). */
  const linkTargets = $derived(
    diagram.tables.flatMap((targetTable) =>
      targetTable.columns
        .filter(
          (targetColumn) =>
            targetColumn.id !== column.id &&
            (targetColumn.keyType === "primary" || targetColumn.keyType === "unique"),
        )
        .map((targetColumn) => ({
          tableId: targetTable.id,
          columnId: targetColumn.id,
          label: `${targetTable.name}.${targetColumn.name}`,
        })),
    ),
  );

  $effect(() => {
    if (editor.columnToFocus === column.id && nameField) {
      nameField.focus();
      nameField.select();
      editor.columnToFocus = null;
    }
  });

  function focusField(columnId: string, field: "name" | "type") {
    const input = document.querySelector<HTMLInputElement>(
      `[data-column-${field}="${CSS.escape(columnId)}"]`,
    );
    input?.focus();
    input?.select();
  }

  async function addColumnAfterThis() {
    const columnId = diagram.addColumn(table.id, column.id);
    await tick();
    if (columnId) {
      focusField(columnId, "name");
    }
  }

  function handleKeyDown(event: KeyboardEvent, field: "name" | "type") {
    if (event.key !== "Enter") {
      return;
    }
    event.preventDefault();
    (event.currentTarget as HTMLInputElement).dispatchEvent(new Event("change"));
    if (event.metaKey || event.ctrlKey) {
      void addColumnAfterThis();
      return;
    }
    if (field === "name") {
      focusField(column.id, "type");
      return;
    }
    const nextColumn = table.columns[columnIndex + 1];
    if (nextColumn) {
      focusField(nextColumn.id, "name");
    } else {
      void addColumnAfterThis();
    }
  }

  /** After Enter in the type picker: the next column's name, or a new column after the last. */
  function moveOnFromType(withModifier: boolean) {
    if (withModifier) {
      void addColumnAfterThis();
      return;
    }
    if (isEnumColumn) {
      // An enum's values come next.
      void tick().then(() =>
        document
          .querySelector<HTMLInputElement>(`[data-enum-value-input="${CSS.escape(column.id)}"]`)
          ?.focus(),
      );
      return;
    }
    const nextColumn = table.columns[columnIndex + 1];
    if (nextColumn) {
      focusField(nextColumn.id, "name");
    } else {
      void addColumnAfterThis();
    }
  }

  /**
   * Moves the column one place from the keyboard and keeps focus where it was, since the row's
   * elements are moved in the page. A name being typed is saved first.
   */
  async function moveWithKeyboard(event: KeyboardEvent) {
    const offset = event.key === "ArrowUp" ? -1 : 1;
    const isGrip = (event.target as HTMLElement).closest("[data-column-grip]") !== null;
    if (!(event.altKey || isGrip) || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const focusedElement = document.activeElement as HTMLElement | null;
    if (focusedElement === nameField) {
      nameField?.dispatchEvent(new Event("change"));
    }
    diagram.moveColumn(table.id, column.id, offset);
    await tick();
    focusedElement?.focus();
  }

  // The row listens for the move keys from any of its controls (they bubble up to it).
  $effect(() => {
    const row = rowElement;
    if (!row) {
      return;
    }
    const handleMoveKey = (event: KeyboardEvent) => void moveWithKeyboard(event);
    row.addEventListener("keydown", handleMoveKey);
    return () => row.removeEventListener("keydown", handleMoveKey);
  });

  const keyIconClass = "size-3.5";
  const fieldClass =
    "h-8 min-w-0 rounded-md border bg-background px-2 font-mono text-[12.5px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none";
  const iconButton =
    "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
</script>

{#snippet keyIcon(keyType: ColumnKeyType)}
  {#if keyType === "primary"}
    <KeyRoundIcon aria-hidden="true" class="{keyIconClass} text-key" />
  {:else if keyType === "unique"}
    <FingerprintIcon aria-hidden="true" class="{keyIconClass} text-blueprint" />
  {:else if keyType === "index"}
    <ListTreeIcon aria-hidden="true" class="{keyIconClass} text-blueprint" />
  {:else}
    <CircleDashedIcon aria-hidden="true" class="{keyIconClass} opacity-60" />
  {/if}
{/snippet}

<li
  class="group/column {isDragged
    ? 'relative z-10 rounded-md bg-card shadow-lg ring-1 ring-blueprint/50 select-none'
    : ''}"
  style={isDragged ? `transform: translateY(${dragOffsetY}px);` : undefined}
  data-column-editor={column.id}
  data-dragging={isDragged ? "" : undefined}
  bind:this={rowElement}
>
  <div class="flex items-center gap-1">
    <!-- Only the grip starts a drag, so the fields keep working. Shown on hover and focus, and
         always on touch screens, which have no hover. -->
    <button
      type="button"
      data-column-grip={column.id}
      class="-mr-0.5 flex h-8 w-3.5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground opacity-0 group-focus-within/column:opacity-100 group-hover/column:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none active:cursor-grabbing pointer-coarse:opacity-100 {isDragged
        ? 'cursor-grabbing text-blueprint opacity-100'
        : ''}"
      aria-label={messages.columnGripOf(column.name)}
      title={messages.columnGripOf(column.name)}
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
        !editor.areCommentFieldsShown
          ? 'pr-7'
          : ''} {column.keyType === 'primary' ? 'font-semibold' : ''}"
        value={column.name}
        spellcheck="false"
        autocomplete="off"
        aria-label={messages.columnNameOf(column.name)}
        onfocus={() => onFocusColumn(column.id)}
        onchange={(event) =>
          diagram.updateColumn(table.id, column.id, { name: event.currentTarget.value })}
        onkeydown={(event) => handleKeyDown(event, "name")}
      />
      {#if column.comment && !editor.areCommentFieldsShown}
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
      value={column.type}
      types={pickerTypes}
      columnId={column.id}
      ariaLabel={messages.columnTypeOf(column.name)}
      onFocus={() => onFocusColumn(column.id)}
      onCommit={(typeText) => diagram.setColumnType(table.id, column.id, typeText)}
      onEnter={(withModifier) => moveOnFromType(withModifier)}
    />
    <button
      type="button"
      class="{iconButton} font-mono text-sm font-semibold aria-pressed:bg-warning/15 aria-pressed:text-warning"
      aria-pressed={column.isNullable}
      aria-label={messages.columnNullableOf(column.name)}
      title={messages.nullableToggleHint}
      disabled={column.keyType === "primary"}
      onclick={() => diagram.updateColumn(table.id, column.id, { isNullable: !column.isNullable })}
    >
      ?
    </button>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        class={iconButton}
        aria-label={messages.columnKeyTypeOf(column.name, messages.keyTypes[column.keyType])}
        title={messages.keyTypes[column.keyType]}
      >
        {@render keyIcon(column.keyType)}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content class="w-44" align="end">
        <DropdownMenu.Label class="text-xs text-muted-foreground"
          >{messages.keyType}</DropdownMenu.Label
        >
        <DropdownMenu.RadioGroup
          value={column.keyType}
          onValueChange={(keyType) =>
            diagram.updateColumn(table.id, column.id, { keyType: keyType as ColumnKeyType })}
        >
          {#each keyTypes as keyType (keyType)}
            <DropdownMenu.RadioItem value={keyType}>
              {@render keyIcon(keyType)}
              {messages.keyTypes[keyType]}
            </DropdownMenu.RadioItem>
          {/each}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
    <!-- Attributes (feature 13): one click opens the row; lit while the column has any. -->
    <button
      type="button"
      class="{iconButton} {hasAttributes ? 'text-blueprint!' : ''}"
      aria-pressed={areAttributesOpen}
      aria-label={messages.columnAttributes.toggleOf(column.name)}
      title={hasAttributes
        ? messages.columnAttributes.summary(attributeSummary)
        : messages.columnAttributes.open}
      data-column-attributes-toggle={column.id}
      onclick={() => (areAttributesOpen = !areAttributesOpen)}
    >
      <SlidersHorizontalIcon aria-hidden="true" class="size-3.5" />
    </button>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger class={iconButton} aria-label={messages.columnMoreOf(column.name)}>
        <EllipsisIcon aria-hidden="true" class="size-4" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content class="w-60" align="end">
        <DropdownMenu.Sub>
          <DropdownMenu.SubTrigger>
            <LinkIcon aria-hidden="true" />{messages.linkTo}
          </DropdownMenu.SubTrigger>
          <DropdownMenu.SubContent class="max-h-72 w-56 overflow-y-auto">
            {#each linkTargets as linkTarget (linkTarget.columnId)}
              <DropdownMenu.Item
                class="font-mono text-[12.5px]"
                onSelect={() =>
                  diagram.linkColumns(
                    { tableId: table.id, columnId: column.id },
                    { tableId: linkTarget.tableId, columnId: linkTarget.columnId },
                  )}
              >
                {linkTarget.label}
              </DropdownMenu.Item>
            {/each}
          </DropdownMenu.SubContent>
        </DropdownMenu.Sub>
        {#each attachedLinks as attachedLink (attachedLink.relationship.id)}
          <DropdownMenu.Item onSelect={() => editLink(attachedLink.relationship.id)}>
            <Settings2Icon aria-hidden="true" />{messages.editLinkTo(attachedLink.otherLabel)}
          </DropdownMenu.Item>
          <DropdownMenu.Item
            onSelect={() => diagram.deleteRelationship(attachedLink.relationship.id)}
          >
            <UnlinkIcon aria-hidden="true" />{messages.unlinkFrom(attachedLink.otherLabel)}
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
        <DropdownMenu.Separator />
        <DropdownMenu.Item
          disabled={columnIndex === 0}
          onSelect={() => diagram.moveColumn(table.id, column.id, -1)}
        >
          <ArrowUpIcon aria-hidden="true" />{messages.moveColumnUp}
          <DropdownMenu.Shortcut class="font-mono tracking-normal">
            {formatShortcut("Alt+↑")}
          </DropdownMenu.Shortcut>
        </DropdownMenu.Item>
        <DropdownMenu.Item
          disabled={columnIndex === table.columns.length - 1}
          onSelect={() => diagram.moveColumn(table.id, column.id, 1)}
        >
          <ArrowDownIcon aria-hidden="true" />{messages.moveColumnDown}
          <DropdownMenu.Shortcut class="font-mono tracking-normal">
            {formatShortcut("Alt+↓")}
          </DropdownMenu.Shortcut>
        </DropdownMenu.Item>
        <DropdownMenu.Item onSelect={() => void addColumnAfterThis()}>
          {messages.addColumnBelow}
          <DropdownMenu.Shortcut class="font-mono tracking-normal">
            {formatShortcut("Mod+Enter")}
          </DropdownMenu.Shortcut>
        </DropdownMenu.Item>
        <DropdownMenu.Separator />
        <DropdownMenu.Item
          variant="destructive"
          onSelect={() => diagram.deleteColumn(table.id, column.id)}
        >
          <Trash2Icon aria-hidden="true" />{messages.deleteColumn}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  </div>
  {#if isEnumColumn}
    <EnumValuesRow {table} {column} />
  {/if}
  {#if areAttributesOpen}
    <ColumnAttributesRow {table} {column} onClose={() => (areAttributesOpen = false)} />
  {/if}
  {#if isEditingComment || editor.areCommentFieldsShown}
    <div class="mt-1 mb-1 flex items-center gap-1.5 pl-1">
      <MessageSquareIcon aria-hidden="true" class="size-3.5 shrink-0 text-muted-foreground" />
      <input
        bind:this={commentField}
        data-column-comment={column.id}
        class="h-7 min-w-0 flex-1 rounded-md border bg-background px-2 text-[12.5px] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
        value={column.comment ?? ""}
        placeholder={editor.areCommentFieldsShown
          ? messages.addCommentPlaceholder
          : messages.commentOf(column.name)}
        aria-label={messages.commentOf(column.name)}
        title={messages.commentHint}
        onkeydown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            const nextColumn = table.columns[columnIndex + 1];
            const nextCommentField = nextColumn
              ? document.querySelector<HTMLInputElement>(
                  `[data-column-comment="${CSS.escape(nextColumn.id)}"]`,
                )
              : null;
            // With every comment field open, Enter moves down the columns like a SQL script.
            if (nextCommentField) {
              nextCommentField.focus();
            } else {
              event.currentTarget.blur();
            }
          } else if (event.key === "Escape") {
            event.preventDefault();
            isCommentEditCancelled = true;
            event.currentTarget.value = column.comment ?? "";
            event.currentTarget.blur();
          }
        }}
        onblur={(event) => {
          if (!isCommentEditCancelled) {
            diagram.setColumnComment(table.id, column.id, event.currentTarget.value);
          }
          isCommentEditCancelled = false;
          isEditingComment = false;
        }}
      />
    </div>
  {/if}
  {#if editor.isLinkDetailsShown && attachedLinks.length > 0}
    <ul class="mt-1 mb-1.5 ml-1 flex flex-wrap gap-1" aria-label={messages.linksOf(column.name)}>
      {#each attachedLinks as attachedLink (attachedLink.relationship.id)}
        {@const relationship = attachedLink.relationship}
        <li>
          <button
            type="button"
            title={messages.editLinkTo(attachedLink.otherLabel)}
            onclick={() => editLink(relationship.id)}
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
              {attachedLink.cardinality}
            </span>
            {#if attachedLink.isFromThisColumn && relationship.fromOptional}
              <span class="rounded border border-warning px-1 text-foreground">
                {messages.optionalEnd}
              </span>
            {/if}
            {#if relationship.onDelete}
              <span class="text-muted-foreground">
                {messages.onDeleteShort}<span class="text-foreground"
                  >{messages.referentialActions[relationship.onDelete]}</span
                >
              </span>
            {/if}
            {#if relationship.onUpdate}
              <span class="text-muted-foreground">
                {messages.onUpdateShort}<span class="text-foreground"
                  >{messages.referentialActions[relationship.onUpdate]}</span
                >
              </span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  {#if linkSuggestion}
    <button
      type="button"
      class="mt-0.5 mb-1 ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11.5px] text-blueprint hover:bg-blueprint-soft"
      onclick={() =>
        diagram.linkColumns({ tableId: table.id, columnId: column.id }, linkSuggestion)}
    >
      <LinkIcon aria-hidden="true" class="size-3" />{messages.suggestLink(linkSuggestion.label)}
    </button>
  {/if}
</li>
