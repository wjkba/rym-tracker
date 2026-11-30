import { describe, expect, test } from "bun:test";
import { deriveTitle, titleFromFilename, titleFromUrl } from "../src/features/collections";

describe("deriveTitle", () => {
  test("strips the userscript prefix and download timestamp from filenames", () => {
    expect(titleFromFilename("rym_album_charts_top_1970_1970s_l_pl_2026-08-27_09-06-06.csv")).toBe(
      "Top 1970 1970s l pl",
    );
  });

  test("keeps arbitrary filenames readable", () => {
    expect(titleFromFilename("my favourites.CSV")).toBe("My favourites");
  });

  test("builds a title from a RYM chart URL", () => {
    expect(titleFromUrl("https://rateyourmusic.com/charts/top/album/1970s/l:pl/")).toBe(
      "Top album · 1970s · l:pl",
    );
  });

  test("ignores non-chart URLs", () => {
    expect(titleFromUrl("https://rateyourmusic.com/release/album/x/y/")).toBe("");
    expect(titleFromUrl("not a url")).toBe("");
  });

  test("prefers the URL, then the filename, then a fallback", () => {
    expect(deriveTitle("a.csv", "https://rateyourmusic.com/charts/top/album/1980s/")).toBe(
      "Top album · 1980s",
    );
    expect(deriveTitle("a.csv", null)).toBe("A");
    expect(deriveTitle(".csv", null)).toBe("Untitled");
  });
});
