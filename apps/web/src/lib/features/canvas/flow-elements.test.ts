// The canvas adapter (11-ui-architecture.md, What is rendered and Anchors): node types per level
// of detail, our own sizes and handles, reuse of unchanged nodes, and line ends on the table
// handle when a column is not drawn.
import type { RelationshipRender, TableRender } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import {
  buildFlowElements,
  mostTablesWithFarEnds,
  plainLinePath,
  tableAccessibleLabel,
  updateSelection,
  visibleSpanOf,
  type BuildOptions,
  type RelationshipEdge,
} from "./flow-elements.ts";
import { manualRelationshipRoute, manualRouteOf, relationshipRoute } from "./relationship-route.ts";

function table(id: string, x: number, extra: Partial<TableRender> = {}): TableRender {
  return {
    kind: "table",
    id,
    name: id,
    schema_name: null,
    color: null,
    x,
    y: 0,
    w: 240,
    h: 86,
    collapsed: false,
    locked: false,
    column_count: 2,
    relationship_count: 1,
    has_comment: false,
    comment: "",
    group_id: null,
    columns: [
      {
        id: `${id}-id`,
        name: "id",
        type: "bigint",
        primary_key: true,
        foreign_key: false,
        unique: false,
        indexed: false,
        nullable: false,
        has_comment: false,
        comment: "",
        enum_values: null,
        auto_increment: false,
        default: null,
        checks: [],
      },
      {
        id: `${id}-ref`,
        name: "ref",
        type: "bigint",
        primary_key: false,
        foreign_key: true,
        unique: false,
        indexed: false,
        nullable: true,
        has_comment: false,
        comment: "",
        enum_values: null,
        auto_increment: false,
        default: null,
        checks: [],
      },
    ],
    indexes: [],
    ...extra,
  };
}

const line: RelationshipRender = {
  kind: "relationship",
  id: "line",
  name: null,
  relationship_kind: "many_to_one",
  from: { table_id: "posts", column_id: "posts-ref" },
  to: { table_id: "users", column_id: "users-id" },
  from_optional: true,
  to_optional: false,
  color: null,
  bend: null,
  route: null,
  flow_reversed: false,
};

function options(extra: Partial<BuildOptions> = {}): BuildOptions {
  return {
    detail: "full",
    selectedIds: new Set(),
    localBoxes: new Map(),
    previousNodes: new Map(),
    previousEdges: new Map(),
    ...extra,
  };
}

describe("buildFlowElements", () => {
  test("every node gets its size, measured size and handles from our geometry", () => {
    const { nodes } = buildFlowElements([table("users", 0)], options());
    const [users] = nodes;
    // The page height: the header and rows inside a 1px border (nodeBorderHeight).
    expect(users).toMatchObject({ type: "table", width: 240, height: 34 + 2 * 26 + 2 });
    expect(users!.measured).toEqual({ width: 240, height: 88 });
    expect(users!.handles!.map((handle) => handle.id)).toEqual([
      "table-left",
      "table-right",
      "users-id-left",
      "users-id-right",
      "users-ref-left",
      "users-ref-right",
    ]);
  });

  test("the node type follows the level of detail; stubs and collapsed tables have table handles only", () => {
    const keys = buildFlowElements([table("users", 0)], options({ detail: "keys" })).nodes[0]!;
    expect(keys.type).toBe("table-keys");
    const nameOnly = buildFlowElements([table("users", 0)], options({ detail: "compact" }))
      .nodes[0]!;
    expect(nameOnly.type).toBe("table-collapsed");
    expect(nameOnly.handles).toHaveLength(2);
    const stub = buildFlowElements([table("users", 0, { stub: true, columns: [] })], options())
      .nodes[0]!;
    expect(stub).toMatchObject({ type: "table-compact", draggable: false, selectable: false });
    const collapsed = buildFlowElements([table("users", 0, { collapsed: true, h: 34 })], options())
      .nodes[0]!;
    expect(collapsed).toMatchObject({ type: "table-collapsed", height: 34 + 2 });
    expect(collapsed.handles).toHaveLength(2);
  });

  test("PF-01.2 the keys level keeps only the key columns, at the height of the header and those rows", () => {
    // The core's keys answer: the key columns only, `h` still the full table's height.
    const keysAnswer = table("posts", 0, { h: 34 + 3 * 26, column_count: 3 });
    const keysNode = buildFlowElements([keysAnswer], options({ detail: "keys" })).nodes[0]!;
    expect(keysNode).toMatchObject({ type: "table-keys", height: 34 + 2 * 26 + 2 });
    expect(
      (keysNode.data as { table: TableRender }).table.columns.map((column) => column.id),
    ).toEqual(["posts-id", "posts-ref"]);
    expect(keysNode.handles!.map((handle) => handle.id)).toEqual([
      "table-left",
      "table-right",
      "posts-id-left",
      "posts-id-right",
      "posts-ref-left",
      "posts-ref-right",
    ]);
    // The same height as the design preview's Keys only card of the full table (CV-22).
    const bodyColumn = { ...keysAnswer.columns[0]!, id: "posts-body", primary_key: false };
    const fullTable = { ...keysAnswer, columns: [...keysAnswer.columns, bodyColumn] };
    const keysOnlyNode = buildFlowElements([fullTable], options({ columnDisplay: "keys" }))
      .nodes[0]!;
    expect(keysOnlyNode.height).toBe(keysNode.height);
  });

  test("PF-01.2 below 25% every table is drawn as its header with its name, as the preview's Table names only", () => {
    // The core's name-only answer: no columns, `h` still the full table's height.
    const nameOnlyAnswer = (id: string, x: number) =>
      table(id, x, { columns: [], h: 34 + 2 * 26, column_count: 2 });
    const render = [nameOnlyAnswer("posts", 600), nameOnlyAnswer("users", 0), line];
    const nameOnlyLevel = buildFlowElements(render, options({ detail: "compact" }));
    const namesOnlyDisplay = buildFlowElements(
      [table("posts", 600), table("users", 0), line],
      options({ columnDisplay: "names" }),
    );
    for (const node of nameOnlyLevel.nodes) {
      const tableId = node.id;
      expect(node).toMatchObject({ type: "table-collapsed", width: 240, height: 34 + 2 });
      expect((node.data as { table: TableRender }).table.name).toBe(tableId);
      expect(node.handles!.map((handle) => handle.id)).toEqual(["table-left", "table-right"]);
      const sameTable = namesOnlyDisplay.nodes.find((candidate) => candidate.id === tableId)!;
      expect(node.height).toBe(sameTable.height);
      expect(node.handles).toEqual(sameTable.handles);
    }
    // Lines meet the header's middle, as under Table names only (CV-12.2).
    expect(nameOnlyLevel.edges[0]).toMatchObject({
      sourceHandle: "table-left",
      targetHandle: "table-right",
    });
    expect(nameOnlyLevel.edges[0]!.data).toMatchObject({
      fromRowMiddle: 34 / 2,
      toRowMiddle: 34 / 2,
      fromHeight: 34,
      toHeight: 34,
    });
  });

  test("CV-03.3 a line to a stub, drawn as a compact table, ends on its table handle at every level", () => {
    for (const detail of ["full", "keys", "compact"] as const) {
      const { edges } = buildFlowElements(
        [table("posts", 600), table("users", 0, { stub: true, columns: [] }), line],
        options({ detail }),
      );
      expect(edges).toHaveLength(1);
      expect(edges[0]!.targetHandle).toBe("table-right");
      expect(edges[0]!.sourceHandle).toBe(detail === "compact" ? "table-left" : "posts-ref-left");
    }
  });

  test("RL-10.3 a line carries its label at every level, and a new one when it changes", () => {
    const render = [table("posts", 600), table("users", 0), line];
    expect(buildFlowElements(render, options()).edges[0]!.data!.label).toBeNull();
    const kind = buildFlowElements(render, options({ lineLabels: "kind" }));
    expect(kind.edges[0]!.data!.label).toBe("N:1");
    const name = buildFlowElements(
      render,
      options({
        lineLabels: "name",
        dialect: "mysql",
        previousNodes: kind.reusableNodes,
        previousEdges: kind.reusableEdges,
      }),
    );
    expect(name.edges[0]!.data!.label).toBe("fk_posts_ref");
    expect(name.edges[0]).not.toBe(kind.edges[0]);
    const named = buildFlowElements([...render.slice(0, 2), { ...line, name: "posts_author" }], {
      ...options({ lineLabels: "name", dialect: "postgresql" }),
    });
    expect(named.edges[0]!.data!.label).toBe("posts_author");
    for (const detail of ["keys", "compact"] as const) {
      const built = buildFlowElements(render, options({ detail, lineLabels: "kind" }));
      expect(built.edges[0]!.data!.label).toBe("N:1");
    }
  });

  test("PF-01.2 below 25% a line keeps its ends and label, as the preview's Table names only, and takes no pointer", () => {
    const render = [table("posts", 600), table("users", 0), line];
    const nameOnly = buildFlowElements(render, options({ detail: "compact", lineLabels: "kind" }));
    expect(nameOnly.edges[0]!.data).toMatchObject({
      label: "N:1",
      isPickable: false,
      showsEnds: true,
    });
    const keys = buildFlowElements(render, options({ detail: "keys", lineLabels: "kind" }));
    expect(keys.edges[0]!.data).toMatchObject({ label: "N:1", isPickable: true, showsEnds: true });
  });

  test("PF-01.5 below 25% lines are drawn without their ends and labels from 500 lines built", () => {
    const linesBuilt = (count: number) => [
      table("users", 0),
      ...Array.from({ length: count }, (_, position) => table(`posts${position}`, 600)),
      ...Array.from({ length: count }, (_, position) => ({
        ...line,
        id: `line${position}`,
        from: { table_id: `posts${position}`, column_id: `posts${position}-ref` },
      })),
    ];
    const many = linesBuilt(500);
    // A table selected, so its line stays an edge (the others are plain lines, PF-01.4).
    const nameOnly = buildFlowElements(
      many,
      options({ detail: "compact", lineLabels: "kind", selectedIds: new Set(["posts0"]) }),
    );
    expect(nameOnly.edges).toHaveLength(1);
    expect(nameOnly.plainLines).toHaveLength(499);
    expect(nameOnly.edges.every((edge) => !edge.data!.showsEnds && edge.data!.label === null)).toBe(
      true,
    );
    const keys = buildFlowElements(many, options({ detail: "keys", lineLabels: "kind" }));
    expect(keys.edges.every((edge) => edge.data!.showsEnds && edge.data!.label === "N:1")).toBe(
      true,
    );
    const fewer = buildFlowElements(
      linesBuilt(499),
      options({ detail: "compact", lineLabels: "kind" }),
    );
    expect(fewer.edges.every((edge) => edge.data!.showsEnds && edge.data!.label === "N:1")).toBe(
      true,
    );
  });

  test("CV-12.2 a collapsed table's lines end on its header handles", () => {
    const { edges } = buildFlowElements(
      [table("posts", 600, { collapsed: true }), table("users", 0), line],
      options(),
    );
    expect(edges[0]).toMatchObject({ sourceHandle: "table-left", targetHandle: "users-id-right" });
  });

  test("CV-22.1 Keys only draws the key columns and Table names only the headers; a line to a hidden column meets the first row, or the header", () => {
    const users = table("users", 0);
    const bodyColumn = { ...users.columns[0]!, id: "posts-body", primary_key: false };
    const posts = table("posts", 600, {
      columns: [
        ...users.columns.map((column) => ({ ...column, id: column.id.replace("users", "posts") })),
        bodyColumn,
      ],
      h: 34 + 3 * 26,
    });
    const toBody: RelationshipRender = {
      ...line,
      id: "to-body",
      from: { table_id: "users", column_id: "users-ref" },
      to: { table_id: "posts", column_id: "posts-body" },
    };
    const keysOnly = buildFlowElements(
      [posts, users, line, toBody],
      options({ columnDisplay: "keys" }),
    );
    const keysPosts = keysOnly.nodes.find((node) => node.id === "posts")!;
    expect(keysPosts).toMatchObject({ type: "table", height: 34 + 2 * 26 + 2 });
    expect(
      (keysPosts.data as { table: TableRender }).table.columns.map((column) => column.id),
    ).toEqual(["posts-id", "posts-ref"]);
    const bodyLine = keysOnly.edges.find((edge) => edge.id === "to-body")!;
    expect(bodyLine.targetHandle).toBe("table-left");
    // As in the design preview: the first row's middle.
    expect(bodyLine.data!.toRowMiddle).toBe(34 + 26 / 2);
    // The same render data gives the same node on the next build (PF-01.5).
    const again = buildFlowElements(
      [posts, users, line, toBody],
      options({
        columnDisplay: "keys",
        previousNodes: keysOnly.reusableNodes,
        previousEdges: keysOnly.reusableEdges,
      }),
    );
    expect(again.nodes.find((node) => node.id === "posts")).toBe(keysPosts);

    const namesOnly = buildFlowElements([posts, users, line], options({ columnDisplay: "names" }));
    for (const node of namesOnly.nodes) {
      expect(node).toMatchObject({ type: "table-collapsed", height: 34 + 2 });
    }
    expect(namesOnly.edges[0]).toMatchObject({
      sourceHandle: "table-left",
      targetHandle: "table-right",
    });
  });

  test("nodes and edges built from unchanged render data are reused; a selection change rebuilds one", () => {
    const render = [table("posts", 600), table("users", 0), line];
    const first = buildFlowElements(render, options());
    const second = buildFlowElements(
      render,
      options({ previousNodes: first.reusableNodes, previousEdges: first.reusableEdges }),
    );
    expect(second.nodes[0]).toBe(first.nodes[0]);
    expect(second.edges[0]).toBe(first.edges[0]);
    const selected = buildFlowElements(
      render,
      options({
        selectedIds: new Set(["users"]),
        previousNodes: second.reusableNodes,
        previousEdges: second.reusableEdges,
      }),
    );
    expect(selected.nodes[0]).toBe(second.nodes[0]);
    expect(selected.nodes[1]).not.toBe(second.nodes[1]);
    expect(selected.nodes[1]!.selected).toBe(true);
  });

  test("a gesture's local box wins over the render data until the core answers", () => {
    const { nodes } = buildFlowElements(
      [table("users", 0)],
      options({ localBoxes: new Map([["users", { x: 48, y: 24, width: 300 }]]) }),
    );
    expect(nodes[0]).toMatchObject({ position: { x: 48, y: 24 }, width: 300 });
  });

  test("CO-12.3 shown comments move the row handles down under the comment lines, at the full level only", () => {
    const commented = table("users", 0, {
      h: 34 + 2 * 26 + 2 * 18,
      comment: "People",
    });
    commented.columns = [
      { ...commented.columns[0]!, comment: "Counts up", has_comment: true },
      commented.columns[1]!,
    ];
    const middleOf = (nodes: ReturnType<typeof buildFlowElements>["nodes"], handleId: string) => {
      const handle = nodes[0]!.handles!.find((candidate) => candidate.id === handleId)!;
      return handle.y + (handle.height ?? 0) / 2;
    };
    const plain = buildFlowElements([commented], options()).nodes;
    expect([middleOf(plain, "users-id-left"), middleOf(plain, "users-ref-left")]).toEqual([47, 73]);
    const shown = buildFlowElements([commented], options({ areCommentsShown: true })).nodes;
    // Header 34, table comment 18, then id (26) with its comment (18), then ref.
    expect([middleOf(shown, "users-id-left"), middleOf(shown, "users-ref-left")]).toEqual([
      65, 109,
    ]);
    expect(shown[0]!.height).toBe(122 + 2);
    const keys = buildFlowElements(
      [commented],
      options({ areCommentsShown: true, detail: "keys" }),
    ).nodes;
    expect(middleOf(keys, "users-id-left")).toBe(47);
  });

  test("CV-09.1 selecting a table highlights every line attached to it and leaves the others as they are", () => {
    const other: RelationshipRender = {
      ...line,
      id: "other",
      from: { table_id: "tags", column_id: "tags-ref" },
      to: { table_id: "users", column_id: "users-id" },
    };
    const render = [table("users", 0), table("posts", 400), table("tags", 800), line, other];
    const plain = buildFlowElements(render, options());
    expect(plain.edges.map((edge) => edge.data?.isHighlighted)).toEqual([false, false]);
    const postsSelected = buildFlowElements(render, options({ selectedIds: new Set(["posts"]) }));
    expect(postsSelected.edges.map((edge) => [edge.id, edge.data?.isHighlighted])).toEqual([
      ["line", true],
      ["other", false],
    ]);
    // Dimming none: an unhighlighted line keeps exactly how it was drawn.
    expect(postsSelected.edges[1]!.data).toEqual(plain.edges[1]!.data);
    const usersSelected = buildFlowElements(render, options({ selectedIds: new Set(["users"]) }));
    expect(usersSelected.edges.every((edge) => edge.data?.isHighlighted)).toBe(true);
  });

  test("RL-04.1 the selected line is marked selected and highlighted, and stays under the tables", () => {
    const { edges } = buildFlowElements(
      [table("users", 0), table("posts", 400), line],
      options({ selectedRelationshipId: "line" }),
    );
    expect(edges[0]!.data).toMatchObject({ isSelected: true, isHighlighted: true });
    expect(edges[0]!.zIndex).toBe(0);
  });

  test("RL-08.1 lines sharing a row all end on its one handle, at the row's middle", () => {
    const second: RelationshipRender = {
      ...line,
      id: "second",
      from: { table_id: "posts", column_id: "posts-id" },
    };
    const third: RelationshipRender = {
      ...line,
      id: "third",
      from: { table_id: "tags", column_id: "tags-ref" },
    };
    const render = [
      table("users", 0),
      table("posts", 400),
      table("tags", 800),
      line,
      second,
      third,
    ];
    const { edges } = buildFlowElements(render, options());
    // Three lines end on users.id: all on its handle, so all at the row's middle.
    expect(new Set(edges.map((edge) => edge.targetHandle))).toEqual(new Set(["users-id-right"]));
    expect(new Set(edges.map((edge) => edge.data!.toRowMiddle)).size).toBe(1);
  });

  test("RL-10.1 the diagram's line notation reaches every line", () => {
    const { edges } = buildFlowElements(
      [table("users", 0), table("posts", 400), line],
      options({ relationshipStyle: "crows_foot" }),
    );
    expect(edges[0]!.data?.style).toBe("crows_foot");
  });

  test("PF-01.5 a change of selection builds only the tables it changed and their lines, as a full build would", () => {
    const tables = Array.from({ length: 30 }, (_, position) =>
      table(`t${position}`, position * 400),
    );
    const lines: RelationshipRender[] = tables.slice(1).map((child, position) => ({
      ...line,
      id: `line-${position}`,
      from: { table_id: child.id, column_id: `${child.id}-ref` },
      to: { table_id: tables[position]!.id, column_id: `${tables[position]!.id}-id` },
    }));
    const render = [...tables, ...lines];
    const before = buildFlowElements(render, options({ selectedIds: new Set(["t1"]) }));
    const selectedIds = new Set(["t5", "t6"]);
    const nodesBefore = new Map(
      [...before.reusableNodes].map(([id, entry]) => [id, entry.element]),
    );
    const edgesBefore = new Map(
      [...before.reusableEdges].map(([id, entry]) => [id, entry.element]),
    );

    const update = updateSelection(before, { selectedIds });

    // t1 left the selection, t5 and t6 joined: their nodes and the lines touching them only.
    expect(update.nodes.map((node) => node.id).sort()).toEqual(["t1", "t5", "t6"]);
    expect(update.edges.map((edge) => edge.id).sort()).toEqual([
      "line-0",
      "line-1",
      "line-4",
      "line-5",
      "line-6",
    ]);
    for (const [id, node] of nodesBefore) {
      if (!["t1", "t5", "t6"].includes(id)) {
        expect(before.reusableNodes.get(id)!.element).toBe(node);
      }
    }
    expect(before.reusableEdges.get("line-20")!.element).toBe(edgesBefore.get("line-20"));
    // The same elements a full build with the new selection gives.
    const full = buildFlowElements(render, options({ selectedIds }));
    for (const node of update.nodes) {
      expect(node).toEqual(full.nodes.find((fullNode) => fullNode.id === node.id));
    }
    for (const edge of update.edges) {
      expect(edge).toEqual(full.edges.find((fullEdge) => fullEdge.id === edge.id));
    }
  });
});

describe("plain lines (PF-01.4)", () => {
  /** 500 lines from posts tables in a column at x 600 to users at x 0, below 25%. */
  function manyLines(count = 500, extra: Partial<RelationshipRender> = {}) {
    return [
      table("users", 0),
      ...Array.from({ length: count }, (_, position) =>
        table(`posts${position}`, 600, { y: position * 120 }),
      ),
      ...Array.from({ length: count }, (_, position) => ({
        ...line,
        ...extra,
        id: `line${position}`,
        from: { table_id: `posts${position}`, column_id: `posts${position}-ref` },
      })),
    ];
  }

  /** The path `relationship-edge.svelte` draws for an edge, from its nodes and data. */
  function edgePath(edge: RelationshipEdge, built: ReturnType<typeof buildFlowElements>): string {
    const nodeOf = (id: string) => built.nodes.find((node) => node.id === id)!;
    const data = edge.data!;
    const from = nodeOf(edge.source);
    const to = nodeOf(edge.target);
    const fromBox = {
      left: from.position.x,
      right: from.position.x + (from.width ?? data.fromWidth),
      top: from.position.y,
      bottom: from.position.y + data.fromHeight,
    };
    const toBox = {
      left: to.position.x,
      right: to.position.x + (to.width ?? data.toWidth),
      top: to.position.y,
      bottom: to.position.y + data.toHeight,
    };
    const fromEnd = { box: fromBox, rowY: fromBox.top + data.fromRowMiddle };
    const toEnd = { box: toBox, rowY: toBox.top + data.toRowMiddle };
    const isSelfReference = edge.source === edge.target;
    const relationship = data.relationship;
    return relationship.route
      ? manualRelationshipRoute(fromEnd, toEnd, isSelfReference, manualRouteOf(relationship.route))
          .path
      : relationshipRoute(
          fromEnd,
          toEnd,
          isSelfReference,
          relationship.bend ?? null,
          data.obstacles,
        ).path;
  }

  test("PF-01.5 below 25% from 500 lines a plain line goes to the plain lines layer with its edge's path and no edge", () => {
    for (const extra of [
      {},
      { bend: { dx: 120, dy: -300 } },
      {
        route: { from_side: "left", to_side: "right", vertical_xs: [420], horizontal_ys: [] },
      },
    ] as Partial<RelationshipRender>[]) {
      const render = manyLines(500, extra);
      const plain = buildFlowElements(render, options({ detail: "compact" }));
      expect(plain.edges).toHaveLength(0);
      expect(plain.plainLines.map((plainLine) => plainLine.id)).toEqual(
        Array.from({ length: 500 }, (_, position) => `line${position}`),
      );
      // The same line as an edge (its table selected) is drawn along the same path.
      const asEdges = buildFlowElements(
        render,
        options({ detail: "compact", selectedIds: new Set(["posts7", "posts300"]) }),
      );
      for (const id of ["line7", "line300"]) {
        const edge = asEdges.edges.find((builtEdge) => builtEdge.id === id)!;
        const plainLine = plain.plainLines.find((builtLine) => builtLine.id === id)!;
        expect(plainLinePath(plainLine)).toBe(edgePath(edge, asEdges));
      }
    }
  });

  test("PF-01.5 a plain line's bounds hold its whole route, bent or shaped by hand", () => {
    for (const extra of [
      { bend: { dx: -900, dy: 700 } },
      {
        route: { from_side: "right", to_side: "left", vertical_xs: [1500], horizontal_ys: [-800] },
      },
    ] as Partial<RelationshipRender>[]) {
      const built = buildFlowElements(manyLines(500, extra), options({ detail: "compact" }));
      for (const plainLine of built.plainLines.slice(0, 20)) {
        const { bounds } = plainLine;
        const numbers = plainLinePath(plainLine)
          .match(/-?[\d.]+/g)!
          .map(Number);
        for (let position = 0; position < numbers.length; position += 2) {
          expect(numbers[position]!).toBeGreaterThanOrEqual(bounds.left);
          expect(numbers[position]!).toBeLessThanOrEqual(bounds.right);
          expect(numbers[position + 1]!).toBeGreaterThanOrEqual(bounds.top);
          expect(numbers[position + 1]!).toBeLessThanOrEqual(bounds.bottom);
        }
      }
    }
  });

  test("PF-01.5 a selected line, the lines of a selected table and lines to a held table stay edges", () => {
    const built = buildFlowElements(
      manyLines(),
      options({
        detail: "compact",
        selectedIds: new Set(["posts3"]),
        selectedRelationshipId: "line5",
        localBoxes: new Map([["posts9", { x: 640, y: 1080 }]]),
      }),
    );
    expect(built.edges.map((edge) => edge.id).sort()).toEqual(["line3", "line5", "line9"]);
    expect(built.plainLines).toHaveLength(497);
  });

  test("PF-01.5 at 25% and above, or under 500 lines, every line is an edge as before", () => {
    const keys = buildFlowElements(manyLines(), options({ detail: "keys" }));
    expect(keys.edges).toHaveLength(500);
    expect(keys.plainLines).toHaveLength(0);
    const fewer = buildFlowElements(manyLines(499), options({ detail: "compact" }));
    expect(fewer.edges).toHaveLength(499);
    expect(fewer.plainLines).toHaveLength(0);
  });

  test("PF-01.5 unchanged plain lines are reused; a selection moves a line to the edges and back", () => {
    const render = manyLines();
    const first = buildFlowElements(render, options({ detail: "compact" }));
    const second = buildFlowElements(
      render,
      options({ detail: "compact", previousPlainLines: first.reusablePlainLines }),
    );
    expect(second.plainLines[42]).toBe(first.plainLines[42]);

    const selected = updateSelection(second, { selectedIds: new Set(["posts4"]) });
    expect(selected.edges.map((edge) => edge.id)).toEqual(["line4"]);
    expect([...selected.removedPlainLineIds]).toEqual(["line4"]);
    expect(selected.plainLines).toHaveLength(0);
    const fullSelected = buildFlowElements(
      render,
      options({ detail: "compact", selectedIds: new Set(["posts4"]) }),
    );
    expect(selected.edges[0]).toEqual(fullSelected.edges[0]);

    const cleared = updateSelection(
      { ...second, context: selected.context },
      { selectedIds: new Set() },
    );
    expect(cleared.edges).toHaveLength(0);
    expect([...cleared.removedEdgeIds]).toEqual(["line4"]);
    expect(cleared.plainLines.map((plainLine) => plainLine.id)).toEqual(["line4"]);
    expect(plainLinePath(cleared.plainLines[0]!)).toBe(
      plainLinePath(first.plainLines.find((plainLine) => plainLine.id === "line4")!),
    );
  });
});

describe("canvas Tab stops", () => {
  function indexEntry(id: string, kind: "table" | "group", groupId: string | null) {
    return {
      id,
      kind,
      name: id,
      schema_name: null,
      x: 0,
      y: 0,
      w: 240,
      h: 86,
      group_id: groupId,
      color: null,
      collapsed: false,
      locked: false,
      column_count: kind === "table" ? 2 : 0,
      keys_h: kind === "table" ? 60 : 0,
    };
  }

  test("TH-04.1 group and note nodes are not Tab stops of their own", () => {
    const note = {
      kind: "note" as const,
      id: "note",
      content: "Remember the index",
      color: "yellow",
      font_size: "m" as const,
      x: 400,
      y: 0,
      w: 200,
      h: 120,
    };
    const { nodes } = buildFlowElements(
      [table("users", 0, { group_id: "accounts" }), note],
      options({
        groups: [
          {
            group: indexEntry("accounts", "group", null),
            tables: [indexEntry("users", "table", "accounts")],
          },
        ],
      }),
    );
    const focusableByType = new Map(nodes.map((node) => [node.type, node.focusable]));
    expect(focusableByType.get("group-region")).toBe(false);
    expect(focusableByType.get("sticky-note")).toBe(false);
    // Tables stay Tab stops, named by their label.
    expect(focusableByType.get("table")).not.toBe(false);
  });

  test("VH-05.2 a group without tables is drawn only where it is given a place", () => {
    const group = indexEntry("accounts", "group", null);
    const regionNodesOf = (emptyRegion?: { x: number; y: number; w: number; h: number }) =>
      buildFlowElements([], options({ groups: [{ group, tables: [], emptyRegion }] })).nodes;
    expect(regionNodesOf()).toEqual([]);
    expect(regionNodesOf({ x: 10, y: 20, w: 300, h: 200 })).toMatchObject([
      { id: "accounts", type: "group-region", position: { x: 10, y: 20 } },
    ]);
  });
});

describe("canvas object names", () => {
  test("TH-04.3 table nodes are buttons named by name, column count and relationship count", () => {
    const tables = [
      table("users", 0, { column_count: 6, relationship_count: 2 }),
      table("posts", 400, { column_count: 1, relationship_count: 1 }),
    ];
    expect(tableAccessibleLabel(tables[0]!)).toBe("Table users, 6 columns, 2 relationships");
    expect(tableAccessibleLabel(tables[1]!)).toBe("Table posts, 1 column, 1 relationship");
    // Compare mode says what happened to it (VH-05.2).
    expect(tableAccessibleLabel(tables[1]!, "removed")).toBe(
      "Table posts, 1 column, 1 relationship, removed",
    );
    // Every level draws its own node type; each is a button, pressed while selected, named by
    // its content (the card's hidden label), so no aria-label holds less than the card shows;
    // the name-only level (`compact`) draws collapsed cards, named by the node's own label.
    for (const detail of ["full", "keys", "compact"] as const) {
      const { nodes } = buildFlowElements(
        tables,
        options({ detail, selectedIds: new Set(["users"]) }),
      );
      for (const node of nodes) {
        expect(node.ariaRole).toBe("button");
        expect(node.ariaLabel).toBe(
          detail === "compact"
            ? tableAccessibleLabel(tables.find(({ id }) => id === node.id)!)
            : undefined,
        );
        expect(node.domAttributes?.["aria-pressed"]).toBe(node.id === "users");
      }
    }
    const collapsed = buildFlowElements([table("users", 0, { collapsed: true, h: 34 })], options())
      .nodes[0]!;
    // The collapsed card shows the name and column count only, both in the node's own label,
    // which stands for the card's hidden one (PF-01.4).
    expect(collapsed).toMatchObject({
      type: "table-collapsed",
      ariaRole: "button",
      ariaLabel: "Table users, 2 columns, 1 relationship",
    });
    expect(collapsed.domAttributes?.["aria-pressed"]).toBe(false);
    const stub = buildFlowElements([table("users", 0, { stub: true, columns: [] })], options())
      .nodes[0]!;
    expect(stub).toMatchObject({ type: "table-compact", ariaRole: "button" });
  });
});

describe("visibleSpan", () => {
  test("CV-03.3 a bent or hand-shaped line gives Svelte Flow its reach beyond its tables; a line on the automatic route none", () => {
    const users = table("users", 0, { columns: [], stub: true });
    const posts = table("posts", 20000, { columns: [], stub: true });
    const spanOf = (relationship: RelationshipRender) =>
      buildFlowElements([users, posts, relationship], options()).edges[0]!.data!.visibleSpan;
    expect(spanOf(line)).toBeUndefined();
    expect(visibleSpanOf(line)).toBeUndefined();
    // The route's reach (64) and the bend's larger offset.
    expect(spanOf({ ...line, bend: { dx: 120, dy: -300 } })).toEqual({
      margin: 364,
      xs: [],
      ys: [],
    });
    expect(
      spanOf({
        ...line,
        route: {
          from_side: "left",
          to_side: "right",
          vertical_xs: [19900, 340],
          horizontal_ys: [3000],
        },
      }),
    ).toEqual({ margin: 64, xs: [19900, 340], ys: [3000] });
  });

  test("CV-03.3 a line between two stubs is marked so Svelte Flow does not mount the far cards; a line with a table in view is not", () => {
    const usersStub = table("users", 0, { columns: [], stub: true });
    const postsStub = table("posts", 20000, { columns: [], stub: true });
    const betweenStubs = buildFlowElements([usersStub, postsStub, line], options()).edges[0]!;
    expect(betweenStubs.data!.isWithoutTables).toBe(true);
    const oneInView = buildFlowElements([table("users", 0), postsStub, line], options()).edges[0]!;
    expect(oneInView.data!.isWithoutTables).toBe(false);
  });

  test("CM-03.6 in a large view no line brings its tables that are out of view onto the page", () => {
    const edgeAmong = (tableCount: number) => {
      const others = Array.from({ length: tableCount - 2 }, (_, position) =>
        table(`other_${position}`, position * 300),
      );
      return buildFlowElements(
        [table("users", 0), table("posts", 20000), ...others, line],
        options(),
      ).edges[0]!;
    };
    expect(edgeAmong(mostTablesWithFarEnds).data!.isWithoutTables).toBe(false);
    expect(edgeAmong(mostTablesWithFarEnds + 1).data!.isWithoutTables).toBe(true);
  });
});
