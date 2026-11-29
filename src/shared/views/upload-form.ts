import { esc, layout } from "./layout";
import { icon } from "./icons";
import { howToSteps } from "./charts-list";

export interface UploadFormOpts {
  error?: string;
  title?: string;
  sourceUrl?: string;
  /** Collapse the how-to once the user has charts and knows the drill. */
  hasCharts?: boolean;
}

export function uploadForm(opts: UploadFormOpts = {}): string {
  return layout({
    title: "Upload chart",
    active: "upload",
    body: `
      <header class="page-head">
        <div>
          <h1>Upload a chart</h1>
          <p class="meta">Import a CSV exported from a RateYourMusic chart page.</p>
        </div>
      </header>

      ${opts.error ? errorFlash(`${opts.error.replace(/([^.?!])$/, "$1.")} Please choose the file again.`) : ""}

      <form class="form-card" method="post" action="/charts" enctype="multipart/form-data">
        <div class="field">
          <label for="file">CSV file</label>
          <div class="dropzone">
            ${icon("upload")}
            <span class="dz-empty"><strong>Choose a CSV file</strong> or drag it here</span>
            <span class="dz-file">${icon("file")}<span class="dz-name"></span><span class="subtle dz-size"></span></span>
            <input type="file" id="file" name="file" accept=".csv,text/csv" required>
          </div>
        </div>

        <div class="field">
          <label for="title">Title <span class="optional">(optional)</span></label>
          <input class="input" type="text" id="title" name="title" value="${esc(opts.title ?? "")}" placeholder="Defaults to the chart URL or file name">
        </div>

        <div class="field">
          <label for="source_url">RYM chart URL <span class="optional">(optional)</span></label>
          <input class="input" type="url" id="source_url" name="source_url" value="${esc(opts.sourceUrl ?? "")}" placeholder="https://rateyourmusic.com/charts/top/album/1970s/">
          <span class="hint">Adds a “View on RYM” link to the chart.</span>
        </div>

        <div class="form-actions">
          <button type="submit" class="btn btn-primary" data-busy-label="Importing…">Import chart</button>
          <a href="/" class="btn btn-ghost">Cancel</a>
        </div>
      </form>

      <details class="help"${opts.hasCharts ? "" : " open"}>
        <summary>${icon("info")} How do I get a CSV?</summary>
        ${howToSteps()}
      </details>
    `,
  });
}

export function errorFlash(message: string): string {
  return `<div class="flash flash-error" role="alert">${icon("info")}<span>${esc(message)}</span></div>`;
}
