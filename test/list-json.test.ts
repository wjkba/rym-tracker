import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { ImportError, parseImport, parseListJson } from "../src/features/imports";

const fixture = readFileSync("test/fixtures/rym-list.json", "utf-8");

describe("parseListJson", () => {
  const list = parseListJson(fixture);

  test("reads the list's metadata", () => {
    expect(list.title).toBe("Music to lift heavy things to");
    expect(list.author).toBe("someone");
    expect(list.sourceUrl).toBe("https://rateyourmusic.com/list/someone/music-to-lift-heavy-things-to/");
    expect(list.description).toContain("\n\n");
  });

  test("maps entries to album rows, keeping list order numbers", () => {
    expect(list.rows.map((r) => r.rank)).toEqual([3, 2, 1, 4]);
    const [first] = list.rows;
    expect(first).toMatchObject({
      artist: "Bathory",
      title: "Blood Fire Death",
      release_year: 1988,
      release_type: "album",
      section: "Warm-up",
      avg_rating: null,
      genres: "",
    });
    expect(first?.comment).toBe("Opens slow.\nThen it doesn't.");
  });

  test("keeps artist entries with an empty title", () => {
    const artist = list.rows.find((r) => r.release_type === "artist");
    expect(artist).toMatchObject({ artist: "Converge", title: "", release_year: null });
  });

  test("falls back to page order when an entry has no usable position", () => {
    const parsed = parseListJson(JSON.stringify({
      format: "rym-tracker/list",
      items: [{ artist: "A", title: "x" }, { artist: "B", title: "y", position: "n/a" }],
    }));
    expect(parsed.rows.map((r) => r.rank)).toEqual([1, 2]);
    expect(parsed.title).toBeNull();
  });

  test("accepts exports made before the rename from rym-charts", () => {
    const legacy = fixture.replace('"rym-tracker/list"', '"rym-charts/list"');
    expect(parseListJson(legacy).rows.length).toBe(4);
  });

  test("rejects JSON that isn't a list export", () => {
    expect(() => parseListJson("{}")).toThrow(ImportError);
    expect(() => parseListJson("{not json")).toThrow(/not valid JSON/);
  });
});

describe("parseImport", () => {
  test("detects list exports by content", () => {
    expect(parseImport(fixture).kind).toBe("list");
    // A UTF-8 BOM in front shouldn't change the verdict.
    expect(parseImport(`﻿${fixture}`).kind).toBe("list");
  });

  test("treats everything else as a chart CSV", () => {
    const csv = readFileSync("test/fixtures/rym-1970s-polish.csv", "utf-8");
    const parsed = parseImport(csv);
    expect(parsed.kind).toBe("chart");
    expect(parsed.rows.length).toBe(100);
  });
});
