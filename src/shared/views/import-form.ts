import { esc, layout } from "./layout";
import { icon } from "./icons";
import { howToSteps } from "./home";

export interface ImportFormOpts {
  error?: string;
  title?: string;
  sourceUrl?: string;
  /** Collapse the how-to once the user has imported something and knows the drill. */
  hasCollections?: boolean;
}

export function importForm(opts: ImportFormOpts = {}): string {
  return layout({
    title: "Import",
    active: "import",
    body: `
      <header class="page-head">
        <div>
          <h1>Import a chart or list</h1>
          <p class="meta">A CSV exported from a RateYourMusic chart, or a JSON file exported from a user list.</p>
        </div>
      </header>

      ${opts.error ? errorFlash(`${opts.error.replace(/([^.?!])$/, "$1.")} Please choose the file again.`) : ""}

      <form class="form-card" method="post" action="/import" enctype="multipart/form-data">
        <div class="field">
          <label for="file">File</label>
          <div class="dropzone">
            ${icon("upload")}
            <span class="dz-empty"><strong>Choose a .csv or .json file</strong> or drag it here</span>
            <span class="dz-file">${icon("file")}<span class="dz-name"></span><span class="subtle dz-size"></span></span>
            <input type="file" id="file" name="file" accept=".csv,text/csv,.json,application/json" required>
          </div>
        </div>

        <div class="field">
          <label for="title">Title <span class="optional">(optional)</span></label>
          <input class="input" type="text" id="title" name="title" value="${esc(opts.title ?? "")}" placeholder="Defaults to the list title, chart URL or file name">
        </div>

        <div class="field">
          <label for="source_url">RYM URL <span class="optional">(optional)</span></label>
          <input class="input" type="url" id="source_url" name="source_url" value="${esc(opts.sourceUrl ?? "")}" placeholder="https://rateyourmusic.com/charts/top/album/1970s/">
          <span class="hint">Adds a “View on RYM” link. List exports already include it.</span>
        </div>

        <div class="form-actions">
          <button type="submit" class="btn btn-primary" data-busy-label="Importing…">Import</button>
          <a href="/" class="btn btn-ghost">Cancel</a>
        </div>
      </form>

      <details class="help"${opts.hasCollections ? "" : " open"}>
        <summary>${icon("info")} How do I get a file to import?</summary>
        ${howToSteps()}
      </details>
    `,
  });
}

export function errorFlash(message: string): string {
  return `<div class="flash flash-error" role="alert">${icon("info")}<span>${esc(message)}</span></div>`;
}
