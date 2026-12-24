// What each part of the DBML grammar is, for its colors (CM-06.1). `code-theme.ts` gives the tags
// their classes.
import { styleTags, tags } from "@lezer/highlight";

export const dbmlHighlighting = styleTags({
  Keyword: tags.keyword,
  "BlockName/... ColumnName/... EnumValue/Identifier EnumValue/QuotedIdentifier": tags.name,
  "Alias/Identifier Alias/QuotedIdentifier GroupMember/... PartialInjection/...": tags.name,
  "Endpoint/... EndpointColumns/...": tags.name,
  "LaterBlock/Identifier LaterBlock/QuotedIdentifier LaterBody/...": tags.name,
  "ColumnType/...": tags.typeName,
  "SettingName/... Word/... Setting/Identifier": tags.propertyName,
  "Property/Identifier RecordsBody/Identifier": tags.propertyName,
  String: tags.string,
  "Setting/QuotedIdentifier Property/QuotedIdentifier": tags.string,
  "Note/QuotedIdentifier StickyNote/QuotedIdentifier NoteBody/QuotedIdentifier": tags.string,
  "RecordsBody/QuotedIdentifier": tags.string,
  Expression: tags.string,
  "Number HexColor": tags.number,
  "LineComment BlockComment FrontMatter": tags.comment,
});
