// The collections migration must carry a pre-collections database over
// without losing listened or starred marks.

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
    expect(columns(db, "albums")).toEqual(
      expect.arrayContaining(["collection_id", "starred", "starred_at", "release_type", "comment", "section"]),
    );
    expect(columns(db, "albums")).not.toContain("chart_id");

    const c = db.query<{ kind: string; title: string; item_count: number }, []>("SELECT * FROM collections").get();
    expect(c).toMatchObject({ kind: "chart", title: "Top 1970s", item_count: 2 });

    const tago = db.query<{ listened: number; starred: number }, []>(
      "SELECT listened, starred FROM albums WHERE title = 'Tago Mago'",
    ).get();
    expect(tago).toEqual({ listened: 1, starred: 0 });
    expect(db.query<{ user_version: number }, []>("PRAGMA user_version").get()?.user_version).toBe(1);
  });

  test("keeps the unique constraint and the cascade on the renamed columns", () => {
    const db = legacyDb();
    migrate(db);

    const dup = db.prepare("INSERT OR IGNORE INTO albums (collection_id, rank, artist, title) VALUES (1, 3, 'Can', 'Tago Mago')").run();
    expect(dup.changes).toBe(0);

    db.exec("DELETE FROM collections WHERE id = 1");
    expect(db.query<{ n: number }, []>("SELECT COUNT(*) AS n FROM albums").get()?.n).toBe(0);
  });

  test("creates the schema on an empty database and is idempotent", () => {
    const db = new Database(":memory:");
    migrate(db);
    migrate(db);
    expect(columns(db, "collections")).toContain("kind");
    expect(columns(db, "albums")).toContain("collection_id");
  });
});
