import { esc, layout, menu, nl2br } from "./layout";
import { formatCount, plural, timeAgo } from "./format";
import { icon } from "./icons";
import { KINDS, capitalize, collectionHref } from "./kinds";
import {
  sortHiddenGems,
  type CollectionAlbum as Album,
  type Collection,
  type CollectionKind,
  type Progress,
} from "../../features/collections";

export const SHOW_FILTERS = ["all", "todo", "listened", "starred"] as const;
export type ShowFilter = (typeof SHOW_FILTERS)[number];

export const SORTS = {
  rank: "Collection order",
  rating: "Highest rated",
  votes: "Most votes",
  gems: "Hidden gems",
  year: "Oldest first",
  "year-desc": "Newest first",
  artist: "Artist A–Z",
} as const;
export type SortKey = keyof typeof SORTS;

/** Sorts that need RYM rating data, which list exports don't carry. */
const RATING_SORTS: ReadonlySet<SortKey> = new Set(["rating", "votes", "gems"]);

function sortOptions(kind: CollectionKind, hasRatings: boolean): Array<[SortKey, string]> {
  return (Object.entries(SORTS) as Array<[SortKey, string]>)
    .filter(([k]) => hasRatings || !RATING_SORTS.has(k))
    .map(([k, label]) => [k, k === "rank" ? KINDS[kind].orderLabel : label]);
}

export interface CollectionDetailOpts {
  collection: Collection;
  albums: Album[];
  progress: Progress;
  show: ShowFilter;
  sort: SortKey;
  q: string;
  imported?: { inserted: number; skipped: number } | null;
}

export function collectionDetail(opts: CollectionDetailOpts): string {
  const { collection: c, progress, show, q } = opts;
  const kind = KINDS[c.kind];
  const href = collectionHref(c);
  const hasRatings = opts.albums.some((a) => a.avg_rating !== null);
  const hasGenres = opts.albums.some((a) => a.genres !== "");
  // Lists have neither: drop the empty columns rather than show a wall of dashes.
  const plain = !hasRatings && !hasGenres;
  const sorts = sortOptions(c.kind, hasRatings);
  const sort: SortKey = sorts.some(([k]) => k === opts.sort) ? opts.sort : "rank";
  const albums = sortAlbums(opts.albums, sort);
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);

  const params = (overrides: Partial<{ show: string; sort: string; q: string }>) => {
    const p = new URLSearchParams();
    const merged = { show, sort, q, ...overrides };
    if (merged.show !== "all") p.set("show", merged.show);
    if (merged.sort !== "rank") p.set("sort", merged.sort);
    if (merged.q) p.set("q", merged.q);
    const s = p.toString();
    return s ? `?${s}` : "?show=all";
  };

  const filterTab = (key: ShowFilter, label: string, count: number) =>
    `<a href="${params({ show: key })}" data-show="${key}" aria-current="${show === key}">${label}<span class="count" id="count-${key}">${formatCount(count)}</span></a>`;

  const meta = [
    c.author ? `<span>${capitalize(kind.noun)} by <b>${esc(c.author)}</b></span>` : "",
    `<span>${plural(progress.total, "album")}</span>`,
    `<span>Imported ${timeAgo(c.imported_at)}</span>`,
    c.source_url
      ? `<a href="${esc(c.source_url)}" target="_blank" rel="noopener">View on RYM ${icon("external")}</a>`
      : "",
  ].filter(Boolean).join('<span class="sep">·</span>');

  const rows: string[] = [];
  let section: string | null = null;
  for (const a of albums) {
    // Section headings only make sense in the list's own order.
    if (sort === "rank" && a.section && a.section !== section) {
      rows.push(`<li class="album-section">${esc(a.section)}</li>`);
    }
    section = a.section;
    rows.push(albumItem(a, { hidden: !matches(a, tokens), plain }));
  }

  return layout({
    title: c.title,
    active: "library",
    body: `
      ${opts.imported ? importedFlash(opts.imported) : ""}
      <header class="page-head">
        <div>
          <p class="eyebrow">${capitalize(kind.noun)}</p>
          <h1>${esc(c.title)}</h1>
          <p class="meta">${meta}</p>
        </div>
        ${menu(`${capitalize(kind.noun)} actions`, [
          `<a role="menuitem" class="menu-item" href="${href}/edit">${icon("pencil")} Edit details</a>`,
          `<div class="menu-sep"></div>`,
          deleteCollectionForm(c, progress),
        ])}
      </header>

      ${c.description
        ? `<details class="collection-desc"><summary>${nl2br(c.description)}</summary></details>`
        : ""}

      ${progressCard(progress, c.kind)}

      <div class="toolbar">
        <nav class="segmented" aria-label="Filter albums">
          ${filterTab("all", "All", progress.total)}
          ${filterTab("todo", "To listen", progress.total - progress.listened)}
          ${filterTab("listened", "Listened", progress.listened)}
          ${filterTab("starred", "Starred", progress.starred)}
        </nav>
        <label class="search">
          ${icon("search")}
          <input class="input" id="album-search" type="search" value="${esc(q)}" placeholder="Search artist, title, ${plain ? "note" : "genre"}…" autocomplete="off" aria-label="Search albums">
          <kbd>/</kbd>
        </label>
        <form class="sort-form" method="get" action="${href}">
          <input type="hidden" name="show" value="${show}">
          <input type="hidden" name="q" value="${esc(q)}">
          <label for="sort">Sort</label>
          <select class="select" id="sort" name="sort">
            ${sorts
              .map(([k, label]) => `<option value="${k}"${k === sort ? " selected" : ""}>${label}</option>`)
              .join("")}
          </select>
          <noscript><button class="btn btn-ghost btn-sm" type="submit">Apply</button></noscript>
        </form>
      </div>
      ${sort === "gems"
        ? `<p class="sort-hint">${icon("info")} Less-voted half of the ${kind.noun} first, best rated on top. Ratings from only a few voters count for less.</p>`
        : ""}

      ${albums.length === 0
        ? `<div class="list-empty"><strong>This ${kind.noun} has no albums</strong>The imported file may have been empty.</div>`
        : `<div class="album-head${plain ? " album-head--plain" : ""}" aria-hidden="true">
            <span></span><span class="r">#</span><span></span><span>Album</span>${plain ? "" : '<span>Genre</span><span class="r">Rating</span>'}<span></span>
          </div>
          <ul class="album-list${plain ? " album-list--plain" : ""}" data-show="${show}">
            ${rows.join("")}
          </ul>
          <div id="list-empty" class="list-empty" hidden>
            <strong>Nothing to show</strong>
            Try a different filter or clear the search.
          </div>
          <p class="kbd-hint" aria-hidden="true">
            <span><kbd>j</kbd> <kbd>k</kbd> move</span>
            <span><kbd>x</kbd> mark listened</span>
            <span><kbd>⇧</kbd> <kbd>x</kbd> without the date</span>
            <span><kbd>s</kbd> star</span>
            <span><kbd>o</kbd> open on RYM</span>
            <span><kbd>/</kbd> search</span>
          </p>`}
    `,
  });
}

function importedFlash(r: { inserted: number; skipped: number }): string {
  const skipped = r.skipped > 0 ? ` ${plural(r.skipped, "duplicate entry", "duplicate entries")} skipped.` : "";
  return `<div class="flash flash-success" role="status">
    ${icon("check")}
    <span>Imported ${plural(r.inserted, "album")}.${skipped} Tick them off as you listen.</span>
    <button type="button" class="icon-btn" data-dismiss aria-label="Dismiss">${icon("x")}</button>
  </div>`;
}

export function deleteCollectionForm(c: Collection, progress: Progress): string {
  const noun = KINDS[c.kind].noun;
  const marks =
    progress.listened + progress.starred > 0
      ? ` Your ${plural(progress.listened, "listened mark")} and ${plural(progress.starred, "star")} on it will be lost.`
      : "";
  return `<form class="menu-form" method="post" action="${collectionHref(c)}/delete"
      hx-confirm="Delete “${esc(c.title)}”?"
      data-confirm-body="This removes the ${noun} and its ${plural(progress.total, "album")}.${esc(marks)} This can't be undone."
      data-confirm-label="Delete ${noun}">
    <button type="submit" role="menuitem" class="danger">${icon("trash")} Delete ${noun}</button>
  </form>`;
}

/** Progress summary. Re-sent out-of-band after every toggle so it stays live. */
export function progressCard(p: Progress, kind: CollectionKind, oob = false): string {
  const remaining = p.total - p.listened;
  const done = p.total > 0 && remaining === 0;
  return `<section id="collection-progress" class="progress-card" aria-label="Progress"${oob ? ' hx-swap-oob="true"' : ""}>
    <div class="progress-figure"><strong>${formatCount(p.listened)}</strong><span>of ${formatCount(p.total)} listened</span></div>
    <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.percent}" aria-label="${p.percent}% listened"><span style="width:${p.percent}%"></span></div>
    <div class="progress-line">
      ${done ? `<span class="progress-done">${capitalize(KINDS[kind].noun)} complete. Every album listened.</span>` : "<span></span>"}
      <span class="num">${done ? "100%" : `<b>${formatCount(remaining)}</b> to go · ${p.percent}%`}</span>
    </div>
  </section>`;
}

/** Filter tab counters, re-sent out-of-band after every toggle. */
export function filterCountsOob(p: Progress): string {
  const span = (key: ShowFilter, n: number) =>
    `<span class="count" id="count-${key}" hx-swap-oob="true">${formatCount(n)}</span>`;
  return (
    span("all", p.total) +
    span("todo", p.total - p.listened) +
    span("listened", p.listened) +
    span("starred", p.starred)
  );
}

export interface AlbumItemOpts {
  /** "starred" renders the cross-collection variant used on /starred. */
  ctx?: "collection" | "starred";
  /** Where the album lives; shown as a link on /starred. */
  collection?: { id: number; kind: CollectionKind; title: string };
  /** Set on PATCH responses so the client can animate and offer undo. */
  changed?: "listened" | "starred";
  hidden?: boolean;
  /** Collection has no genre or rating data: render without those columns. */
  plain?: boolean;
}

const RELEASE_TYPES: Record<string, string> = {
  ep: "EP",
  single: "Single",
  comp: "Compilation",
  djmix: "DJ mix",
  mixtape: "Mixtape",
  musicvideo: "Music video",
  video: "Video",
  unauth: "Bootleg",
  bootleg: "Bootleg",
  additional: "Other release",
  artist: "Artist",
};

/** Tag shown next to the artist; albums are the norm and get none. */
function releaseTypeLabel(type: string | null): string | null {
  if (!type || type === "album") return null;
  return RELEASE_TYPES[type] ?? capitalize(type);
}

/**
 * One album row. Used for the full list and for HTMX PATCH responses, so it
 * must be a complete element with a stable id for hx-target to resolve.
 */
export function albumItem(album: Album, opts: AlbumItemOpts = {}): string {
  const ctx = opts.ctx ?? "collection";
  const base = `/albums/${album.id}`;
  // `c` names the collection the row is shown for: the album may sit in several.
  const qs = new URLSearchParams({ c: String(album.collection_id) });
  if (ctx === "starred") qs.set("ctx", "starred");
  if (opts.plain) qs.set("plain", "1");
  const query = `?${qs}`;
  const artist = oneLine(album.artist);
  // Artist entries in lists have no release title: the artist is the entry.
  const isArtistEntry = album.title === "" || album.release_type === "artist";
  const title = isArtistEntry ? artist : oneLine(album.title);

  if (ctx === "starred" && !album.starred) {
    return `<li id="album-${album.id}" class="album is-removed">
      <span>Removed <b>${esc(title)}</b> from Starred.</span>
      <button type="button" class="toast-action" hx-patch="${base}/star${query}" hx-target="#album-${album.id}" hx-swap="outerHTML">Undo</button>
    </li>`;
  }

  const genres = album.genres.split(",").map((s) => s.trim()).filter(Boolean);
  const cover = album.image_url
    ? `<img class="cover" src="/cover?u=${encodeURIComponent(album.image_url)}" loading="lazy" alt="">`
    : `<div class="cover cover-placeholder">${icon("disc")}</div>`;
  const rating = album.avg_rating !== null ? album.avg_rating.toFixed(2) : "—";
  const votes = album.rating_count !== null ? `${formatCount(album.rating_count)} votes` : "";
  const searchTerm = isArtistEntry ? artist : `${artist} ${title}`;
  const rymUrl = album.source_url
    ?? `https://rateyourmusic.com/search?searchterm=${encodeURIComponent(searchTerm)}&searchtype=${isArtistEntry ? "a" : "l"}`;
  const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(isArtistEntry ? artist : `${searchTerm} full album`)}`;
  const listened = album.listened === 1;
  const starred = album.starred === 1;
  const typeLabel = releaseTypeLabel(album.release_type);

  const classes = ["album", listened ? "is-listened" : "", starred ? "is-starred" : ""].filter(Boolean).join(" ");

  const sub = [
    isArtistEntry ? "" : `<span>${esc(artist)}</span>`,
    typeLabel ? `<span class="type-tag">${typeLabel}</span>` : "",
    album.release_year ? `<span>${album.release_year}</span>` : "",
    ctx === "starred" && opts.collection
      ? `<span>in <a href="${collectionHref(opts.collection)}#album-${album.id}">${esc(opts.collection.title)}</a></span>`
      : "",
    listened ? `<span class="listened-tag">${icon("check")} ${timeAgo(album.listened_at) || "Listened"}</span>` : "",
  ]
    .filter(Boolean)
    .join('<span class="sep">·</span>');

  const mobileMeta = [
    `#${album.rank}`,
    genres[0] ? esc(genres[0]) : "",
    album.avg_rating !== null ? `★ ${rating}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  // Long notes are clamped; clicking the <summary> expands them.
  const note = album.comment && ctx === "collection"
    ? `<details class="album-note"><summary>${nl2br(album.comment)}</summary></details>`
    : "";

  const statCells = opts.plain
    ? ""
    : `<div class="album-genre" title="${esc(genres.join(", "))}">${genres[0] ? esc(genres[0]) : '<span class="subtle">—</span>'}${genres.length > 1 ? ` <span class="more">+${genres.length - 1}</span>` : ""}</div>
    <div class="album-rating"><strong>${rating}</strong>${votes ? `<small>${votes}</small>` : ""}</div>`;

  return `<li id="album-${album.id}" class="${classes}" data-search="${esc(searchText(album))}" data-title="“${esc(title)}”"${opts.changed ? ` data-changed="${opts.changed}"` : ""}${opts.hidden ? " hidden" : ""}>
    <button type="button" id="check-${album.id}" class="check" aria-pressed="${listened}"
            aria-label="Listened: ${esc(isArtistEntry ? title : `${title} by ${artist}`)}" title="${listened ? "Mark as not listened (x)" : "Mark as listened (x). Shift-click or Shift+X: without the date"}"
            hx-patch="${base}${query}" hx-target="#album-${album.id}" hx-swap="outerHTML">${icon("check")}</button>
    <span class="album-rank">${album.rank}</span>
    ${cover}
    <div class="album-main">
      <a class="album-title" href="${esc(rymUrl)}" target="_blank" rel="noopener" title="${album.source_url ? "Open" : "Find"} on RateYourMusic (o)">${isArtistEntry ? esc(title) : nl2br(album.title)}</a>
      <div class="album-sub">${sub}</div>
      <div class="album-mobile-meta">${mobileMeta}</div>
      ${note}
    </div>
    ${statCells}
    <div class="album-actions">
      <a class="icon-btn listen-link" href="${ytUrl}" target="_blank" rel="noopener" title="Search on YouTube" aria-label="Search ${esc(title)} on YouTube">${icon("play")}</a>
      <button type="button" id="star-${album.id}" class="icon-btn star-btn" aria-pressed="${starred}"
              aria-label="Star ${esc(title)}" title="${starred ? "Unstar" : "Star"} (s)"
              hx-patch="${base}/star${query}" hx-target="#album-${album.id}" hx-swap="outerHTML">${icon("star")}</button>
    </div>
  </li>`;
}

export function sortAlbums(albums: Album[], sort: SortKey): Album[] {
  const byRank = (a: Album, b: Album) => a.rank - b.rank || a.id - b.id;
  const nullsLast = (x: number | null, y: number | null, dir: 1 | -1) =>
    x === null ? (y === null ? 0 : 1) : y === null ? -1 : (x - y) * dir;
  const sorted = [...albums];
  switch (sort) {
    case "rating":
      return sorted.sort((a, b) => nullsLast(a.avg_rating, b.avg_rating, -1) || byRank(a, b));
    case "votes":
      return sorted.sort((a, b) => nullsLast(a.rating_count, b.rating_count, -1) || byRank(a, b));
    case "gems":
      return sortHiddenGems(sorted);
    case "year":
      return sorted.sort((a, b) => nullsLast(a.release_year, b.release_year, 1) || byRank(a, b));
    case "year-desc":
      return sorted.sort((a, b) => nullsLast(a.release_year, b.release_year, -1) || byRank(a, b));
    case "artist":
      return sorted.sort((a, b) => a.artist.localeCompare(b.artist) || byRank(a, b));
    default:
      return sorted.sort(byRank);
  }
}

/** Lowercased text the search box matches against (server and client). */
function searchText(album: Album): string {
  return oneLine(
    `${album.artist} ${album.title} ${album.genres} ${album.release_year ?? ""} ${album.comment ?? ""} ${album.section ?? ""}`,
  ).toLowerCase();
}

function matches(album: Album, tokens: string[]): boolean {
  const hay = searchText(album);
  return tokens.every((t) => hay.includes(t));
}

function oneLine(s: string): string {
  return s.replace(/\s*\n\s*/g, " ").trim();
}
