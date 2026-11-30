// Domain types for collections: the things albums are grouped in.
//
// A collection is either a RYM chart (imported from the chart userscript's
// CSV) or a RYM user list (imported from this repo's list userscript). Both
// share one table and one album table; `kind` decides labels, URLs and which
// columns the UI shows.

export const COLLECTION_KINDS = ["chart", "list"] as const;
export type CollectionKind = (typeof COLLECTION_KINDS)[number];

export interface Collection {
  id: number;
  kind: CollectionKind;
  source: string;
  source_url: string | null;
  title: string;
  /** RYM username of a list's author. Null for charts. */
  author: string | null;
  /** A list's intro text. Null for charts. */
  description: string | null;
  imported_at: string;
  item_count: number;
}

/** Album as stored in the DB (all columns). */
export interface Album {
  id: number;
  collection_id: number;
  /** Order within the collection: chart rank, or the list's number / position. */
  rank: number;
  artist: string;
  /** Empty for list entries that point at an artist rather than a release. */
  title: string;
  release_date: string | null;
  release_year: number | null;
  genres: string;
  avg_rating: number | null;
  rating_count: number | null;
  review_count: number | null;
  image_url: string | null;
  /** The entry's RYM page (release or artist), when the export has it. */
  source_url: string | null;
  /** RYM release type from list exports: album, ep, single, comp, artist, … */
  release_type: string | null;
  /** The list author's comment on this entry. */
  comment: string | null;
  /** The list heading this entry sits under. */
  section: string | null;
  listened: 0 | 1;
  listened_at: string | null;
  starred: 0 | 1;
  starred_at: string | null;
}

/** Album as produced by an importer (no DB-assigned fields). */
export interface AlbumRow {
  rank: number;
  artist: string;
  title: string;
  release_date: string | null;
  release_year: number | null;
  genres: string;
  avg_rating: number | null;
  rating_count: number | null;
  review_count: number | null;
  image_url: string | null;
  source_url?: string | null;
  release_type?: string | null;
  comment?: string | null;
  section?: string | null;
}

export interface Progress {
  total: number;
  listened: number;
  starred: number;
  percent: number;
}
