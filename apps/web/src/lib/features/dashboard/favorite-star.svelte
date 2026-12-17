<script lang="ts">
  // A card's star (DM-10.2): flips at once, then tells the server; when the server refuses, the
  // state puts the star back and a toast says why. It sits beside the card's link, never in it, so
  // a click never opens the diagram. Always shown when starred, else on hover, on focus and on
  // screens without hover.
  import StarIcon from "@lucide/svelte/icons/star";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { describeStorageProblem } from "#lib/features/diagrams/save-places.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { DashboardDiagram } from "#lib/storage/server-storage.ts";

  import { useDashboardState } from "./dashboard-state.svelte.ts";

  type Props = {
    diagram: DashboardDiagram;
  };

  let { diagram }: Props = $props();

  const dashboard = useDashboardState();

  // Hidden until the card is hovered or focused, unless starred or on a screen without hover.
  const starClass = $derived(
    diagram.isFavorite
      ? "bg-card/80 text-key backdrop-blur-sm hover:bg-card hover:text-key"
      : "bg-card/80 text-muted-foreground opacity-0 backdrop-blur-sm group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-card focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
  );

  async function toggleFavorite() {
    const problem = await dashboard.setFavorite(diagram.id, !diagram.isFavorite);
    if (problem) {
      toast.error(messages.dashboard.favoriteFailed, {
        description: describeStorageProblem(problem.problem, true),
      });
    }
  }
</script>

<Button
  variant="ghost"
  size="icon-sm"
  class={starClass}
  aria-label={diagram.isFavorite
    ? messages.dashboard.removeFromFavorites
    : messages.dashboard.addToFavorites}
  aria-pressed={diagram.isFavorite}
  data-favorite-star
  onclick={() => void toggleFavorite()}
>
  <StarIcon aria-hidden="true" class={diagram.isFavorite ? "size-4 fill-current" : "size-4"} />
</Button>
