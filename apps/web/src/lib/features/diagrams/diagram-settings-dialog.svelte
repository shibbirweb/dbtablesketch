<script lang="ts">
  // File > Diagram settings in the real editor (DM-05): the design preview's dialog view on the
  // open diagram. Each time it opens it reads the name, description and settings from the
  // document; Apply writes the changed fields through the core as one undo step (DM-05.2), and in
  // server mode autosave is shown too (DM-05.6). View access (SH-02.5) is sent on its own, before the
  // document's changes, so when the server refuses it nothing has changed yet.
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import type { DiagramSettingsValues } from "#lib/features/canvas-ui/diagram-settings.ts";
  import DiagramSettingsDialogView from "#lib/features/canvas-ui/diagram-settings-dialog-view.svelte";
  import type { DiagramAccess } from "#lib/features/sharing/diagram-access.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useTypeCatalog } from "#lib/state/type-catalog.svelte.ts";

  import type { DiagramStorageController } from "./diagram-storage-controller.svelte.ts";
  import { settingsColumnTypesOf } from "./diagram-settings-values.ts";

  type Props = {
    controller: DiagramStorageController;
    isOpen: boolean;
    onClose: () => void;
    /** Server mode: autosave is a setting of the diagram, shown here (DM-05.6). */
    isOnServer?: boolean;
    /** Who can look at the diagram, null where it cannot be shared. */
    access?: DiagramAccess | null;
    /** Why the place of relationships in the code cannot change now (CM-13.4), else null. */
    codeRelationshipsProblem?: string | null;
  };

  let {
    controller,
    isOpen,
    onClose,
    isOnServer = false,
    access = null,
    codeRelationshipsProblem = null,
  }: Props = $props();
  const labels = messages.diagramSettings;
  const typeCatalog = useTypeCatalog();

  /** The values as the document holds them, read when the dialog opens; null until then. */
  let values = $state<DiagramSettingsValues | null>(null);
  /** Whether `values` were read for this opening; the dialog shows only then. */
  let hasReadValues = $state(false);
  let isApplying = $state(false);
  let problem = $state<string | null>(null);
  /** Counts the openings, so a slow read from an earlier opening is dropped. */
  let openingCount = 0;

  const columnTypes = $derived(settingsColumnTypesOf(typeCatalog?.catalog ?? null));

  $effect(() => {
    // Closed: the last values stay, so the dialog closes as it was.
    hasReadValues = false;
    if (!isOpen) {
      return;
    }
    problem = null;
    const opening = ++openingCount;
    controller
      .readSettingsValues()
      .then((readValues) => {
        if (opening === openingCount) {
          values = { ...readValues, visibility: access?.visibility ?? undefined };
          hasReadValues = true;
        }
      })
      .catch((error: unknown) => {
        if (opening === openingCount) {
          toast.error(labels.settingsNotRead, { description: (error as Error).message });
          onClose();
        }
      });
  });

  async function apply(chosenValues: DiagramSettingsValues) {
    if (!values) {
      return;
    }
    isApplying = true;
    problem = null;
    try {
      if (access !== null && chosenValues.visibility !== undefined) {
        const accessProblem = await access.choose(chosenValues.visibility);
        if (accessProblem !== null) {
          problem = accessProblem.message;
          return;
        }
      }
      await controller.applySettings(values, chosenValues);
      onClose();
    } catch (error) {
      problem = (error as Error).message;
    } finally {
      isApplying = false;
    }
  }
</script>

{#if values}
  <DiagramSettingsDialogView
    isOpen={isOpen && hasReadValues}
    onOpenChange={(isOpenNow) => {
      if (!isOpenNow) {
        onClose();
      }
    }}
    {values}
    {columnTypes}
    {isOnServer}
    {codeRelationshipsProblem}
    onApply={apply}
    {isApplying}
    {problem}
  />
{/if}
