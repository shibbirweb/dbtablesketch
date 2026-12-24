// Viewing requests: the light index, the viewport subscription, one object's full detail, the
// named enums and the schemas, render data without culling, search and validation (09-core-interface.md, Viewing
// and Tools).
import type {
  Detail,
  EnumDetail,
  IndexEntry,
  ObjectDetail,
  Rect,
} from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { collectObjectIds, everyObjectId } from "../document-lookup";
import { isFiniteNumber, isRecord } from "../field-checks";
import { indexEntryFor } from "../geometry";
import { objectsInRect, RenderContext, renderObjects } from "../render-data";
import { defaultSchemaName, isDefaultSchemaName } from "../schema-names";
import { searchDocument, searchMatchRules } from "../search";
import type { RequestHandlers } from "./request-handler";

const details: readonly Detail[] = ["full", "keys", "compact"];

function requireDetail(value: unknown): Detail {
  if (!details.includes(value as Detail)) {
    throw new CoreFailure("invalid_request", `detail must be one of ${details.join(", ")}`);
  }
  return value as Detail;
}

function requireRect(value: unknown): Rect {
  if (
    !isRecord(value) ||
    ![value.x, value.y, value.w, value.h].every(isFiniteNumber) ||
    (value.w as number) < 0 ||
    (value.h as number) < 0
  ) {
    throw new CoreFailure(
      "invalid_request",
      "rect needs finite x, y and a width and height of 0 or more",
    );
  }
  return { x: value.x as number, y: value.y as number, w: value.w as number, h: value.h as number };
}

export const viewingRequests: RequestHandlers = {
  "index.get": (_payload, state) => {
    const { document } = state.requireDocument();
    const entries: IndexEntry[] = [];
    for (const id of everyObjectId(document)) {
      const entry = indexEntryFor(document, id, state.view);
      if (entry) {
        entries.push(entry);
      }
    }
    return { entries };
  },
  "viewport.set": (payload, state) => {
    const { document } = state.requireDocument();
    const rect = requireRect(payload.rect);
    const detail = requireDetail(payload.detail);
    if (!isFiniteNumber(payload.zoom) || payload.zoom <= 0) {
      throw new CoreFailure("invalid_request", "zoom must be a number above 0");
    }
    state.viewport = { rect, zoom: payload.zoom, detail };
    return {
      render: renderObjects(
        new RenderContext(document, state.view),
        objectsInRect(document, rect, state.view),
        detail,
        true,
      ),
    };
  },
  "view.set": (payload, state) => {
    if (!isRecord(payload) || typeof payload.show_comments !== "boolean") {
      throw new CoreFailure("invalid_request", "view.set needs show_comments, true or false");
    }
    state.view = { showComments: payload.show_comments };
    return {};
  },
  "object.get": (payload, state) => {
    const { document } = state.requireDocument();
    const kind = collectObjectIds(document).get(payload.id);
    const schema = document.schema;
    let object: ObjectDetail | null = null;
    if (kind === "table") {
      object = {
        kind,
        table: structuredClone(schema.tables.find((table) => table.id === payload.id)!),
      };
    } else if (kind === "relationship") {
      object = {
        kind,
        relationship: structuredClone(
          schema.relationships.find((relationship) => relationship.id === payload.id)!,
        ),
      };
    } else if (kind === "group") {
      object = {
        kind,
        group: structuredClone(schema.groups.find((group) => group.id === payload.id)!),
      };
    } else if (kind === "note") {
      object = {
        kind,
        note: structuredClone(schema.notes.find((note) => note.id === payload.id)!),
      };
    }
    if (!object) {
      throw new CoreFailure(
        "not_found",
        `No table, relationship, group or note has id ${String(payload.id)}`,
        {
          id: payload.id,
        },
      );
    }
    return { object };
  },
  "enums.get": (_payload, state) => {
    const { document } = state.requireDocument();
    const columnCounts = new Map<string, number>();
    for (const table of document.schema.tables) {
      for (const column of table.columns) {
        if ("enum_id" in column.type) {
          columnCounts.set(column.type.enum_id, (columnCounts.get(column.type.enum_id) ?? 0) + 1);
        }
      }
    }
    const enums: EnumDetail[] = document.schema.enums.map((namedEnum) => ({
      ...structuredClone(namedEnum),
      column_count: columnCounts.get(namedEnum.id) ?? 0,
    }));
    return { enums };
  },
  "schemas.get": (_payload, state) => {
    const { document } = state.requireDocument();
    const { dialect, schema } = document;
    const schemas = schema.schemas
      .filter(({ name }) => !isDefaultSchemaName(dialect, name))
      .map((namespace) => ({
        ...structuredClone(namespace),
        table_count: schema.tables.filter((table) => table.schema_id === namespace.id).length,
      }));
    return { default_name: defaultSchemaName(dialect) ?? null, schemas };
  },
  "render.get": (payload, state) => {
    const { document } = state.requireDocument();
    const detail = requireDetail(payload.detail);
    const ids =
      payload.scope === "all"
        ? new Set(
            [...document.schema.groups, ...document.schema.tables, ...document.schema.notes].map(
              (object) => object.id,
            ),
          )
        : isRecord(payload.scope) && Array.isArray(payload.scope.ids)
          ? new Set(payload.scope.ids)
          : null;
    if (!ids) {
      throw new CoreFailure("invalid_request", 'scope must be "all" or { ids }');
    }
    const known = collectObjectIds(document);
    for (const id of ids) {
      if (!known.has(id)) {
        throw new CoreFailure("not_found", `Object ${id} does not exist`, { id });
      }
    }
    return {
      render: renderObjects(new RenderContext(document, state.view), ids, detail, false),
    };
  },
  search: (payload, state) => {
    const { document } = state.requireDocument();
    if (
      typeof payload.query !== "string" ||
      !Number.isInteger(payload.limit) ||
      payload.limit < 0 ||
      (payload.match !== undefined && !searchMatchRules.includes(payload.match))
    ) {
      throw new CoreFailure(
        "invalid_request",
        "search needs a query, a limit of 0 or more and a match of fuzzy, contains or qualified",
      );
    }
    return {
      matches: searchDocument(document, payload.query, payload.limit, payload.match ?? "fuzzy"),
    };
  },
  validate: (_payload, state) => {
    state.requireDocument();
    return structuredClone(state.issues);
  },
};
