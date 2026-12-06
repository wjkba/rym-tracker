import { describe, expect, test } from "bun:test";
import { sortHiddenGems, type CollectionAlbum as Album } from "../src/features/collections";

let nextId = 1;
function album(rank: number, rating: number | null, votes: number | null): Album {
  return {
    id: nextId++, collection_id: 1, rank, artist: `A${rank}`, title: `T${rank}`,
    release_date: null, release_year: null, genres: "", avg_rating: rating,
    rating_count: votes, review_count: null, image_url: null, source_url: null, release_type: null, comment: null, section: null,
    listened: 0, listened_at: null, starred: 0, starred_at: null,
  };
}
const ranks = (albums: Album[]) => albums.map((a) => a.rank);

describe("sortHiddenGems", () => {
  test("puts the less-voted half first, best rated on top", () => {
    const albums = [
      album(1, 3.9, 2000), // popular and great: not hidden
      album(2, 3.8, 1500),
      album(3, 3.7, 90),   // hidden gem
      album(4, 3.4, 80),   // obscure but only average
    ];
    expect(ranks(sortHiddenGems(albums))).toEqual([3, 4, 1, 2]);
  });

  test("discounts ratings that come from very few voters", () => {
    const albums = [
      album(1, 3.6, 1000),
      album(2, 3.5, 900),
      album(3, 3.8, 3),    // tiny sample, pulled toward the chart mean
      album(4, 3.65, 100), // solid rating from a real audience
    ];
    expect(ranks(sortHiddenGems(albums)).slice(0, 2)).toEqual([4, 3]);
  });

  test("albums without rating or votes go last, in chart order", () => {
    const albums = [album(3, null, 10), album(1, 3.5, 100), album(2, 3.6, null), album(4, 3.7, 50)];
    expect(ranks(sortHiddenGems(albums)).slice(-2)).toEqual([2, 3]);
  });

  test("keeps chart order when nothing is rated", () => {
    expect(ranks(sortHiddenGems([album(2, null, null), album(1, null, null)]))).toEqual([1, 2]);
  });
});
