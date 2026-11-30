import { esc, layout } from "./layout";
import { formatCount, timeAgo } from "./format";
import { icon } from "./icons";
import { collectionHref } from "./kinds";
import type { Stats } from "../../features/stats";

const GENRES_SHOWN = 10;

export function statsView(stats: Stats): string {
  const overallPct = stats.totalAlbums > 0 ? Math.round((stats.totalListened / stats.totalAlbums) * 100) : 0;

  if (stats.totalCharts + stats.totalLists === 0) {
    return layout({
      title: "Stats",
      active: "stats",
      body: `<header class="page-head"><h1>Stats</h1></header>
        <div class="empty-state">
          ${icon("disc")}
          <p class="muted">Stats appear once you've imported a chart or list and listened to a few albums.</p>
          <a class="btn btn-primary" href="/import">${icon("upload")} Import a chart or list</a>
        </div>`,
    });
  }

  const topGenreCount = stats.topGenres[0]?.count ?? 1;
  const genres = stats.topGenres.slice(0, GENRES_SHOWN);
  const hiddenGenres = stats.topGenres.length - genres.length;

  return layout({
    title: "Stats",
    active: "stats",
    body: `
      <header class="page-head"><h1>Stats</h1></header>

      <div class="kpis">
        <div class="kpi">
          <div class="value">${formatCount(stats.totalListened)} <small>/ ${formatCount(stats.totalAlbums)}</small></div>
          <div class="label">Albums listened</div>
          <div class="bar"><span style="width:${overallPct}%"></span></div>
        </div>
        <div class="kpi"><div class="value">${overallPct}%</div><div class="label">Overall completion</div></div>
        <div class="kpi"><div class="value">${formatCount(stats.listenedLast30)}</div><div class="label">Listened, last 30 days</div></div>
        <a class="kpi" href="/starred"><div class="value">${formatCount(stats.totalStarred)}</div><div class="label">Starred ${icon("arrowRight")}</div></a>
        <a class="kpi" href="/?kind=chart"><div class="value">${formatCount(stats.totalCharts)}</div><div class="label">Charts ${icon("arrowRight")}</div></a>
        <a class="kpi" href="/?kind=list"><div class="value">${formatCount(stats.totalLists)}</div><div class="label">Lists ${icon("arrowRight")}</div></a>
      </div>

      <div class="panels">
        <section class="panel">
          <h2>By decade <small>listened / total</small></h2>
          ${stats.byDecade.length === 0
            ? `<p class="muted">No albums with release years yet.</p>`
            : `<ul class="bar-list">
                ${stats.byDecade
                  .map(
                    (d) => `<li>
                      <span class="label">${d.decade}s</span>
                      <div class="bar" role="img" aria-label="${d.percent}% listened"><span style="width:${d.percent}%"></span></div>
                      <span class="value">${d.listened} / ${d.total}</span>
                    </li>`,
                  )
                  .join("")}
              </ul>`}
        </section>

        <section class="panel">
          <h2>Top genres <small>of listened albums</small></h2>
          ${genres.length === 0
            ? `<p class="muted">Tick off an album to see your genres here.</p>`
            : `<ul class="bar-list">
                ${genres
                  .map(
                    (g) => `<li>
                      <span class="label" title="${esc(g.genre)}">${esc(g.genre)}</span>
                      <div class="bar bar-accent" aria-hidden="true"><span style="width:${Math.round((g.count / topGenreCount) * 100)}%"></span></div>
                      <span class="value">${g.count}</span>
                    </li>`,
                  )
                  .join("")}
              </ul>
              ${hiddenGenres > 0 ? `<p class="subtle" style="margin:0.9rem 0 0;font-size:0.85rem">and ${hiddenGenres} more</p>` : ""}`}
        </section>
      </div>

      <section class="panel">
        <h2>Recently listened</h2>
        ${stats.recentAlbums.length === 0
          ? `<p class="muted">Nothing yet. Open a chart or list and tick off the first album you listen to.</p>`
          : `<ul class="recent">
              ${stats.recentAlbums
                .map(
                  (a) => `<li>
                    ${a.image_url
                      ? `<img class="cover" src="/cover?u=${encodeURIComponent(a.image_url)}" loading="lazy" alt="">`
                      : `<div class="cover cover-placeholder">${icon("disc")}</div>`}
                    <div style="min-width:0">
                      <div class="album-title">${esc(a.title || a.artist)}</div>
                      <div class="album-sub">${esc(a.artist)}${a.release_year ? `<span class="sep">·</span>${a.release_year}` : ""}<span class="sep">·</span><a href="${collectionHref({ kind: a.collection_kind, id: a.collection_id })}#album-${a.id}">${esc(a.collection_title)}</a></div>
                    </div>
                    <span class="when">${timeAgo(a.listened_at)}</span>
                  </li>`,
                )
                .join("")}
            </ul>`}
      </section>
    `,
  });
}
