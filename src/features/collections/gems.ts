// "Hidden gems" ordering: well-rated albums that comparatively few people
// have rated.
//
// 1. Albums with at most the chart's median vote count come first. These are
//    the less-heard half of the chart. The rest follow.
// 2. Within each group, albums are ordered by a rating pulled toward the
//    chart's mean in proportion to how few votes they have (a Bayesian
//    average). A 3.75 from 17 voters is weaker evidence than a 3.75 from 400,
//    so it shouldn't automatically outrank a 3.70 from 90.
// 3. Albums without a rating or vote count go last, in chart order.
//
// A weighted "high rating minus popularity" score was tried first. It either
// promoted barely-above-average albums with 10 votes, or let the chart's
// most popular top entries back in. The median split avoids both and is easy
// to explain.

import type { CollectionAlbum as Album } from "./schema";

/** Prior weight, as a fraction of the chart's median vote count. */
const PRIOR_FRACTION = 0.25;

type Rated = Album & { avg_rating: number; rating_count: number };

const isRated = (a: Album): a is Rated =>
  a.avg_rating !== null && a.rating_count !== null && a.rating_count > 0;

const byRank = (a: Album, b: Album) => a.rank - b.rank || a.id - b.id;

export function sortHiddenGems(albums: Album[]): Album[] {
  const rated = albums.filter(isRated);
  const unrated = albums.filter((a) => !isRated(a)).sort(byRank);
  if (rated.length === 0) return unrated;

  const median = medianOf(rated.map((a) => a.rating_count));
  const mean = rated.reduce((sum, a) => sum + a.avg_rating, 0) / rated.length;
  const prior = median * PRIOR_FRACTION;
  const adjusted = (a: Rated) => (a.rating_count * a.avg_rating + prior * mean) / (a.rating_count + prior);
  const byAdjusted = (a: Rated, b: Rated) => adjusted(b) - adjusted(a) || byRank(a, b);

  const lessHeard = rated.filter((a) => a.rating_count <= median).sort(byAdjusted);
  const popular = rated.filter((a) => a.rating_count > median).sort(byAdjusted);
  return [...lessHeard, ...popular, ...unrated];
}

function medianOf(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}
