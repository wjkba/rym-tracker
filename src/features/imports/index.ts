// Public API for imports: turns an uploaded file into a collection to create.
//
// Two formats are accepted, told apart by content rather than extension
// (browsers and OSes sometimes rename downloads):
//   - chart CSV from dbeley's download-album-charts.user.js
//   - list JSON from this repo's userscripts/rym-list-export.user.js

import type { AlbumRow, CollectionKind } from "../collections";
import { parseRymCsv } from "./chart-csv";
import { ImportError, parseListJson } from "./list-json";

export { parseRymCsv, parseCount } from "./chart-csv";
export { parseListJson, LIST_FORMAT, ImportError } from "./list-json";

export interface ParsedImport {
  kind: CollectionKind;
  title: string | null;
  author: string | null;
  description: string | null;
  sourceUrl: string | null;
  rows: AlbumRow[];
}

/** Throws ImportError with a user-facing reason when the file can't be read. */
export function parseImport(content: string): ParsedImport {
  const text = content.replace(/^﻿/, "");
  if (text.trimStart().startsWith("{")) {
    return { kind: "list", ...parseListJson(text) };
  }
  let rows: AlbumRow[];
  try {
    rows = parseRymCsv(text);
  } catch (err) {
    throw new ImportError(`not a valid chart CSV (${(err as Error).message})`);
  }
  return { kind: "chart", title: null, author: null, description: null, sourceUrl: null, rows };
}
