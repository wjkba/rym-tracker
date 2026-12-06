// SQLite persistence for collections and their albums.
//
// bun:sqlite is synchronous and lives inside the Bun process, so we don't
// need a connection pool or async wrappers. The schema is versioned with
// PRAGMA user_version; see migrate() below.
//
// Albums are shared across collections and identified by match_key, a
// normalised "artist + title". Chart exports carry no RYM release URL, so
// that is the only identity both import formats have.

import { Database, type SQLQueryBindings } from "bun:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Album, AlbumRow, Collection, CollectionAlbum, CollectionKind, Progress } from "./schema";

let dbInstance: Database | null = null;

export interface DbOptions {
  path?: string;
  readonly?: boolean;
}

const DEFAULT_DB_PATH = "./data/rym-tracker.db";
/** The app was called rym-charts before; keep using an existing database under that name. */
const LEGACY_DB_PATH = "./data/rym-charts.db";

/** DB_PATH if set, else the default file, else a database left by the old app name. */
export function resolveDbPath(): string {
  const fromEnv = process.env["DB_PATH"];
  if (fromEnv) return fromEnv;
  if (!existsSync(DEFAULT_DB_PATH) && existsSync(LEGACY_DB_PATH)) return LEGACY_DB_PATH;
  return DEFAULT_DB_PATH;
}

export function getDb(opts: DbOptions = {}): Database {
  if (dbInstance) return dbInstance;

  const path = opts.path ?? resolveDbPath();

  if (!opts.readonly) {
    const dir = dirname(path);
    if (dir && dir !== ".") {
      mkdirSync(dir, { recursive: true });
    }
  }

  const db = new Database(path, { create: !opts.readonly, readonly: opts.readonly });
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  migrate(db);

  if (!opts.readonly) {
    dbInstance = db;
  }
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

const SCHEMA_VERSION = 2;

/**
 * Bring any database up to SCHEMA_VERSION.
 *
 * - 0: everything before collections existed: a `charts` table and
 *   `albums.chart_id`, possibly without the starred columns.
 * - 1: `collections`, with one album row per collection entry, each carrying
 *   its own listened and starred marks.
 * - 2: albums stand alone and collection_items places them in collections.
 *
 * Every step keeps listened and starred marks.
 */
export function migrate(db: Database): void {
  let version = db.query<{ user_version: number }, []>("PRAGMA user_version").get()?.user_version ?? 0;
  if (version >= SCHEMA_VERSION) return;

  const hasTable = (name: string) =>
    db.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== null;

  db.transaction(() => {
    if (version === 0) {
      if (hasTable("charts")) {
        migrateFromCharts(db);
        version = 1;
      } else if (hasTable("collections")) {
        version = 1;
      } else {
        createSchema(db);
        version = SCHEMA_VERSION;
      }
    }
    if (version === 1) splitAlbums(db);
    createIndexes(db);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  })();
}

const ALBUMS_TABLE = `
  CREATE TABLE albums (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_key TEXT NOT NULL UNIQUE,
    artist TEXT NOT NULL,
    title TEXT NOT NULL,
    release_date TEXT,
    release_year INTEGER,
    genres TEXT NOT NULL DEFAULT '',
    avg_rating REAL,
    rating_count INTEGER,
    review_count INTEGER,
    image_url TEXT,
    source_url TEXT,
    release_type TEXT,
    listened INTEGER NOT NULL DEFAULT 0,
    listened_at TEXT,
    starred INTEGER NOT NULL DEFAULT 0,
    starred_at TEXT
  );

  CREATE TABLE collection_items (
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
    rank INTEGER NOT NULL,
    comment TEXT,
    section TEXT,
    PRIMARY KEY (collection_id, album_id)
  );
`;

function createSchema(db: Database): void {
  db.exec(`
    CREATE TABLE collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL DEFAULT 'chart',
      source TEXT NOT NULL DEFAULT 'rym',
      source_url TEXT,
      title TEXT NOT NULL,
      author TEXT,
      description TEXT,
      imported_at TEXT NOT NULL DEFAULT (datetime('now')),
      item_count INTEGER NOT NULL DEFAULT 0
    );
    ${ALBUMS_TABLE}
  `);
}

function migrateFromCharts(db: Database): void {
  const albumColumns = new Set(
    db.query<{ name: string }, []>("PRAGMA table_info(albums)").all().map((c) => c.name),
  );
  const addAlbumColumn = (name: string, def: string) => {
    if (!albumColumns.has(name)) db.exec(`ALTER TABLE albums ADD COLUMN ${name} ${def}`);
  };

  // Installs from before the starred feature lack these two.
  addAlbumColumn("starred", "INTEGER NOT NULL DEFAULT 0");
  addAlbumColumn("starred_at", "TEXT");
  addAlbumColumn("release_type", "TEXT");
  addAlbumColumn("comment", "TEXT");
  addAlbumColumn("section", "TEXT");

  db.exec(`
    DROP INDEX IF EXISTS idx_albums_chart;
    ALTER TABLE charts RENAME TO collections;
    ALTER TABLE collections RENAME COLUMN album_count TO item_count;
    ALTER TABLE collections ADD COLUMN kind TEXT NOT NULL DEFAULT 'chart';
    ALTER TABLE collections ADD COLUMN author TEXT;
    ALTER TABLE collections ADD COLUMN description TEXT;
    ALTER TABLE albums RENAME COLUMN chart_id TO collection_id;
  `);
}

/**
 * Merge per-collection album rows that are the same album into one, keeping
 * a mark if any copy had it and the earliest time it was set.
 */
function splitAlbums(db: Database): void {
  db.exec("ALTER TABLE albums RENAME TO albums_v1");
  db.exec(ALBUMS_TABLE);

  const rows = db
    .query<CollectionAlbum, []>(
      `SELECT albums_v1.* FROM albums_v1
       JOIN collections ON collections.id = albums_v1.collection_id
       ORDER BY collections.imported_at DESC, collections.id DESC, albums_v1.id`,
    )
    .all();

  // Newest collection first, so its metadata wins, as it would on import.
  const merged = new Map<string, CollectionAlbum>();
  for (const r of rows) {
    const key = albumKey(r.artist, r.title);
    const m = merged.get(key);
    if (!m) {
      merged.set(key, { ...r });
      continue;
    }
    m.release_date ??= r.release_date;
    m.release_year ??= r.release_year;
    m.avg_rating ??= r.avg_rating;
    m.rating_count ??= r.rating_count;
    m.review_count ??= r.review_count;
    m.image_url ??= r.image_url;
    m.source_url ??= r.source_url;
    m.release_type ??= r.release_type;
    m.genres ||= r.genres;
    for (const flag of ["listened", "starred"] as const) {
      if (r[flag] !== 1) continue;
      const at = `${flag}_at` as const;
      m[at] = m[flag] === 1 ? earliest(m[at], r[at]) : r[at];
      m[flag] = 1;
    }
  }

  const insertAlbum = db.prepare(`
    INSERT INTO albums (
      match_key, artist, title, release_date, release_year, genres, avg_rating, rating_count,
      review_count, image_url, source_url, release_type, listened, listened_at, starred, starred_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const ids = new Map<string, number>();
  for (const [key, m] of merged) {
    const result = insertAlbum.run(
      key, m.artist, m.title, m.release_date, m.release_year, m.genres, m.avg_rating, m.rating_count,
      m.review_count, m.image_url, m.source_url, m.release_type, m.listened, m.listened_at, m.starred, m.starred_at,
    );
    ids.set(key, Number(result.lastInsertRowid));
  }

  const insertItem = db.prepare(
    "INSERT OR IGNORE INTO collection_items (collection_id, album_id, rank, comment, section) VALUES (?, ?, ?, ?, ?)",
  );
  for (const r of rows) {
    insertItem.run(r.collection_id, ids.get(albumKey(r.artist, r.title))!, r.rank, r.comment, r.section);
  }

  db.exec(`
    DROP TABLE albums_v1;
    UPDATE collections SET item_count = (SELECT COUNT(*) FROM collection_items WHERE collection_id = collections.id);
  `);
}

function earliest(a: string | null, b: string | null): string | null {
  if (a === null || b === null) return a ?? b;
  return a < b ? a : b;
}

function createIndexes(db: Database): void {
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_items_album ON collection_items(album_id);
    CREATE INDEX IF NOT EXISTS idx_albums_listened ON albums(listened);
    CREATE INDEX IF NOT EXISTS idx_albums_starred ON albums(starred);
    CREATE INDEX IF NOT EXISTS idx_albums_year ON albums(release_year);
  `);
}

/**
 * Identity of an album across collections: artist and title, ignoring case,
 * Unicode compatibility forms and runs of whitespace.
 */
export function albumKey(artist: string, title: string): string {
  const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  return `${norm(artist)}\u0000${norm(title)}`;
}

// --- collection queries ---

export interface CreateCollectionOpts {
  kind: CollectionKind;
  title: string;
  sourceUrl?: string | null;
  author?: string | null;
  description?: string | null;
}

export interface UpdateCollectionOpts {
  title: string;
  sourceUrl?: string | null;
}

export function createCollection(opts: CreateCollectionOpts): Collection {
  const db = getDb();
  const result = db
    .prepare("INSERT INTO collections (kind, source_url, title, author, description) VALUES (?, ?, ?, ?, ?)")
    .run(opts.kind, opts.sourceUrl ?? null, opts.title, opts.author ?? null, opts.description ?? null);
  const id = Number(result.lastInsertRowid);
  const collection = getCollection(id);
  if (!collection) throw new Error(`Failed to create collection row ${id}`);
  return collection;
}

export function getCollection(id: number): Collection | null {
  const db = getDb();
  return db.query<Collection, [number]>("SELECT * FROM collections WHERE id = ?").get(id) ?? null;
}

export function updateCollection(id: number, opts: UpdateCollectionOpts): Collection {
  const db = getDb();
  const title = opts.title.trim();
  if (!title) {
    throw new Error("Title is required");
  }
  const sourceUrl = typeof opts.sourceUrl === "string" && opts.sourceUrl.trim()
    ? opts.sourceUrl.trim()
    : null;

  db.prepare("UPDATE collections SET title = ?, source_url = ? WHERE id = ?").run(title, sourceUrl, id);

  const collection = getCollection(id);
  if (!collection) {
    throw new Error(`Collection ${id} not found after update`);
  }
  return collection;
}

export function listCollections(kind?: CollectionKind): Collection[] {
  const db = getDb();
  const order = "ORDER BY imported_at DESC, id DESC";
  return kind
    ? db.query<Collection, [string]>(`SELECT * FROM collections WHERE kind = ? ${order}`).all(kind)
    : db.query<Collection, []>(`SELECT * FROM collections ${order}`).all();
}

export function countCollections(): Record<CollectionKind, number> {
  const db = getDb();
  const counts: Record<CollectionKind, number> = { chart: 0, list: 0 };
  for (const r of db.query<{ kind: CollectionKind; n: number }, []>(
    "SELECT kind, COUNT(*) AS n FROM collections GROUP BY kind",
  ).all()) {
    counts[r.kind] = Number(r.n);
  }
  return counts;
}

/**
 * Delete a collection. Its albums stay if they carry a mark or sit in another
 * collection, so re-importing it later brings the marks back.
 */
export function deleteCollection(id: number): void {
  const db = getDb();
  db.transaction(() => {
    db.prepare("DELETE FROM collections WHERE id = ?").run(id);
    db.exec(`
      DELETE FROM albums
      WHERE listened = 0 AND starred = 0
        AND NOT EXISTS (SELECT 1 FROM collection_items WHERE album_id = albums.id)
    `);
  })();
}

// --- album queries ---

export interface AddAlbumsResult {
  inserted: number;
  skipped: number;
}

export function addAlbums(collectionId: number, albums: AlbumRow[]): AddAlbumsResult {
  const db = getDb();
  // An album already in the library keeps its marks; the import fills in or
  // refreshes metadata it carries, and leaves alone what it lacks.
  const upsertAlbum = db.prepare<{ id: number }, SQLQueryBindings[]>(`
    INSERT INTO albums (
      match_key, artist, title, release_date, release_year, genres,
      avg_rating, rating_count, review_count, image_url, source_url, release_type
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(match_key) DO UPDATE SET
      release_date = COALESCE(excluded.release_date, release_date),
      release_year = COALESCE(excluded.release_year, release_year),
      genres = CASE WHEN excluded.genres != '' THEN excluded.genres ELSE genres END,
      avg_rating = COALESCE(excluded.avg_rating, avg_rating),
      rating_count = COALESCE(excluded.rating_count, rating_count),
      review_count = COALESCE(excluded.review_count, review_count),
      image_url = COALESCE(excluded.image_url, image_url),
      source_url = COALESCE(excluded.source_url, source_url),
      release_type = COALESCE(excluded.release_type, release_type)
    RETURNING id
  `);
  const insertItem = db.prepare(
    "INSERT OR IGNORE INTO collection_items (collection_id, album_id, rank, comment, section) VALUES (?, ?, ?, ?, ?)",
  );

  let inserted = 0;
  let skipped = 0;

  db.transaction(() => {
    for (const a of albums) {
      const album = upsertAlbum.get(
        albumKey(a.artist, a.title),
        a.artist,
        a.title,
        a.release_date,
        a.release_year,
        a.genres,
        a.avg_rating,
        a.rating_count,
        a.review_count,
        a.image_url,
        a.source_url ?? null,
        a.release_type ?? null,
      )!;
      const result = insertItem.run(collectionId, album.id, a.rank, a.comment ?? null, a.section ?? null);
      if (result.changes > 0) inserted++;
      else skipped++;
    }
    db.prepare(
      "UPDATE collections SET item_count = (SELECT COUNT(*) FROM collection_items WHERE collection_id = ?) WHERE id = ?",
    ).run(collectionId, collectionId);
  })();

  return { inserted, skipped };
}

const COLLECTION_ALBUM_COLUMNS = "albums.*, ci.collection_id, ci.rank, ci.comment, ci.section";

export function listAlbums(collectionId: number): CollectionAlbum[] {
  const db = getDb();
  return db
    .query<CollectionAlbum, [number]>(
      `SELECT ${COLLECTION_ALBUM_COLUMNS}
       FROM collection_items ci JOIN albums ON albums.id = ci.album_id
       WHERE ci.collection_id = ?
       ORDER BY ci.rank ASC, albums.id ASC`,
    )
    .all(collectionId);
}

/** `undated` marks an album as listened without recording when. */
export function toggleListened(albumId: number, opts: { undated?: boolean } = {}): Album | null {
  return toggleFlag(albumId, "listened", opts.undated ?? false);
}

export function toggleStarred(albumId: number): Album | null {
  return toggleFlag(albumId, "starred", false);
}

function toggleFlag(albumId: number, flag: "listened" | "starred", undated: boolean): Album | null {
  const db = getDb();
  const existing = db.query<Album, [number]>("SELECT * FROM albums WHERE id = ?").get(albumId);
  if (!existing) return null;

  const value: 0 | 1 = existing[flag] === 1 ? 0 : 1;
  const at = value === 1 && !undated ? new Date().toISOString() : null;
  // `flag` is one of two literals, never user input.
  db.prepare(`UPDATE albums SET ${flag} = ?, ${flag}_at = ? WHERE id = ?`).run(value, at, albumId);

  return { ...existing, [flag]: value, [`${flag}_at`]: at };
}

/** An album plus a collection it appears in, for cross-collection pages. */
export type AlbumInCollection = CollectionAlbum & {
  collection_title: string;
  collection_kind: CollectionKind;
};

// Pages that list albums across the library show each album once, linked to
// the first collection it was imported with.
const SELECT_ALBUM_IN_COLLECTION = `
  SELECT ${COLLECTION_ALBUM_COLUMNS}, c.title AS collection_title, c.kind AS collection_kind
  FROM albums
  JOIN collection_items ci ON ci.album_id = albums.id
  JOIN collections c ON c.id = ci.collection_id`;

const IN_FIRST_COLLECTION = `${SELECT_ALBUM_IN_COLLECTION}
  WHERE ci.collection_id = (
    SELECT ci2.collection_id FROM collection_items ci2
    JOIN collections c2 ON c2.id = ci2.collection_id
    WHERE ci2.album_id = albums.id
    ORDER BY c2.imported_at ASC, c2.id ASC LIMIT 1
  )`;

/**
 * The album as it appears in the given collection, or in its first one when
 * the collection is not given or doesn't hold it.
 */
export function getAlbumInCollection(albumId: number, collectionId: number | null): AlbumInCollection | null {
  const db = getDb();
  if (collectionId !== null) {
    const inGiven = db
      .query<AlbumInCollection, [number, number]>(`${SELECT_ALBUM_IN_COLLECTION} WHERE albums.id = ? AND ci.collection_id = ?`)
      .get(albumId, collectionId);
    if (inGiven) return inGiven;
  }
  return db.query<AlbumInCollection, [number]>(`${IN_FIRST_COLLECTION} AND albums.id = ?`).get(albumId) ?? null;
}

export function listStarred(): AlbumInCollection[] {
  const db = getDb();
  return db
    .query<AlbumInCollection, []>(
      `${IN_FIRST_COLLECTION} AND albums.starred = 1 ORDER BY albums.starred_at DESC, albums.id DESC`,
    )
    .all();
}

export function listRecentlyListened(limit: number): AlbumInCollection[] {
  const db = getDb();
  return db
    .query<AlbumInCollection, [number]>(
      `${IN_FIRST_COLLECTION} AND albums.listened_at IS NOT NULL ORDER BY albums.listened_at DESC LIMIT ?`,
    )
    .all(limit);
}

export function collectionProgress(collectionId: number): Progress {
  const db = getDb();
  const row = db
    .query<
      { total: number | bigint; listened: number | bigint | null; starred: number | bigint | null },
      [number]
    >(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN albums.listened = 1 THEN 1 ELSE 0 END) AS listened,
         SUM(CASE WHEN albums.starred = 1 THEN 1 ELSE 0 END) AS starred
       FROM collection_items ci JOIN albums ON albums.id = ci.album_id
       WHERE ci.collection_id = ?`,
    )
    .get(collectionId);
  const total = Number(row?.total ?? 0);
  const listened = Number(row?.listened ?? 0);
  const starred = Number(row?.starred ?? 0);
  const percent = total > 0 ? Math.round((listened / total) * 100) : 0;
  return { total, listened, starred, percent };
}

export interface CollectionPreview {
  /** Up to four cover URLs from the top of the collection, for the card mosaic. */
  covers: string[];
}

export function collectionPreview(collectionId: number): CollectionPreview {
  const db = getDb();
  const covers = db
    .query<{ image_url: string }, [number]>(
      `SELECT albums.image_url FROM collection_items ci JOIN albums ON albums.id = ci.album_id
       WHERE ci.collection_id = ? AND albums.image_url IS NOT NULL AND albums.image_url != ''
       ORDER BY ci.rank ASC LIMIT 4`,
    )
    .all(collectionId)
    .map((r) => r.image_url);
  return { covers };
}
