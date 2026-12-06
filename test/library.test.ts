// An album is one thing across the library: marking it in one collection
// marks it everywhere it appears.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  addAlbums,
  closeDb,
  collectionProgress,
  createCollection,
  deleteCollection,
  getDb,
  listAlbums,
  listRecentlyListened,
  listStarred,
  toggleListened,
  toggleStarred,
  type AlbumRow,
} from "../src/features/collections";

const row = (rank: number, artist: string, title: string, extra: Partial<AlbumRow> = {}): AlbumRow => ({
  rank, artist, title, release_date: null, release_year: null, genres: "",
  avg_rating: null, rating_count: null, review_count: null, image_url: null, ...extra,
});

beforeEach(() => getDb({ path: ":memory:" }));
afterEach(() => closeDb());

describe("shared albums", () => {
  test("a mark set in a chart shows in a list holding the same album", () => {
    const chart = createCollection({ kind: "chart", title: "Top 1970s" });
    addAlbums(chart.id, [row(1, "Can", "Tago Mago", { genres: "Krautrock", avg_rating: 3.9 }), row(2, "Neu!", "Neu!")]);
    const list = createCollection({ kind: "list", title: "Gym" });
    addAlbums(list.id, [row(7, "CAN", "Tago  Mago", { comment: "Side two." })]);

    const tago = listAlbums(chart.id)[0]!;
    toggleListened(tago.id);
    toggleStarred(tago.id);

    const inList = listAlbums(list.id);
    expect(inList).toHaveLength(1);
    // The list keeps its own rank and note, and the chart's metadata stays.
    expect(inList[0]).toMatchObject({ rank: 7, comment: "Side two.", genres: "Krautrock", avg_rating: 3.9, listened: 1, starred: 1 });
    expect(collectionProgress(list.id)).toMatchObject({ total: 1, listened: 1 });
    expect(collectionProgress(chart.id)).toMatchObject({ total: 2, listened: 1 });
    expect(listStarred()).toHaveLength(1);
  });

  test("an undated mark counts as listened but stays out of recent listening", () => {
    const chart = createCollection({ kind: "chart", title: "Top 1970s" });
    addAlbums(chart.id, [row(1, "Can", "Tago Mago")]);
    const album = toggleListened(listAlbums(chart.id)[0]!.id, { undated: true });

    expect(album).toMatchObject({ listened: 1, listened_at: null });
    expect(collectionProgress(chart.id)).toMatchObject({ listened: 1 });
    expect(listRecentlyListened(10)).toHaveLength(0);
  });

  test("deleting a collection keeps marks, so a re-import brings them back", () => {
    const first = createCollection({ kind: "chart", title: "Top 1970s" });
    addAlbums(first.id, [row(1, "Can", "Tago Mago"), row(2, "Neu!", "Neu!")]);
    toggleListened(listAlbums(first.id)[0]!.id);
    deleteCollection(first.id);

    const again = createCollection({ kind: "chart", title: "Top 1970s" });
    addAlbums(again.id, [row(1, "Can", "Tago Mago"), row(2, "Neu!", "Neu!")]);
    expect(listAlbums(again.id).map((a) => a.listened)).toEqual([1, 0]);
  });
});
