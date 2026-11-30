// Default collection title when the user leaves the field blank.
//
// Preference order: the RYM source URL (most descriptive), then the import
// filename with the userscript's prefix and download timestamp removed.
// The timestamp is noise in a title and made every default look like
// "top 1970 1970s l pl 2026-08-27 09-06-06".

const FALLBACK = "Untitled";

export function deriveTitle(filename: string, sourceUrl: string | null): string {
  return (sourceUrl && titleFromUrl(sourceUrl)) || titleFromFilename(filename) || FALLBACK;
}

/**
 * `/charts/top/album/1970s/l:pl/` → "Top album · 1970s · l:pl"
 * `/list/someone/music-to-lift-to/` → "Music to lift to"
 */
export function titleFromUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "";
  }
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  if (parts[0] === "list" && parts[2]) {
    return capitalize(parts[2].replace(/[-_]+/g, " ").trim());
  }
  if (parts[0] !== "charts" || parts.length < 3) return "";
  const [kind, type, ...rest] = parts.slice(1);
  if (!kind || !type) return "";
  return [capitalize(`${kind} ${type}`), ...rest].join(" · ");
}

/**
 * `rym_album_charts_top_1970s_l_pl_2026-08-27_09-06-06.csv` → "Top 1970s l pl"
 * `rym_list_someone_music-to-lift-to.json` keeps everything after `rym_list_`.
 */
export function titleFromFilename(filename: string): string {
  const base = filename
    .replace(/\.(csv|json)$/i, "")
    .replace(/^rym_(album_charts|list)_/, "")
    .replace(/_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/, "")
    .replace(/[_-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return capitalize(base);
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
