import { esc, layout } from "./layout";
import { errorFlash } from "./upload-form";
import type { Chart } from "../../features/charts";

export function chartEditForm(chart: Chart, error?: string): string {
  return layout({
    title: `Edit ${chart.title}`,
    active: "charts",
    body: `
      <header class="page-head">
        <div>
          <p class="eyebrow"><a href="/charts/${chart.id}">← ${esc(chart.title)}</a></p>
          <h1>Edit details</h1>
        </div>
      </header>
      ${error ? errorFlash(error) : ""}
      <form class="form-card" method="post" action="/charts/${chart.id}/edit">
        <div class="field">
          <label for="title">Title</label>
          <input class="input" type="text" id="title" name="title" value="${esc(chart.title)}" required>
        </div>
        <div class="field">
          <label for="source_url">RYM chart URL <span class="optional">(optional)</span></label>
          <input class="input" type="url" id="source_url" name="source_url" value="${esc(chart.source_url ?? "")}" placeholder="https://rateyourmusic.com/charts/…">
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">Save changes</button>
          <a href="/charts/${chart.id}" class="btn btn-ghost">Cancel</a>
        </div>
      </form>
    `,
  });
}
