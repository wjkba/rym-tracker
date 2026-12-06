// App entry. Wires HTTP routes to features and views.
//
// Why no router abstraction: a dozen routes, single user, single deploy
// target. Flat top-level definitions are easier to scan than nested mounts.
//
// Charts and lists are both "collections" and share every route. They live
// at /charts/:id and /lists/:id; the segment is cosmetic, and a mismatched
// one redirects to the right place so old bookmarks keep working.
//
// Note: no `export default app`. Bun auto-serves any default export that looks
// like a server config; combined with the explicit Bun.serve() below that
// would bind port 7331 twice. We control startup explicitly.

import { Hono, type Context } from "hono";
import { getCookie } from "hono/cookie";
import {
  COLLECTION_KINDS,
  addAlbums,
  collectionPreview,
  collectionProgress,
  countCollections,
  createCollection,
  deleteCollection,
  deriveTitle,
  getAlbumInCollection,
  getCollection,
  listAlbums,
  listCollections,
  listStarred,
  resolveDbPath,
  toggleListened,
  toggleStarred,
  updateCollection,
  type Album,
  type Collection,
  type CollectionKind,
} from "./features/collections";
import { ImportError, parseImport, type ParsedImport } from "./features/imports";
import { getStats } from "./features/stats";
import {
  KINDS,
  SHOW_FILTERS,
  SORTS,
  albumItem,
  collectionDetail,
  collectionOf,
  collectionEditForm,
  collectionHref,
  errorPage,
  filterCountsOob,
  home,
  importForm,
  progressCard,
  starredView,
  statsView,
  type ShowFilter,
  type SortKey,
} from "./shared/views";

const app = new Hono();

// --- meta ---

app.get("/healthz", (c) => c.text("ok"));

// --- library ---

app.get("/", (c) => {
  const kindParam = c.req.query("kind");
  const kind = (COLLECTION_KINDS as readonly string[]).includes(kindParam ?? "")
    ? (kindParam as CollectionKind)
    : null;
  const collections = listCollections(kind ?? undefined).map((col) => ({
    ...col,
    ...collectionProgress(col.id),
    ...collectionPreview(col.id),
  }));
  return c.html(home({ collections, kind, counts: countCollections() }));
});

// --- import ---

const hasCollections = () => {
  const n = countCollections();
  return n.chart + n.list > 0;
};

app.get("/import", (c) => c.html(importForm({ hasCollections: hasCollections() })));
// Old upload URL.
app.get("/charts/new", (c) => c.redirect("/import", 301));

app.post("/import", async (c) => {
  let body: Record<string, unknown>;
  try {
    body = (await c.req.parseBody()) as Record<string, unknown>;
  } catch (err) {
    return c.html(importForm({ error: `Could not read the upload (${(err as Error).message}).` }), 400);
  }

  const file = body["file"];
  const title = field(body["title"]);
  const sourceUrl = field(body["source_url"]) || null;
  // Re-render the form with what the user typed, so an error isn't a dead end.
  const fail = (error: string) =>
    c.html(importForm({ error, title, sourceUrl: sourceUrl ?? "", hasCollections: true }), 422);

  if (!(file instanceof File) || file.size === 0) {
    return fail("Choose a .csv or .json file to import.");
  }

  let parsed: ParsedImport;
  try {
    parsed = parseImport(await file.text());
  } catch (err) {
    if (err instanceof ImportError) return fail(`“${file.name}” is ${err.message}`);
    throw err;
  }

  if (parsed.rows.length === 0) {
    return fail(
      parsed.kind === "list"
        ? `“${file.name}” contains no albums or artists. The list may hold only text entries.`
        : `“${file.name}” contains no albums. Is it an export from the RYM chart userscript?`,
    );
  }

  const url = sourceUrl ?? parsed.sourceUrl;
  const collection = createCollection({
    kind: parsed.kind,
    title: title || parsed.title || deriveTitle(file.name || "import", url),
    sourceUrl: url,
    author: parsed.author,
    description: parsed.description,
  });
  const { inserted, skipped } = addAlbums(collection.id, parsed.rows);

  return c.redirect(`${collectionHref(collection)}?show=all&imported=${inserted}&skipped=${skipped}`);
});

// --- collection detail with filters ---

/** Resolve :id, or a redirect when the URL segment doesn't match the kind. */
function loadCollection(c: Context, suffix = ""): Collection | Response {
  const id = parseId(c.req.param("id") ?? "");
  const collection = id === null ? null : getCollection(id);
  if (!collection) return notFound(c);
  const segment = c.req.path.split("/")[1];
  if (segment !== KINDS[collection.kind].segment) {
    const query = new URL(c.req.url).search;
    return c.redirect(`${collectionHref(collection)}${suffix}${query}`, 301);
  }
  return collection;
}

for (const { segment } of Object.values(KINDS)) {
  app.get(`/${segment}/:id`, (c) => {
    const collection = loadCollection(c);
    if (collection instanceof Response) return collection;

    // The status filter is remembered in a cookie (set client-side) so the
    // collection reopens in the view the user was working in, e.g. "To listen".
    const showParam = c.req.query("show") ?? getCookie(c, "show");
    const show: ShowFilter = (SHOW_FILTERS as readonly string[]).includes(showParam ?? "")
      ? (showParam as ShowFilter)
      : "all";
    const sortParam = c.req.query("sort") ?? "rank";
    const sort: SortKey = sortParam in SORTS ? (sortParam as SortKey) : "rank";
    const q = (c.req.query("q") ?? "").trim();

    const importedRaw = c.req.query("imported");
    const imported =
      importedRaw !== undefined
        ? { inserted: Number(importedRaw) || 0, skipped: Number(c.req.query("skipped")) || 0 }
        : null;

    return c.html(
      collectionDetail({
        collection,
        albums: listAlbums(collection.id),
        progress: collectionProgress(collection.id),
        show,
        sort,
        q,
        imported,
      }),
    );
  });

  // --- edit details ---

  app.get(`/${segment}/:id/edit`, (c) => {
    const collection = loadCollection(c, "/edit");
    if (collection instanceof Response) return collection;
    return c.html(collectionEditForm(collection));
  });

  app.post(`/${segment}/:id/edit`, async (c) => {
    const collection = loadCollection(c, "/edit");
    if (collection instanceof Response) return collection;

    const body = (await c.req.parseBody()) as Record<string, unknown>;
    const title = field(body["title"]);
    const sourceUrl = field(body["source_url"]) || null;

    if (!title) {
      return c.html(
        collectionEditForm({ ...collection, title, source_url: sourceUrl }, "A title is required."),
        422,
      );
    }

    updateCollection(collection.id, { title, sourceUrl });
    return c.redirect(collectionHref(collection));
  });

  // --- delete (POST so plain HTML forms work without JS) ---

  app.post(`/${segment}/:id/delete`, (c) => {
    const id = parseId(c.req.param("id"));
    if (id === null) return c.text("invalid id", 400);
    deleteCollection(id);
    return c.redirect("/");
  });
}

// --- HTMX: toggle listened / starred ---
//
// Both return the re-rendered album row plus out-of-band fragments that keep
// the progress card and filter counters in sync. `?ctx=starred` renders the
// /starred variant of the row (no progress card on that page); `?plain=1`
// renders the row without genre and rating columns, as lists show it.
// `?undated=1` marks as listened without recording the date (Shift-click).

app.patch("/albums/:albumId", (c) =>
  toggleResponse(c, (id) => toggleListened(id, { undated: c.req.query("undated") === "1" }), "listened"),
);
app.patch("/albums/:albumId/star", (c) => toggleResponse(c, toggleStarred, "starred"));

function toggleResponse(
  c: Context,
  toggle: (albumId: number) => Album | null,
  changed: "listened" | "starred",
) {
  const albumId = parseId(c.req.param("albumId") ?? "");
  if (albumId === null) return c.text("invalid id", 400);

  if (!toggle(albumId)) return c.text("album not found", 404);
  const album = getAlbumInCollection(albumId, parseId(c.req.query("c") ?? ""));
  if (!album) return c.text("album not found", 404);

  if (c.req.query("ctx") === "starred") {
    return c.html(albumItem(album, { ctx: "starred", collection: collectionOf(album), changed }));
  }

  const progress = collectionProgress(album.collection_id);
  return c.html(
    albumItem(album, { changed, plain: c.req.query("plain") === "1" }) +
      progressCard(progress, album.collection_kind, true) +
      filterCountsOob(progress),
  );
}

// --- starred across all collections ---

app.get("/starred", (c) => c.html(starredView(listStarred())));

// --- stats ---

app.get("/stats", (c) => c.html(statsView(getStats())));

// --- cover proxy ---

// Chart exports use e.snmc.io; list pages serve covers from cdn.sonemic.net.
const COVER_HOSTS = new Set(["e.snmc.io", "cdn.sonemic.net"]);

app.get("/cover", async (c) => {
  const raw = c.req.query("u");
  if (!raw) return c.text("missing ?u= parameter", 400);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return c.text("invalid cover URL", 400);
  }
  if (url.protocol !== "https:" || !COVER_HOSTS.has(url.hostname)) {
    return c.text("only RYM cover URLs are proxied", 400);
  }

  try {
    const upstream = await fetch(url, {
      headers: { Referer: "https://rateyourmusic.com/" },
    });
    if (!upstream.ok) {
      return c.text(`upstream returned ${upstream.status}`, upstream.status as 400 | 404 | 500 | 502);
    }
    const contentType = upstream.headers.get("content-type") ?? "image/jpeg";
    const body = await upstream.arrayBuffer();
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch (err) {
    return c.text(`cover fetch failed: ${(err as Error).message}`, 502);
  }
});

app.notFound((c) => c.html(errorPage("Page not found", "There's nothing at this address."), 404));

function notFound(c: Context) {
  return c.html(errorPage("Not found", "This chart or list may have been deleted."), 404);
}

function field(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

if (import.meta.main) {
  const port = Number(process.env["PORT"] ?? 7331);
  const dbPath = resolveDbPath();
  console.log(`rym-tracker listening on http://0.0.0.0:${port}`);
  console.log(`db: ${dbPath}`);
  Bun.serve({ port, fetch: app.fetch });
}
