/** Loads the design preview's shared view; undefined in a build without the preview (vite.config.ts). */
export const loadPreviewSharedView = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-shared-view.svelte")
  : undefined;
