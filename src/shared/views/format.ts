// Human-readable formatting for dates and counts.
//
// Timestamps come in two shapes: SQLite's datetime('now') ("2026-08-27
// 07:59:17", UTC without a zone marker) and JS toISOString() ("…T…Z").
// Both are UTC, so the SQLite form gets a "Z" appended before parsing.

import { esc } from "./layout";

export function parseDbDate(s: string | null): Date | null {
  if (!s) return null;
  const iso = s.includes("T") ? s : `${s.replace(" ", "T")}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

const DATE_FMT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const DATETIME_FMT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function relativeTime(d: Date, now = new Date()): string {
  const sec = Math.round((now.getTime() - d.getTime()) / 1000);
  if (sec < 45) return "just now";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} h ago`;
  const day = Math.round(hr / 24);
  if (day === 1) return "yesterday";
  if (day < 30) return `${day} days ago`;
  const month = Math.round(day / 30);
  if (month < 12) return `${month} month${month === 1 ? "" : "s"} ago`;
  return DATE_FMT.format(d);
}

/** `<time>` with a relative label and the exact timestamp on hover. */
export function timeAgo(s: string | null): string {
  const d = parseDbDate(s);
  if (!d) return "";
  return `<time datetime="${d.toISOString()}" title="${esc(DATETIME_FMT.format(d))} UTC">${relativeTime(d)}</time>`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}
