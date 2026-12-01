// Lines the design preview's samples shape by hand (RL-12). The file format has no route yet, so
// the real canvas draws them on the automatic route, and the pixel comparison hides them in
// both canvases until the lines slice. `preview-fixtures.test.ts` checks this list against the
// samples.
export const handShapedLineIds: Record<"online-shop" | "blog", string[]> = {
  "online-shop": ["shipments.order_id->orders.id"],
  blog: ["comments.author_id->users.id"],
};
