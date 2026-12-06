// Aggregations across all collections. Pulled out of collections/db.ts because
// these queries scan the whole table and don't belong to any single collection.

import { getDb, listRecentlyListened, type AlbumInCollection } from "../collections";

// Albums kept only for their marks, after their collections were deleted,
// are not part of the library.
const IN_LIBRARY = "EXISTS (SELECT 1 FROM collection_items ci WHERE ci.album_id = albums.id)";

export interface Stats {
  totalCharts: number;
  totalLists: number;
  totalAlbums: number;
  totalListened: number;
  totalStarred: number;
  /** Albums checked off in the last 30 days. */
  listenedLast30: number;
  topGenres: Array<{ genre: string; count: number }>;
  byDecade: Array<{ decade: number; total: number; listened: number; percent: number }>;
  recentAlbums: AlbumInCollection[];
}

export function getStats(): Stats {
  const db = getDb();

  const totals = db
    .query<
      { charts: number; lists: number; albums: number; listened: number | null; starred: number | null },
      []
    >(
      `SELECT
         (SELECT COUNT(*) FROM collections WHERE kind = 'chart') AS charts,
         (SELECT COUNT(*) FROM collections WHERE kind = 'list') AS lists,
         (SELECT COUNT(*) FROM albums WHERE ${IN_LIBRARY}) AS albums,
         (SELECT SUM(CASE WHEN listened = 1 THEN 1 ELSE 0 END) FROM albums WHERE ${IN_LIBRARY}) AS listened,
         (SELECT SUM(CASE WHEN starred = 1 THEN 1 ELSE 0 END) FROM albums WHERE ${IN_LIBRARY}) AS starred`,
    )
    .get();

  const totalCharts = Number(totals?.charts ?? 0);
  const totalLists = Number(totals?.lists ?? 0);
  const totalAlbums = Number(totals?.albums ?? 0);
  const totalListened = Number(totals?.listened ?? 0);
  const totalStarred = Number(totals?.starred ?? 0);

  // listened_at is an ISO string written by toggleListened, so a string
  // comparison against an ISO cutoff is a correct date comparison.
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const recent = db
    .query<{ n: number }, [string]>(
      `SELECT COUNT(*) AS n FROM albums WHERE listened = 1 AND listened_at >= ? AND ${IN_LIBRARY}`,
    )
    .get(cutoff);
  const listenedLast30 = Number(recent?.n ?? 0);

  // Genre split is post-query because genres is a comma-separated string.
  // Scoped to listened albums so the stats reflect what the user has actually
  // engaged with, not the full backlog.
  const genreRows = db
    .query<{ genres: string }, []>(`SELECT genres FROM albums WHERE listened = 1 AND ${IN_LIBRARY}`)
    .all();
  const genreCounts = new Map<string, number>();
  for (const r of genreRows) {
    for (const g of r.genres.split(",").map((s) => s.trim()).filter(Boolean)) {
      genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
    }
  }
  const topGenres = Array.from(genreCounts.entries())
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => (b.count - a.count) || a.genre.localeCompare(b.genre))
    .slice(0, 20);

  const decadeRows = db
    .query<
      { decade: number | null; total: number; listened: number | null },
      []
    >(
      `SELECT
         (release_year / 10) * 10 AS decade,
         COUNT(*) AS total,
         SUM(CASE WHEN listened = 1 THEN 1 ELSE 0 END) AS listened
       FROM albums
       WHERE release_year IS NOT NULL AND ${IN_LIBRARY}
       GROUP BY decade
       ORDER BY decade ASC`,
    )
    .all();
  const byDecade = decadeRows
    .filter((r): r is { decade: number; total: number; listened: number | null } => r.decade !== null)
    .map((r) => {
      const total = Number(r.total);
      const listened = Number(r.listened ?? 0);
      const percent = total > 0 ? Math.round((listened / total) * 100) : 0;
      return { decade: Number(r.decade), total, listened, percent };
    });

  const recentAlbums = listRecentlyListened(10);

  return { totalCharts, totalLists, totalAlbums, totalListened, totalStarred, listenedLast30, topGenres, byDecade, recentAlbums };
}
