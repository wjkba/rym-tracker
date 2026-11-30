// SQLite persistence for collections and their albums.
//
// bun:sqlite is synchronous and lives inside the Bun process, so we don't
// need a connection pool or async wrappers. The schema is versioned with
// PRAGMA user_version; see migrate() below.
//
// Re-import is idempotent via UNIQUE(collection_id, artist, title) + INSERT OR IGNORE.

import { Database } from "bun:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Album, AlbumRow, Collection, CollectionKind, Progress } from "./schema";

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

const SCHEMA_VERSION = 1;

/**
 * Bring any database up to SCHEMA_VERSION.
 *
 * Version 0 is everything before collections existed: a `charts` table and
 * `albums.chart_id`, possibly without the starred columns. Version 1 renames
 * those to `collections` / `collection_id` and adds the list fields. SQLite
 * rewrites the foreign key and UNIQUE constraint on rename, so existing
 * listened and starred marks carry over untouched.
 */
export function migrate(db: Database): void {
  const version = db.query<{ user_version: number }, []>("PRAGMA user_version").get()?.user_version ?? 0;
  if (version >= SCHEMA_VERSION) return;

  const hasTable = (name: string) =>
    db.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== null;

  db.transaction(() => {
    if (hasTable("charts")) {
      migrateFromCharts(db);
    } else if (!hasTable("collections")) {
      createSchema(db);
    }
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  })();
}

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

    CREATE TABLE albums (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      rank INTEGER NOT NULL,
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
      comment TEXT,
      section TEXT,
      listened INTEGER NOT NULL DEFAULT 0,
      listened_at TEXT,
      starred INTEGER NOT NULL DEFAULT 0,
      starred_at TEXT,
      UNIQUE(collection_id, artist, title)
    );
  `);
  createIndexes(db);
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
  createIndexes(db);
}

function createIndexes(db: Database): void {
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_albums_collection ON albums(collection_id);
    CREATE INDEX IF NOT EXISTS idx_albums_listened ON albums(listened);
    CREATE INDEX IF NOT EXISTS idx_albums_starred ON albums(starred);
    CREATE INDEX IF NOT EXISTS idx_albums_year ON albums(release_year);
  `);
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

export function deleteCollection(id: number): void {
  const db = getDb();
  db.prepare("DELETE FROM collections WHERE id = ?").run(id);
}

// --- album queries ---

export interface AddAlbumsResult {
  inserted: number;
  skipped: number;
}

export function addAlbums(collectionId: number, albums: AlbumRow[]): AddAlbumsResult {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO albums (
      collection_id, rank, artist, title, release_date, release_year, genres,
      avg_rating, rating_count, review_count, image_url,
      source_url, release_type, comment, section
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let inserted = 0;
  let skipped = 0;

  db.transaction(() => {
    for (const a of albums) {
      const result = stmt.run(
        collectionId,
        a.rank,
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
        a.comment ?? null,
        a.section ?? null,
      );
      if (result.changes > 0) inserted++;
      else skipped++;
    }
    db.prepare(
      "UPDATE collections SET item_count = (SELECT COUNT(*) FROM albums WHERE collection_id = ?) WHERE id = ?",
    ).run(collectionId, collectionId);
  })();

  return { inserted, skipped };
}

export function listAlbums(collectionId: number): Album[] {
  const db = getDb();
  return db
    .query<Album, [number]>("SELECT * FROM albums WHERE collection_id = ? ORDER BY rank ASC, id ASC")
    .all(collectionId);
}

export function toggleListened(albumId: number): Album | null {
  return toggleFlag(albumId, "listened");
}

export function toggleStarred(albumId: number): Album | null {
  return toggleFlag(albumId, "starred");
}

function toggleFlag(albumId: number, flag: "listened" | "starred"): Album | null {
  const db = getDb();
  const existing = db.query<Album, [number]>("SELECT * FROM albums WHERE id = ?").get(albumId);
  if (!existing) return null;

  const value: 0 | 1 = existing[flag] === 1 ? 0 : 1;
  const at = value === 1 ? new Date().toISOString() : null;
  // `flag` is one of two literals, never user input.
  db.prepare(`UPDATE albums SET ${flag} = ?, ${flag}_at = ? WHERE id = ?`).run(value, at, albumId);

  return { ...existing, [flag]: value, [`${flag}_at`]: at };
}

/** An album plus the collection it belongs to, for cross-collection pages. */
export type AlbumInCollection = Album & {
  collection_title: string;
  collection_kind: CollectionKind;
};

export function listStarred(): AlbumInCollection[] {
  const db = getDb();
  return db
    .query<AlbumInCollection, []>(
      `SELECT albums.*, collections.title AS collection_title, collections.kind AS collection_kind
       FROM albums
       JOIN collections ON collections.id = albums.collection_id
       WHERE albums.starred = 1
       ORDER BY albums.starred_at DESC, albums.id DESC`,
    )
    .all();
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
         SUM(CASE WHEN listened = 1 THEN 1 ELSE 0 END) AS listened,
         SUM(CASE WHEN starred = 1 THEN 1 ELSE 0 END) AS starred
       FROM albums WHERE collection_id = ?`,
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
      `SELECT image_url FROM albums
       WHERE collection_id = ? AND image_url IS NOT NULL AND image_url != ''
       ORDER BY rank ASC LIMIT 4`,
    )
    .all(collectionId)
    .map((r) => r.image_url);
  return { covers };
}
