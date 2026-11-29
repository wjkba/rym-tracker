// App entry. Wires HTTP routes to features and views.
//
// Why no router abstraction: 8 routes total, single user, single deploy target.
// Flat top-level definitions are easier to scan than nested mounts.
//
// Note: no `export default app`. Bun auto-serves any default export that looks
// like a server config; combined with the explicit Bun.serve() below that
// would bind port 7331 twice. We control startup explicitly.

import { Hono, type Context } from "hono";
import { getCookie } from "hono/cookie";
import {
  addAlbums,
  chartPreview,
  chartProgress,
  createChart,
  deleteChart,
  deriveChartTitle,
  getChart,
  listAlbums,
  listCharts,
  listStarred,
  parseRymCsv,
  toggleListened,
  toggleStarred,
  updateChart,
  type Album,
  type AlbumRow,
} from "./features/charts";
import { getStats } from "./features/stats";
import {
  SHOW_FILTERS,
  SORTS,
  albumItem,
  chartDetail,
  chartEditForm,
  chartsList,
  errorPage,
  filterCountsOob,
  progressCard,
  starredView,
  statsView,
  uploadForm,
  type ShowFilter,
  type SortKey,
} from "./shared/views";

const app = new Hono();

// --- meta ---

app.get("/healthz", (c) => c.text("ok"));

// --- charts list ---

app.get("/", (c) => {
  const charts = listCharts().map((chart) => ({
    ...chart,
    ...chartProgress(chart.id),
    ...chartPreview(chart.id),
  }));
  return c.html(chartsList(charts));
});

// --- upload ---

app.get("/charts/new", (c) => c.html(uploadForm({ hasCharts: listCharts().length > 0 })));

app.post("/charts", async (c) => {
  let body: Record<string, unknown>;
  try {
    body = (await c.req.parseBody()) as Record<string, unknown>;
  } catch (err) {
    return c.html(uploadForm({ error: `Could not read the upload (${(err as Error).message}).` }), 400);
  }

  const file = body["file"];
  const title = field(body["title"]);
  const sourceUrl = field(body["source_url"]) || null;
  // Re-render the form with what the user typed, so an error isn't a dead end.
  const fail = (error: string) =>
    c.html(uploadForm({ error, title, sourceUrl: sourceUrl ?? "", hasCharts: true }), 422);

  if (!(file instanceof File) || file.size === 0) {
    return fail("Choose a CSV file to import.");
  }

  let albumRows: AlbumRow[];
  try {
    albumRows = parseRymCsv(await file.text());
  } catch (err) {
    return fail(`“${file.name}” isn't a valid chart CSV: ${(err as Error).message}`);
  }

  if (albumRows.length === 0) {
    return fail(`“${file.name}” contains no albums. Is it an export from the RYM chart userscript?`);
  }

  const chart = createChart({
    title: title || deriveChartTitle(file.name || "chart.csv", sourceUrl),
    sourceUrl,
  });
  const { inserted, skipped } = addAlbums(chart.id, albumRows);

  return c.redirect(`/charts/${chart.id}?show=all&imported=${inserted}&skipped=${skipped}`);
});

// --- chart detail with filters ---

app.get("/charts/:id", (c) => {
  const id = parseId(c.req.param("id"));
  if (id === null) return notFound(c);

  const chart = getChart(id);
  if (!chart) return notFound(c);

  // The status filter is remembered in a cookie (set client-side) so the
  // chart reopens in the view the user was working in, e.g. "To listen".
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
    chartDetail({
      chart,
      albums: listAlbums(id),
      progress: chartProgress(id),
      show,
      sort,
      q,
      imported,
    }),
  );
});

// --- edit chart info ---

app.get("/charts/:id/edit", (c) => {
  const id = parseId(c.req.param("id"));
  const chart = id === null ? null : getChart(id);
  if (!chart) return notFound(c);

  return c.html(chartEditForm(chart));
});

app.post("/charts/:id/edit", async (c) => {
  const id = parseId(c.req.param("id"));
  const chart = id === null ? null : getChart(id);
  if (!chart || id === null) return notFound(c);

  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const title = field(body["title"]);
  const sourceUrl = field(body["source_url"]) || null;

  if (!title) {
    return c.html(chartEditForm({ ...chart, title, source_url: sourceUrl }, "The chart needs a title."), 422);
  }

  updateChart(id, { title, sourceUrl });
  return c.redirect(`/charts/${id}`);
});

// --- HTMX: toggle listened / starred ---
//
// Both return the re-rendered album row plus out-of-band fragments that keep
// the progress card and filter counters in sync. `?ctx=starred` renders the
// /starred variant of the row (no progress card on that page).

app.patch("/charts/:id/albums/:albumId", (c) => toggleResponse(c, toggleListened, "listened"));
app.patch("/charts/:id/albums/:albumId/star", (c) => toggleResponse(c, toggleStarred, "starred"));

function toggleResponse(
  c: Context,
  toggle: (chartId: number, albumId: number) => Album | null,
  changed: "listened" | "starred",
) {
  const chartId = parseId(c.req.param("id") ?? "");
  const albumId = parseId(c.req.param("albumId") ?? "");
  if (chartId === null || albumId === null) return c.text("invalid id", 400);

  const album = toggle(chartId, albumId);
  if (!album) return c.text("album not found", 404);

  if (c.req.query("ctx") === "starred") {
    const chart = getChart(chartId);
    return c.html(albumItem(album, { ctx: "starred", chartTitle: chart?.title, changed }));
  }

  const progress = chartProgress(chartId);
  return c.html(
    albumItem(album, { changed }) +
      progressCard(progress, true) +
      filterCountsOob(progress),
  );
}

// --- delete (POST so plain HTML forms work without JS) ---

app.delete("/charts/:id", (c) => {
  const id = parseId(c.req.param("id"));
  if (id === null) return c.text("invalid id", 400);
  deleteChart(id);
  return c.redirect("/");
});

app.post("/charts/:id/delete", (c) => {
  const id = parseId(c.req.param("id"));
  if (id === null) return c.text("invalid id", 400);
  deleteChart(id);
  return c.redirect("/");
});

// --- starred across all charts ---

app.get("/starred", (c) => c.html(starredView(listStarred())));

// --- stats ---

app.get("/stats", (c) => c.html(statsView(getStats())));

// --- cover proxy ---

app.get("/cover", async (c) => {
  const url = c.req.query("u");
  if (!url) return c.text("missing ?u= parameter", 400);
  if (!url.startsWith("https://e.snmc.io/")) {
    return c.text("only snmc.io URLs are proxied", 400);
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
  return c.html(errorPage("Chart not found", "It may have been deleted."), 404);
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
  const dbPath = process.env["DB_PATH"] ?? "./data/rym-charts.db";
  console.log(`rym-charts listening on http://0.0.0.0:${port}`);
  console.log(`db: ${dbPath}`);
  Bun.serve({ port, fetch: app.fetch });
}
