// /starred page — albums starred across all charts and lists.
//
// Rows reuse the collection album item in its "starred" variant: it links
// back to the source collection, and unstarring leaves an inline
// "Removed · Undo" row instead of deleting the row outright, so a mis-click
// is recoverable.

import { layout } from "./layout";
import { albumItem } from "./collection-detail";
import { plural } from "./format";
import { icon } from "./icons";
import type { AlbumInCollection } from "../../features/collections";

export function starredView(albums: AlbumInCollection[]): string {
  const listened = albums.filter((a) => a.listened === 1).length;
  return layout({
    title: "Starred",
    active: "starred",
    body: `
      <header class="page-head">
        <div>
          <h1>Starred</h1>
          <p class="meta">${albums.length === 0
            ? "Albums you star in any chart or list collect here."
            : `${plural(albums.length, "album")} across your library<span class="sep">·</span>${listened} listened`}</p>
        </div>
      </header>
      ${albums.length === 0
        ? `<div class="empty-state">
            ${icon("star")}
            <p class="muted">Nothing starred yet. Use the ${icon("star")} button on any album row to keep it here for later.</p>
            <a class="btn btn-ghost" href="/">Browse your library</a>
          </div>`
        : `<ul class="album-list album-list--starred" data-show="all">
            ${albums.map((a) => albumItem(a, { ctx: "starred", collection: collectionOf(a) })).join("")}
          </ul>`}
    `,
  });
}

export function collectionOf(a: AlbumInCollection) {
  return { id: a.collection_id, kind: a.collection_kind, title: a.collection_title };
}
