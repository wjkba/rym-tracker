import { esc, layout, menu } from "./layout";
import { formatCount, plural, timeAgo } from "./format";
import { icon } from "./icons";
import { deleteCollectionForm } from "./collection-detail";
import { KINDS, capitalize, collectionHref } from "./kinds";
import type { Collection, CollectionKind, CollectionPreview, Progress } from "../../features/collections";

export type CollectionCard = Collection & Progress & CollectionPreview;

export interface HomeOpts {
  collections: CollectionCard[];
  /** Kind filter from ?kind=; null shows everything. */
  kind: CollectionKind | null;
  counts: Record<CollectionKind, number>;
}

export function home(opts: HomeOpts): string {
  const { collections, kind, counts } = opts;
  const totalCount = counts.chart + counts.list;
  if (totalCount === 0) {
    return layout({ title: "Library", active: "library", body: onboarding() });
  }

  const total = collections.reduce((n, c) => n + c.total, 0);
  const listened = collections.reduce((n, c) => n + c.listened, 0);
  const tab = (k: CollectionKind | null, label: string, n: number) =>
    `<a href="${k ? `/?kind=${k}` : "/"}" aria-current="${kind === k}">${label}<span class="count">${formatCount(n)}</span></a>`;
  // Tabs only earn their place once there's more than one kind to switch between.
  const tabs = counts.chart > 0 && counts.list > 0
    ? `<div class="library-tabs"><nav class="segmented" aria-label="Filter collections">
        ${tab(null, "All", totalCount)}${tab("chart", "Charts", counts.chart)}${tab("list", "Lists", counts.list)}
      </nav></div>`
    : "";

  return layout({
    title: "Library",
    active: "library",
    body: `
      <header class="page-head">
        <div>
          <h1>Your library</h1>
          <p class="meta">${summary(counts)}<span class="sep">·</span>${formatCount(listened)} of ${formatCount(total)} albums listened</p>
        </div>
      </header>
      ${tabs}
      <ul class="chart-grid">
        ${collections.map(card).join("")}
        <li><a class="chart-card-new" href="/import">${icon("plus")} Import a chart or list</a></li>
      </ul>
    `,
  });
}

function summary(counts: Record<CollectionKind, number>): string {
  return [
    counts.chart ? plural(counts.chart, "chart") : "",
    counts.list ? plural(counts.list, "list") : "",
  ].filter(Boolean).join(", ");
}

function card(c: CollectionCard): string {
  const covers = [0, 1, 2, 3]
    .map((i) => {
      const url = c.covers[i];
      return url ? `<img src="/cover?u=${encodeURIComponent(url)}" loading="lazy" alt="">` : `<span></span>`;
    })
    .join("");
  // No ?show= here: the collection opens in the filter remembered from last time.
  const href = collectionHref(c);
  const noun = KINDS[c.kind].noun;
  const by = c.author ? ` by ${esc(c.author)}` : "";

  return `<li class="chart-card">
    <div class="mosaic" aria-hidden="true">${covers}</div>
    <div class="chart-card-body">
      <div class="chart-card-top">
        <div>
          <h2><a class="chart-card-link" href="${href}">${esc(c.title)}</a></h2>
          <p class="meta"><span class="kind-tag">${capitalize(noun)}${by}</span><span class="sep">·</span>${plural(c.total, "album")}<span class="sep">·</span>${timeAgo(c.imported_at)}</p>
        </div>
        ${menu(`Actions for ${c.title}`, [
          `<a role="menuitem" class="menu-item" href="${href}/edit">${icon("pencil")} Edit details</a>`,
          `<div class="menu-sep"></div>`,
          deleteCollectionForm(c, c),
        ])}
      </div>
      <div class="chart-card-progress">
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${c.percent}" aria-label="${c.percent}% listened"><span style="width:${c.percent}%"></span></div>
        <div class="progress-line"><span><b>${formatCount(c.listened)}</b> of ${formatCount(c.total)} listened</span><span class="num">${c.percent}%</span></div>
      </div>
    </div>
  </li>`;
}

function onboarding(): string {
  return `<div class="empty-state">
    ${icon("disc")}
    <h1>Track the albums you've heard</h1>
    <p class="muted">Import a RateYourMusic chart or user list, then tick albums off as you listen. Setup takes about two minutes.</p>
    ${howToSteps()}
    <a class="btn btn-primary" href="/import">${icon("upload")} Import your first chart or list</a>
  </div>`;
}

const LIST_SCRIPT_URL = "https://github.com/wjkba/rym-tracker/raw/main/userscripts/rym-list-export.user.js";
const CHART_SCRIPT_URL = "https://github.com/dbeley/rym-userscripts/raw/main/download-album-charts.user.js";

export function howToSteps(): string {
  return `<ol class="steps">
    <li>Install a userscript manager: <a href="https://violentmonkey.github.io/" target="_blank" rel="noopener">Violentmonkey</a> or <a href="https://www.tampermonkey.net/" target="_blank" rel="noopener">Tampermonkey</a>.</li>
    <li>Install the export script for what you want to import:
      <ul>
        <li><strong>Charts:</strong> <a href="${CHART_SCRIPT_URL}" target="_blank" rel="noopener">dbeley's chart export script</a>. Open a chart on <a href="https://rateyourmusic.com/charts/" target="_blank" rel="noopener">rateyourmusic.com</a> and click <strong>Download CSV</strong>.</li>
        <li><strong>User lists:</strong> <a href="${LIST_SCRIPT_URL}" target="_blank" rel="noopener">the rym-tracker list export script</a>. Open any list and click <strong>Export for rym-tracker</strong>. It collects every page of the list for you.</li>
      </ul>
    </li>
    <li>Import the downloaded <code>.csv</code> or <code>.json</code> file here.</li>
  </ol>`;
}
