/** Loads the design preview's tools pages; undefined in a build without the preview (vite.config.ts). */
export const loadPreviewTools = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-tools.svelte")
  : undefined;
