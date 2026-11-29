import { esc, layout, menu, nl2br } from "./layout";
import { formatCount, plural, timeAgo } from "./format";
import { icon } from "./icons";
import { sortHiddenGems, type Album, type Chart, type ChartProgress } from "../../features/charts";

export const SHOW_FILTERS = ["all", "todo", "listened", "starred"] as const;
export type ShowFilter = (typeof SHOW_FILTERS)[number];

export const SORTS = {
  rank: "Chart rank",
  rating: "Highest rated",
  votes: "Most votes",
  gems: "Hidden gems",
  year: "Oldest first",
  "year-desc": "Newest first",
  artist: "Artist A–Z",
} as const;
export type SortKey = keyof typeof SORTS;

export interface ChartDetailOpts {
  chart: Chart;
  albums: Album[];
  progress: ChartProgress;
  show: ShowFilter;
  sort: SortKey;
  q: string;
  imported?: { inserted: number; skipped: number } | null;
}

export function chartDetail(opts: ChartDetailOpts): string {
  const { chart, progress, show, sort, q } = opts;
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

  return layout({
    title: chart.title,
    active: "charts",
    body: `
      ${opts.imported ? importedFlash(opts.imported) : ""}
      <header class="page-head">
        <div>
          <h1>${esc(chart.title)}</h1>
          <p class="meta">
            <span>${plural(progress.total, "album")}</span>
            <span class="sep">·</span>
            <span>Imported ${timeAgo(chart.imported_at)}</span>
            ${chart.source_url ? `<span class="sep">·</span><a href="${esc(chart.source_url)}" target="_blank" rel="noopener">View on RYM ${icon("external")}</a>` : ""}
          </p>
        </div>
        ${menu("Chart actions", [
          `<a role="menuitem" class="menu-item" href="/charts/${chart.id}/edit">${icon("pencil")} Edit details</a>`,
          `<div class="menu-sep"></div>`,
          deleteChartForm(chart, progress),
        ])}
      </header>

      ${progressCard(progress)}

      <div class="toolbar">
        <nav class="segmented" aria-label="Filter albums">
          ${filterTab("all", "All", progress.total)}
          ${filterTab("todo", "To listen", progress.total - progress.listened)}
          ${filterTab("listened", "Listened", progress.listened)}
          ${filterTab("starred", "Starred", progress.starred)}
        </nav>
        <label class="search">
          ${icon("search")}
          <input class="input" id="album-search" type="search" value="${esc(q)}" placeholder="Search artist, title, genre…" autocomplete="off" aria-label="Search albums">
          <kbd>/</kbd>
        </label>
        <form class="sort-form" method="get" action="/charts/${chart.id}">
          <input type="hidden" name="show" value="${show}">
          <input type="hidden" name="q" value="${esc(q)}">
          <label for="sort">Sort</label>
          <select class="select" id="sort" name="sort">
            ${Object.entries(SORTS)
              .map(([k, label]) => `<option value="${k}"${k === sort ? " selected" : ""}>${label}</option>`)
              .join("")}
          </select>
          <noscript><button class="btn btn-ghost btn-sm" type="submit">Apply</button></noscript>
        </form>
      </div>
      ${sort === "gems"
        ? `<p class="sort-hint">${icon("info")} Less-voted half of the chart first, best rated on top. Ratings from only a few voters count for less.</p>`
        : ""}

      ${albums.length === 0
        ? `<div class="list-empty"><strong>This chart has no albums</strong>The CSV may have been empty.</div>`
        : `<div class="album-head" aria-hidden="true">
            <span></span><span class="r">#</span><span></span><span>Album</span><span>Genre</span><span class="r">Rating</span><span></span>
          </div>
          <ul class="album-list" data-show="${show}">
            ${albums.map((a) => albumItem(a, { hidden: !matches(a, tokens) })).join("")}
          </ul>
          <div id="list-empty" class="list-empty" hidden>
            <strong>Nothing to show</strong>
            Try a different filter or clear the search.
          </div>
          <p class="kbd-hint" aria-hidden="true">
            <span><kbd>j</kbd> <kbd>k</kbd> move</span>
            <span><kbd>x</kbd> mark listened</span>
            <span><kbd>s</kbd> star</span>
            <span><kbd>o</kbd> open on RYM</span>
            <span><kbd>/</kbd> search</span>
          </p>`}
    `,
  });
}

function importedFlash(r: { inserted: number; skipped: number }): string {
  const skipped = r.skipped > 0 ? ` ${plural(r.skipped, "duplicate row")} skipped.` : "";
  return `<div class="flash flash-success" role="status">
    ${icon("check")}
    <span>Imported ${plural(r.inserted, "album")}.${skipped} Tick them off as you listen.</span>
    <button type="button" class="icon-btn" data-dismiss aria-label="Dismiss">${icon("x")}</button>
  </div>`;
}

export function deleteChartForm(chart: Chart, progress: ChartProgress): string {
  const marks =
    progress.listened + progress.starred > 0
      ? ` Your ${plural(progress.listened, "listened mark")} and ${plural(progress.starred, "star")} on it will be lost.`
      : "";
  return `<form class="menu-form" method="post" action="/charts/${chart.id}/delete"
      hx-confirm="Delete “${esc(chart.title)}”?"
      data-confirm-body="This removes the chart and its ${plural(progress.total, "album")}.${esc(marks)} This can't be undone."
      data-confirm-label="Delete chart">
    <button type="submit" role="menuitem" class="danger">${icon("trash")} Delete chart</button>
  </form>`;
}

/** Progress summary. Re-sent out-of-band after every toggle so it stays live. */
export function progressCard(p: ChartProgress, oob = false): string {
  const remaining = p.total - p.listened;
  const done = p.total > 0 && remaining === 0;
  return `<section id="chart-progress" class="progress-card" aria-label="Progress"${oob ? ' hx-swap-oob="true"' : ""}>
    <div class="progress-figure"><strong>${formatCount(p.listened)}</strong><span>of ${formatCount(p.total)} listened</span></div>
    <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.percent}" aria-label="${p.percent}% listened"><span style="width:${p.percent}%"></span></div>
    <div class="progress-line">
      ${done ? `<span class="progress-done">Chart complete. Every album listened.</span>` : "<span></span>"}
      <span class="num">${done ? "100%" : `<b>${formatCount(remaining)}</b> to go · ${p.percent}%`}</span>
    </div>
  </section>`;
}

/** Filter tab counters, re-sent out-of-band after every toggle. */
export function filterCountsOob(p: ChartProgress): string {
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
  /** "starred" renders the cross-chart variant used on /starred. */
  ctx?: "chart" | "starred";
  chartTitle?: string;
  /** Set on PATCH responses so the client can animate and offer undo. */
  changed?: "listened" | "starred";
  hidden?: boolean;
}

/**
 * One album row. Used for the full list and for HTMX PATCH responses, so it
 * must be a complete element with a stable id for hx-target to resolve.
 */
export function albumItem(album: Album, opts: AlbumItemOpts = {}): string {
  const ctx = opts.ctx ?? "chart";
  const base = `/charts/${album.chart_id}/albums/${album.id}`;
  const qs = ctx === "starred" ? "?ctx=starred" : "";
  const artist = oneLine(album.artist);
  const title = oneLine(album.title);

  if (ctx === "starred" && !album.starred) {
    return `<li id="album-${album.id}" class="album is-removed">
      <span>Removed <b>${esc(title)}</b> from Starred.</span>
      <button type="button" class="toast-action" hx-patch="${base}/star${qs}" hx-target="#album-${album.id}" hx-swap="outerHTML">Undo</button>
    </li>`;
  }

  const genres = album.genres.split(",").map((s) => s.trim()).filter(Boolean);
  const cover = album.image_url
    ? `<img class="cover" src="/cover?u=${encodeURIComponent(album.image_url)}" loading="lazy" alt="">`
    : `<div class="cover cover-placeholder">${icon("disc")}</div>`;
  const rating = album.avg_rating !== null ? album.avg_rating.toFixed(2) : "—";
  const votes = album.rating_count !== null ? `${formatCount(album.rating_count)} votes` : "";
  const rymUrl = `https://rateyourmusic.com/search?searchterm=${encodeURIComponent(`${artist} ${title}`)}&searchtype=l`;
  const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${artist} ${title} full album`)}`;
  const listened = album.listened === 1;
  const starred = album.starred === 1;

  const classes = ["album", listened ? "is-listened" : "", starred ? "is-starred" : ""].filter(Boolean).join(" ");

  const sub = [
    `<span>${esc(artist)}</span>`,
    album.release_year ? `<span>${album.release_year}</span>` : "",
    ctx === "starred" && opts.chartTitle
      ? `<span>in <a href="/charts/${album.chart_id}#album-${album.id}">${esc(opts.chartTitle)}</a></span>`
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

  return `<li id="album-${album.id}" class="${classes}" data-search="${esc(searchText(album))}" data-title="“${esc(title)}”"${opts.changed ? ` data-changed="${opts.changed}"` : ""}${opts.hidden ? " hidden" : ""}>
    <button type="button" id="check-${album.id}" class="check" aria-pressed="${listened}"
            aria-label="Listened: ${esc(title)} by ${esc(artist)}" title="${listened ? "Mark as not listened" : "Mark as listened"} (x)"
            hx-patch="${base}${qs}" hx-target="#album-${album.id}" hx-swap="outerHTML">${icon("check")}</button>
    <span class="album-rank">${album.rank}</span>
    ${cover}
    <div class="album-main">
      <a class="album-title" href="${rymUrl}" target="_blank" rel="noopener" title="Find on RateYourMusic (o)">${nl2br(album.title)}</a>
      <div class="album-sub">${sub}</div>
      <div class="album-mobile-meta">${mobileMeta}</div>
    </div>
    <div class="album-genre" title="${esc(genres.join(", "))}">${genres[0] ? esc(genres[0]) : '<span class="subtle">—</span>'}${genres.length > 1 ? ` <span class="more">+${genres.length - 1}</span>` : ""}</div>
    <div class="album-rating"><strong>${rating}</strong>${votes ? `<small>${votes}</small>` : ""}</div>
    <div class="album-actions">
      <a class="icon-btn listen-link" href="${ytUrl}" target="_blank" rel="noopener" title="Search on YouTube" aria-label="Search ${esc(title)} on YouTube">${icon("play")}</a>
      <button type="button" id="star-${album.id}" class="icon-btn star-btn" aria-pressed="${starred}"
              aria-label="Star ${esc(title)}" title="${starred ? "Unstar" : "Star"} (s)"
              hx-patch="${base}/star${qs}" hx-target="#album-${album.id}" hx-swap="outerHTML">${icon("star")}</button>
    </div>
  </li>`;
}

export function sortAlbums(albums: Album[], sort: SortKey): Album[] {
  const byRank = (a: Album, b: Album) => a.rank - b.rank;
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
  return oneLine(`${album.artist} ${album.title} ${album.genres} ${album.release_year ?? ""}`).toLowerCase();
}

function matches(album: Album, tokens: string[]): boolean {
  const hay = searchText(album);
  return tokens.every((t) => hay.includes(t));
}

function oneLine(s: string): string {
  return s.replace(/\s*\n\s*/g, " ").trim();
}
