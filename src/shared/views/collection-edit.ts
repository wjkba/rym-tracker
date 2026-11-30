import { esc, layout } from "./layout";
import { errorFlash } from "./import-form";
import { KINDS, collectionHref } from "./kinds";
import type { Collection } from "../../features/collections";

export function collectionEditForm(c: Collection, error?: string): string {
  const href = collectionHref(c);
  const noun = KINDS[c.kind].noun;
  return layout({
    title: `Edit ${c.title}`,
    active: "library",
    body: `
      <header class="page-head">
        <div>
          <p class="eyebrow"><a href="${href}">← ${esc(c.title)}</a></p>
          <h1>Edit details</h1>
        </div>
      </header>
      ${error ? errorFlash(error) : ""}
      <form class="form-card" method="post" action="${href}/edit">
        <div class="field">
          <label for="title">Title</label>
          <input class="input" type="text" id="title" name="title" value="${esc(c.title)}" required>
        </div>
        <div class="field">
          <label for="source_url">RYM ${noun} URL <span class="optional">(optional)</span></label>
          <input class="input" type="url" id="source_url" name="source_url" value="${esc(c.source_url ?? "")}" placeholder="https://rateyourmusic.com/${c.kind === "list" ? "list" : "charts"}/…">
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">Save changes</button>
          <a href="${href}" class="btn btn-ghost">Cancel</a>
        </div>
      </form>
    `,
  });
}
