import { esc, layout, menu } from "./layout";
import { formatCount, plural, timeAgo } from "./format";
import { icon } from "./icons";
import { deleteChartForm } from "./chart-detail";
import type { Chart, ChartPreview, ChartProgress } from "../../features/charts";

export type ChartWithProgress = Chart & ChartProgress & ChartPreview;

export function chartsList(charts: ChartWithProgress[]): string {
  if (charts.length === 0) {
    return layout({ title: "Charts", active: "charts", body: onboarding() });
  }

  const total = charts.reduce((n, c) => n + c.total, 0);
  const listened = charts.reduce((n, c) => n + c.listened, 0);

  return layout({
    title: "Charts",
    active: "charts",
    body: `
      <header class="page-head">
        <div>
          <h1>Your charts</h1>
          <p class="meta">${plural(charts.length, "chart")}<span class="sep">·</span>${formatCount(listened)} of ${formatCount(total)} albums listened</p>
        </div>
      </header>
      <ul class="chart-grid">
        ${charts.map(chartCard).join("")}
        <li><a class="chart-card-new" href="/charts/new">${icon("plus")} Upload another chart</a></li>
      </ul>
    `,
  });
}

function chartCard(c: ChartWithProgress): string {
  const covers = [0, 1, 2, 3]
    .map((i) => {
      const url = c.covers[i];
      return url ? `<img src="/cover?u=${encodeURIComponent(url)}" loading="lazy" alt="">` : `<span></span>`;
    })
    .join("");
  // No ?show= here: the chart opens in the filter remembered from last time.
  const href = `/charts/${c.id}`;

  return `<li class="chart-card">
    <div class="mosaic" aria-hidden="true">${covers}</div>
    <div class="chart-card-body">
      <div class="chart-card-top">
        <div>
          <h2><a class="chart-card-link" href="${href}">${esc(c.title)}</a></h2>
          <p class="meta">${plural(c.total, "album")}<span class="sep">·</span>${timeAgo(c.imported_at)}</p>
        </div>
        ${menu(`Actions for ${c.title}`, [
          `<a role="menuitem" class="menu-item" href="/charts/${c.id}/edit">${icon("pencil")} Edit details</a>`,
          `<div class="menu-sep"></div>`,
          deleteChartForm(c, c),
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
    <p class="muted">Import a RateYourMusic chart as a CSV, then tick albums off as you listen. Setup takes about two minutes.</p>
    ${howToSteps()}
    <a class="btn btn-primary" href="/charts/new">${icon("upload")} Upload your first chart</a>
  </div>`;
}

export function howToSteps(): string {
  return `<ol class="steps">
    <li>Install a userscript manager: <a href="https://violentmonkey.github.io/" target="_blank" rel="noopener">Violentmonkey</a> or <a href="https://www.tampermonkey.net/" target="_blank" rel="noopener">Tampermonkey</a>.</li>
    <li>Install <a href="https://github.com/dbeley/rym-userscripts/raw/main/download-album-charts.user.js" target="_blank" rel="noopener">dbeley's chart export script</a>.</li>
    <li>Open any chart on <a href="https://rateyourmusic.com/charts/" target="_blank" rel="noopener">rateyourmusic.com</a> and click <strong>Download CSV</strong> near the page header.</li>
    <li>Upload the downloaded <code>.csv</code> file here.</li>
  </ol>`;
}
