// Migrations must carry older databases over without losing listened or
// starred marks.

import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { migrate } from "../src/features/collections";

/** Schema as shipped before collections, from an install that predates stars. */
function legacyDb(): Database {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(`
    CREATE TABLE charts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL DEFAULT 'rym',
      source_url TEXT,
      title TEXT NOT NULL,
      imported_at TEXT NOT NULL DEFAULT (datetime('now')),
      album_count INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE albums (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chart_id INTEGER NOT NULL REFERENCES charts(id) ON DELETE CASCADE,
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
      listened INTEGER NOT NULL DEFAULT 0,
      listened_at TEXT,
      UNIQUE(chart_id, artist, title)
    );
    CREATE INDEX idx_albums_chart ON albums(chart_id);
    INSERT INTO charts (title, album_count) VALUES ('Top 1970s', 2);
    INSERT INTO albums (chart_id, rank, artist, title, listened, listened_at)
      VALUES (1, 1, 'Can', 'Tago Mago', 1, '2026-01-01T00:00:00.000Z'),
             (1, 2, 'Neu!', 'Neu!', 0, NULL);
  `);
  return db;
}

const columns = (db: Database, table: string) =>
  db.query<{ name: string }, []>(`PRAGMA table_info(${table})`).all().map((c) => c.name);

describe("migrate", () => {
  test("renames charts to collections and keeps listened marks", () => {
    const db = legacyDb();
    migrate(db);

    expect(columns(db, "collections")).toEqual(
      expect.arrayContaining(["kind", "author", "description", "item_count"]),
    );
    expect(columns(db, "albums")).toEqual(expect.arrayContaining(["starred", "starred_at", "release_type"]));
    expect(columns(db, "collection_items")).toEqual(
      expect.arrayContaining(["collection_id", "album_id", "rank", "comment", "section"]),
    );

    const c = db.query<{ kind: string; title: string; item_count: number }, []>("SELECT * FROM collections").get();
    expect(c).toMatchObject({ kind: "chart", title: "Top 1970s", item_count: 2 });

    const tago = db.query<{ listened: number; starred: number }, []>(
      "SELECT listened, starred FROM albums WHERE title = 'Tago Mago'",
    ).get();
    expect(tago).toEqual({ listened: 1, starred: 0 });
    expect(db.query<{ user_version: number }, []>("PRAGMA user_version").get()?.user_version).toBe(2);
  });

  test("merges an album found in several collections into one, keeping any mark", () => {
    const db = legacyDb();
    db.exec(`
      INSERT INTO charts (title, imported_at) VALUES ('Krautrock', '2026-02-01 00:00:00');
      INSERT INTO albums (chart_id, rank, artist, title, genres, listened, listened_at)
        VALUES (2, 5, 'CAN', 'Tago  Mago', 'Krautrock', 1, '2026-03-01T00:00:00.000Z'),
               (2, 1, 'Neu!', 'Neu!', '', 0, NULL);
    `);
    migrate(db);

    const albums = db.query<{ title: string; genres: string; listened: number; listened_at: string | null }, []>(
      "SELECT title, genres, listened, listened_at FROM albums ORDER BY id",
    ).all();
    expect(albums).toHaveLength(2);
    expect(albums.find((a) => a.title.startsWith("Tago"))).toMatchObject({
      genres: "Krautrock",
      listened: 1,
      listened_at: "2026-01-01T00:00:00.000Z",
    });

    const counts = db.query<{ title: string; item_count: number }, []>("SELECT title, item_count FROM collections ORDER BY id").all();
    expect(counts).toEqual([{ title: "Top 1970s", item_count: 2 }, { title: "Krautrock", item_count: 2 }]);
    const ranks = db.query<{ rank: number }, []>("SELECT rank FROM collection_items WHERE collection_id = 2 ORDER BY rank").all();
    expect(ranks.map((r) => r.rank)).toEqual([1, 5]);
  });

  test("creates the schema on an empty database and is idempotent", () => {
    const db = new Database(":memory:");
    migrate(db);
    migrate(db);
    expect(columns(db, "collections")).toContain("kind");
    expect(columns(db, "albums")).toContain("match_key");
    expect(columns(db, "collection_items")).toContain("album_id");
  });
});
