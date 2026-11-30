// Parser for the list export written by userscripts/rym-list-export.user.js.
//
// The format is JSON rather than CSV because a list carries metadata (title,
// author, intro text) that a flat table can't hold without repeating it on
// every row. Shape (version 1):
//
//   {
//     "format": "rym-tracker/list", "version": 1,
//     "url": "https://rateyourmusic.com/list/<user>/<slug>/",
//     "title": "…", "author": "…", "description": "…",
//     "items": [{
//       "position": 1,            // the list's own number, else page order
//       "type": "album",          // album, ep, single, comp, …, or "artist"
//       "artist": "…", "title": "…" (empty for artist entries),
//       "release_date": "1997", "url": "…", "image_url": "…",
//       "comment": "…", "section": "…"
//     }]
//   }
//
// Fields are validated loosely: anything missing becomes null, so an older
// or hand-edited export still imports.

import type { AlbumRow } from "../collections";
import { extractYear } from "./chart-csv";

export const LIST_FORMAT = "rym-tracker/list";
/** Accepted on import; "rym-charts/list" is from before the app was renamed. */
const LIST_FORMATS: ReadonlySet<unknown> = new Set([LIST_FORMAT, "rym-charts/list"]);

export interface ParsedList {
  title: string | null;
  author: string | null;
  description: string | null;
  sourceUrl: string | null;
  rows: AlbumRow[];
}

export class ImportError extends Error {}

export function parseListJson(content: string): ParsedList {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch (err) {
    throw new ImportError(`not valid JSON (${(err as Error).message})`);
  }
  if (!isObject(data) || !LIST_FORMATS.has(data["format"])) {
    throw new ImportError("not a list export from the rym-tracker list userscript");
  }
  const items = data["items"];
  if (!Array.isArray(items)) {
    throw new ImportError("the export has no items");
  }

  const rows: AlbumRow[] = [];
  items.forEach((item, idx) => {
    if (!isObject(item)) return;
    const artist = str(item["artist"]) ?? "";
    const title = str(item["title"]) ?? "";
    if (!artist && !title) return;
    const releaseDate = str(item["release_date"]);
    const position = Number(item["position"]);
    rows.push({
      rank: Number.isInteger(position) && position > 0 ? position : idx + 1,
      artist,
      title,
      release_date: releaseDate,
      release_year: extractYear(releaseDate ?? ""),
      genres: str(item["genres"]) ?? "",
      avg_rating: null,
      rating_count: null,
      review_count: null,
      image_url: str(item["image_url"]),
      source_url: str(item["url"]),
      release_type: str(item["type"])?.toLowerCase() ?? null,
      comment: str(item["comment"]),
      section: str(item["section"]),
    });
  });

  return {
    title: str(data["title"]),
    author: str(data["author"]),
    description: str(data["description"]),
    sourceUrl: str(data["url"]),
    rows,
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}
