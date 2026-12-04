<script lang="ts">
  // A column's comment field under its row in the Tables list (CO-12), shared by the editor and
  // the design preview. It saves when it is left; Enter moves to the next column's comment field
  // when that one is open too (or leaves the field), Escape puts the saved text back.
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";

  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    columnId: string;
    columnName: string;
    comment: string;
    placeholder: string;
    /** The next column in the table, whose comment field Enter moves to when it is open. */
    nextColumnId?: string;
    isDisabled?: boolean;
    onSave: (comment: string) => void;
    /** After the field is left, saved or not. */
    onLeave: () => void;
  };

  let {
    columnId,
    columnName,
    comment,
    placeholder,
    nextColumnId,
    isDisabled = false,
    onSave,
    onLeave,
  }: Props = $props();

  let commentField = $state<HTMLInputElement | null>(null);
  let isCommentEditCancelled = false;

  /**
   * Focuses the field with its text selected, after a menu that may have opened it has handed
   * focus back to its button.
   */
  export function focusAndSelect() {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        commentField?.focus();
        commentField?.select();
      }),
    );
  }
</script>

<div class="mt-1 mb-1 flex items-center gap-1.5 pl-1">
  <MessageSquareIcon aria-hidden="true" class="size-3.5 shrink-0 text-muted-foreground" />
  <input
    bind:this={commentField}
    data-column-comment={columnId}
    class="h-7 min-w-0 flex-1 rounded-md border bg-background px-2 text-[12.5px] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
    value={comment}
    {placeholder}
    aria-label={messages.commentOf(columnName)}
    title={messages.commentHint}
    disabled={isDisabled}
    onkeydown={(event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        const nextCommentField = nextColumnId
          ? document.querySelector<HTMLInputElement>(
              `[data-column-comment="${CSS.escape(nextColumnId)}"]`,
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
        event.currentTarget.value = comment;
        event.currentTarget.blur();
      }
    }}
    onblur={(event) => {
      if (!isCommentEditCancelled) {
        onSave(event.currentTarget.value);
      }
      isCommentEditCancelled = false;
      onLeave();
    }}
  />
</div>
