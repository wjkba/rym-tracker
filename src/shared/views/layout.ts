// HTML scaffolding, design tokens, CSS and the small client script shared by
// every page. Single source of truth for layout so views stay consistent.
// HTMX is loaded from a CDN; no build step.
//
// Theme: dark is the default. A light theme is opt-in through the toggle in
// the top bar and remembered in localStorage.

import { icon } from "./icons";

export type NavSection = "library" | "starred" | "stats" | "import" | null;

export interface LayoutOpts {
  title: string;
  body: string;
  active?: NavSection;
}

export function layout(opts: LayoutOpts): string {
  const active = opts.active ?? null;
  const navLink = (href: string, label: string, section: NavSection) =>
    `<a href="${href}" class="nav-link"${active === section ? ' aria-current="page"' : ""}>${label}</a>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark light">
  <title>${esc(opts.title)} · rym-tracker</title>
  <script>try{if(localStorage.getItem("theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}</script>
  <script src="https://unpkg.com/htmx.org@1.9.12" defer></script>
  <style>${CSS}</style>
  <script>${CLIENT_JS}</script>
</head>
<body hx-boost="true">
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="topbar">
    <div class="topbar-inner">
      <a href="/" class="brand">${icon("disc")}<span>rym-tracker</span></a>
      <nav class="nav" aria-label="Main">
        ${navLink("/", "Library", "library")}
        ${navLink("/starred", "Starred", "starred")}
        ${navLink("/stats", "Stats", "stats")}
      </nav>
      <span class="spacer"></span>
      <button type="button" class="icon-btn theme-toggle" id="theme-toggle" aria-label="Toggle light theme" title="Toggle light / dark theme">${icon("sun", "icon-sun")}${icon("moon", "icon-moon")}</button>
      <a href="/import" class="btn btn-primary btn-sm upload-link"${active === "import" ? ' aria-current="page"' : ""}>${icon("upload")}<span>Import</span></a>
    </div>
  </header>
  <main id="main" class="container">
    ${opts.body}
  </main>
  <div id="toast" class="toast" role="status" aria-live="polite"></div>
  <dialog id="confirm-dialog" class="dialog" aria-labelledby="confirm-title">
    <h2 id="confirm-title" class="dialog-title"></h2>
    <p class="dialog-body"></p>
    <div class="dialog-actions">
      <button type="button" class="btn btn-ghost" data-dialog="cancel">Cancel</button>
      <button type="button" class="btn btn-danger" data-dialog="ok">Delete</button>
    </div>
  </dialog>
</body>
</html>`;
}

/** Shared ⋮ dropdown. Items are pre-rendered HTML (links or forms). */
export function menu(label: string, items: string[]): string {
  return `<div class="menu">
    <button type="button" class="icon-btn menu-trigger" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(label)}" title="${esc(label)}">${icon("more")}</button>
    <div class="menu-dropdown" role="menu">${items.join("")}</div>
  </div>`;
}

export function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function nl2br(s: string): string {
  return esc(s).replace(/\n/g, "<br>");
}

/** Full page for 4xx responses so errors never land as bare text. */
export function errorPage(title: string, message: string): string {
  return layout({
    title,
    body: `<div class="empty-state">
      <h1>${esc(title)}</h1>
      <p class="muted">${esc(message)}</p>
      <a class="btn btn-ghost" href="/">${icon("arrowRight")} Back to library</a>
    </div>`,
  });
}

const CSS = `
:root {
  color-scheme: dark;
  --bg: #0f1013;
  --surface: #16171b;
  --surface-2: #1d1e23;
  --surface-3: #26272e;
  --fg: #ececef;
  --muted: #a0a1aa;
  --subtle: #74757e;
  --border: #25262c;
  --border-strong: #363741;
  --accent: #8fa0ff;
  --accent-strong: #aab7ff;
  --accent-soft: rgba(143,160,255,0.14);
  --on-accent: #0d0f1a;
  --listened: #4ade80;
  --listened-soft: rgba(74,222,128,0.12);
  --star: #fbbf24;
  --danger: #f87171;
  --danger-soft: rgba(248,113,113,0.12);
  --shadow: 0 10px 30px rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.03) inset;
  --radius: 12px;
  --radius-sm: 8px;
  --topbar-h: 56px;
}
:root[data-theme="light"] {
  color-scheme: light;
  --bg: #f6f5f2;
  --surface: #ffffff;
  --surface-2: #f0efeb;
  --surface-3: #e7e5e0;
  --fg: #1a1b1f;
  --muted: #5d5e66;
  --subtle: #8a8b93;
  --border: #e4e2dc;
  --border-strong: #d2d0c9;
  --accent: #3b4fd8;
  --accent-strong: #2c3ec0;
  --accent-soft: rgba(59,79,216,0.10);
  --on-accent: #ffffff;
  --listened: #15803d;
  --listened-soft: rgba(21,128,61,0.10);
  --star: #d97706;
  --danger: #dc2626;
  --danger-soft: rgba(220,38,38,0.08);
  --shadow: 0 10px 30px rgba(20,20,30,0.12);
}

* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, Cantarell, "Noto Sans", sans-serif;
  font-size: 15px;
  line-height: 1.5;
  background: var(--bg);
  color: var(--fg);
  -webkit-font-smoothing: antialiased;
}
[hidden] { display: none !important; }
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; text-underline-offset: 2px; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 6px; }
.icon { width: 1.1em; height: 1.1em; flex: none; vertical-align: -0.18em; }
.muted { color: var(--muted); }
.subtle { color: var(--subtle); }
.num { font-variant-numeric: tabular-nums; }
h1, h2, h3 { margin: 0; line-height: 1.2; font-weight: 650; letter-spacing: -0.015em; }
h1 { font-size: 1.6rem; }
h2 { font-size: 1.05rem; }
code { background: var(--surface-2); padding: 0.1rem 0.35rem; border-radius: 5px; font-size: 0.88em; }
kbd {
  font: inherit; font-size: 0.78em; min-width: 1.5em; text-align: center;
  display: inline-block; padding: 0.05em 0.4em; border-radius: 5px;
  border: 1px solid var(--border-strong); border-bottom-width: 2px;
  background: var(--surface-2); color: var(--fg);
}
.skip-link { position: absolute; left: -999px; top: 0.5rem; z-index: 100; }
.skip-link:focus { left: 0.5rem; background: var(--surface); padding: 0.5rem 0.75rem; border-radius: 8px; }

/* ---------- top bar ---------- */
.topbar { border-bottom: 1px solid var(--border); background: var(--bg); }
.topbar-inner {
  max-width: 1120px; margin: 0 auto; height: var(--topbar-h);
  display: flex; align-items: center; gap: 0.5rem; padding: 0 1rem;
}
.brand { display: inline-flex; align-items: center; gap: 0.5rem; color: var(--fg); font-weight: 700; letter-spacing: -0.01em; margin-right: 0.75rem; }
.brand:hover { text-decoration: none; }
.brand .icon { width: 1.35em; height: 1.35em; color: var(--accent); }
.nav { display: flex; gap: 0.125rem; }
.nav-link { color: var(--muted); padding: 0.4rem 0.7rem; border-radius: 8px; font-weight: 500; }
.nav-link:hover { color: var(--fg); background: var(--surface-2); text-decoration: none; }
.nav-link[aria-current="page"] { color: var(--fg); background: var(--surface-2); }
.spacer { flex: 1; }
.theme-toggle .icon-moon { display: none; }
:root[data-theme="light"] .theme-toggle .icon-sun { display: none; }
:root[data-theme="light"] .theme-toggle .icon-moon { display: block; }

.container { max-width: 1120px; margin: 0 auto; padding: 2rem 1rem 5rem; }

/* ---------- buttons ---------- */
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 0.45rem;
  min-height: 2.5rem; padding: 0.5rem 1rem;
  border-radius: 10px; border: 1px solid transparent;
  font: inherit; font-weight: 600; line-height: 1.2;
  cursor: pointer; text-decoration: none; white-space: nowrap;
  transition: background-color 120ms, border-color 120ms, color 120ms, transform 80ms;
}
.btn:hover { text-decoration: none; }
.btn:active { transform: translateY(1px); }
.btn:disabled { opacity: 0.6; cursor: progress; }
.btn-primary { background: var(--accent); color: var(--on-accent); }
.btn-primary:hover { background: var(--accent-strong); }
.btn-ghost { background: transparent; color: var(--fg); border-color: var(--border-strong); }
.btn-ghost:hover { background: var(--surface-2); }
.btn-danger { background: var(--danger); color: #fff; }
.btn-danger:hover { filter: brightness(1.08); }
.btn-sm { min-height: 2.125rem; padding: 0.35rem 0.8rem; font-size: 0.9rem; border-radius: 9px; }
.upload-link[aria-current="page"] { box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--accent-soft); }
.icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 2.25rem; height: 2.25rem; padding: 0; flex: none;
  background: transparent; color: var(--muted);
  border: 1px solid transparent; border-radius: 9px;
  font: inherit; cursor: pointer;
  transition: background-color 120ms, color 120ms;
}
.icon-btn:hover { background: var(--surface-2); color: var(--fg); text-decoration: none; }
.icon-btn .icon { width: 1.15rem; height: 1.15rem; }

/* ---------- page header ---------- */
.page-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; margin-bottom: 1.5rem; }
.page-head h1 { overflow-wrap: anywhere; }
.page-head .meta { margin-top: 0.4rem; }
.page-head-actions { display: flex; align-items: center; gap: 0.5rem; }
.meta { color: var(--muted); font-size: 0.92rem; display: flex; flex-wrap: wrap; gap: 0.25rem 0.5rem; align-items: center; }
.meta .sep { color: var(--subtle); }
.meta a { display: inline-flex; align-items: center; gap: 0.25rem; }
.eyebrow { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--subtle); font-weight: 600; }

/* ---------- menu ---------- */
.menu { position: relative; }
.menu-dropdown {
  position: absolute; top: calc(100% + 0.35rem); right: 0; z-index: 30;
  min-width: 13rem; padding: 0.3rem;
  background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 10px;
  box-shadow: var(--shadow);
  opacity: 0; visibility: hidden; transform: scale(0.97); transform-origin: top right;
  transition: opacity 120ms ease, transform 120ms ease, visibility 120ms;
}
.menu-dropdown.is-open { opacity: 1; visibility: visible; transform: none; }
.menu-item, .menu-form button {
  display: flex; align-items: center; gap: 0.6rem; width: 100%;
  padding: 0.55rem 0.7rem; border-radius: 7px;
  background: transparent; color: var(--fg); border: 0; text-align: left;
  font: inherit; font-size: 0.93rem; cursor: pointer;
}
.menu-item:hover, .menu-form button:hover, .menu-item:focus-visible, .menu-form button:focus-visible { background: var(--surface-3); text-decoration: none; outline: none; }
.menu-item .icon, .menu-form .icon { color: var(--muted); }
.menu-form { margin: 0; }
.menu-form button.danger, .menu-form button.danger .icon { color: var(--danger); }
.menu-sep { height: 1px; background: var(--border-strong); margin: 0.3rem 0.2rem; }

/* ---------- progress ---------- */
.bar { position: relative; height: 8px; border-radius: 999px; background: var(--surface-3); overflow: hidden; }
.bar > span { position: absolute; inset: 0 auto 0 0; background: var(--listened); border-radius: inherit; transition: width 300ms ease; }
.progress-card {
  display: grid; grid-template-columns: auto 1fr; gap: 0.35rem 1.5rem; align-items: center;
  padding: 1.1rem 1.25rem; margin-bottom: 1.25rem;
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
}
.progress-figure { display: flex; align-items: baseline; gap: 0.4rem; grid-row: span 2; }
.progress-figure strong { font-size: 2.1rem; font-weight: 700; line-height: 1; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
.progress-figure span { color: var(--muted); }
.progress-card > * { min-width: 0; }
.progress-line { display: flex; justify-content: space-between; gap: 1rem; font-size: 0.9rem; color: var(--muted); }
.progress-line b { color: var(--fg); font-weight: 600; }
.progress-line .num { white-space: nowrap; }
.progress-done { color: var(--listened); font-weight: 600; }

/* ---------- flash / toast / dialog ---------- */
.flash {
  display: flex; align-items: center; gap: 0.75rem;
  padding: 0.75rem 0.9rem 0.75rem 1rem; margin-bottom: 1.25rem;
  border-radius: var(--radius-sm); border: 1px solid; font-size: 0.95rem;
}
.flash .icon { width: 1.15rem; height: 1.15rem; }
.flash > span { flex: 1; }
.flash-success { background: var(--listened-soft); border-color: color-mix(in srgb, var(--listened) 35%, transparent); }
.flash-success > .icon { color: var(--listened); }
.flash-error { background: var(--danger-soft); border-color: color-mix(in srgb, var(--danger) 40%, transparent); }
.flash-error > .icon { color: var(--danger); }
.toast {
  position: fixed; left: 50%; bottom: 1.25rem; z-index: 50;
  display: flex; align-items: center; gap: 1rem;
  max-width: calc(100vw - 2rem); padding: 0.7rem 0.75rem 0.7rem 1rem;
  background: var(--surface-3); color: var(--fg); border: 1px solid var(--border-strong);
  border-radius: 10px; box-shadow: var(--shadow); font-size: 0.93rem;
  transform: translate(-50%, 150%); opacity: 0; pointer-events: none;
  transition: transform 200ms ease, opacity 200ms ease;
}
.toast.is-open { transform: translate(-50%, 0); opacity: 1; pointer-events: auto; }
.toast.is-error { border-color: var(--danger); }
.toast-action { background: none; border: 0; color: var(--accent); font: inherit; font-weight: 650; cursor: pointer; padding: 0.25rem 0.5rem; border-radius: 6px; }
.toast-action:hover { background: var(--accent-soft); }
.dialog {
  width: min(28rem, calc(100vw - 2rem)); padding: 1.5rem;
  background: var(--surface); color: var(--fg);
  border: 1px solid var(--border-strong); border-radius: 14px; box-shadow: var(--shadow);
}
.dialog::backdrop { background: rgba(0,0,0,0.55); backdrop-filter: blur(2px); }
.dialog-title { font-size: 1.15rem; margin-bottom: 0.5rem; }
.dialog-body { color: var(--muted); margin: 0 0 1.5rem; }
.dialog-actions { display: flex; justify-content: flex-end; gap: 0.5rem; }

/* ---------- collection toolbar ---------- */
.toolbar {
  position: sticky; top: 0; z-index: 20;
  display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center;
  padding: 0.75rem 0; margin-bottom: 0.25rem;
  background: var(--bg);
  border-bottom: 1px solid var(--border);
}
.segmented { display: inline-flex; padding: 3px; gap: 2px; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; }
.segmented a {
  display: inline-flex; align-items: center; gap: 0.4rem;
  padding: 0.35rem 0.75rem; border-radius: 7px;
  color: var(--muted); font-weight: 550; font-size: 0.92rem; white-space: nowrap;
}
.segmented a:hover { color: var(--fg); text-decoration: none; }
.segmented a[aria-current="true"] { background: var(--surface-3); color: var(--fg); }
.segmented .count { font-size: 0.8rem; color: var(--subtle); font-variant-numeric: tabular-nums; }
.segmented a[aria-current="true"] .count { color: var(--muted); }
.search { position: relative; flex: 1; min-width: 12rem; }
.search .icon { position: absolute; left: 0.7rem; top: 50%; transform: translateY(-50%); color: var(--subtle); pointer-events: none; }
.search input { padding-left: 2.2rem !important; padding-right: 2rem !important; }
.search kbd { position: absolute; right: 0.6rem; top: 50%; transform: translateY(-50%); pointer-events: none; color: var(--subtle); }
.search input:focus + kbd, .search input:not(:placeholder-shown) + kbd { display: none; }
.sort-hint { display: flex; align-items: center; gap: 0.5rem; margin: 0.6rem 0 0; color: var(--muted); font-size: 0.88rem; }
.sort-hint .icon { color: var(--accent); }
.sort-form { display: flex; align-items: center; gap: 0.4rem; margin: 0; }
.sort-form label { font-size: 0.88rem; color: var(--muted); }

/* ---------- form controls ---------- */
.input, .select {
  width: 100%; min-height: 2.5rem; padding: 0.5rem 0.75rem;
  background: var(--surface); color: var(--fg);
  border: 1px solid var(--border-strong); border-radius: 10px;
  font: inherit; transition: border-color 120ms, box-shadow 120ms;
}
.input::placeholder { color: var(--subtle); }
.input:focus, .select:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.select { width: auto; padding-right: 2rem; appearance: none; cursor: pointer;
  background-image: linear-gradient(45deg, transparent 50%, var(--muted) 50%), linear-gradient(135deg, var(--muted) 50%, transparent 50%);
  background-position: calc(100% - 15px) 52%, calc(100% - 10px) 52%; background-size: 5px 5px; background-repeat: no-repeat; }
.field { display: grid; gap: 0.35rem; margin-bottom: 1.1rem; }
.field label { font-weight: 600; font-size: 0.93rem; }
.field .hint { font-size: 0.85rem; color: var(--muted); }
.field .optional { font-weight: 400; color: var(--subtle); }
.form-card { max-width: 38rem; padding: 1.5rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
.form-actions { display: flex; gap: 0.6rem; margin-top: 1.5rem; flex-wrap: wrap; }

.dropzone {
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.35rem;
  padding: 1.75rem 1rem; text-align: center;
  border: 1.5px dashed var(--border-strong); border-radius: var(--radius);
  background: var(--bg); color: var(--muted);
  transition: border-color 120ms, background-color 120ms;
}
.dropzone:hover, .dropzone.is-dragover { border-color: var(--accent); background: var(--accent-soft); }
.dropzone:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.dropzone input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
.dropzone > .icon { width: 1.75rem; height: 1.75rem; color: var(--accent); }
.dropzone strong { color: var(--fg); }
.dropzone .dz-file { display: none; align-items: center; gap: 0.5rem; color: var(--fg); font-weight: 600; }
.dropzone.has-file { border-style: solid; border-color: var(--listened); background: var(--listened-soft); }
.dropzone.has-file > .icon, .dropzone.has-file .dz-empty { display: none; }
.dropzone.has-file .dz-file { display: inline-flex; }
.dropzone.has-file .dz-file .icon { color: var(--listened); }

details.help { margin-top: 1.5rem; max-width: 38rem; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
details.help summary { cursor: pointer; padding: 0.9rem 1.1rem; font-weight: 600; list-style: none; display: flex; align-items: center; gap: 0.5rem; }
details.help summary::-webkit-details-marker { display: none; }
details.help summary .icon { color: var(--accent); }
details.help[open] summary { border-bottom: 1px solid var(--border); }
.steps { margin: 0; padding: 1rem 1.25rem 1.1rem 2.5rem; display: grid; gap: 0.6rem; color: var(--muted); }
.steps li::marker { color: var(--accent); font-weight: 700; }
.steps strong { color: var(--fg); }

/* ---------- album list ---------- */
.album-list { list-style: none; margin: 0; padding: 0; }
.album-head, .album {
  display: grid;
  grid-template-columns: 2.5rem 2rem 56px minmax(0, 1fr) minmax(0, 11rem) 5.5rem 4.75rem;
  gap: 0 0.9rem; align-items: center;
}
.album-head { padding: 0.6rem 0.5rem; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--subtle); font-weight: 600; }
.album-head .r { text-align: right; }
.album {
  padding: 0.6rem 0.5rem; border-bottom: 1px solid var(--border);
  border-radius: 10px; scroll-margin-top: 7rem;
  transition: background-color 150ms;
}
.album:hover, .album:focus-within { background: var(--surface); }
.album:target, .album.is-flash { animation: row-flash 1.8s ease; }
@keyframes row-flash { 0%, 40% { background: var(--accent-soft); } 100% { background: transparent; } }

.check {
  width: 2.25rem; height: 2.25rem; padding: 0;
  display: inline-flex; align-items: center; justify-content: center;
  border-radius: 999px; border: 2px solid var(--border-strong);
  background: transparent; color: transparent; cursor: pointer;
  transition: background-color 150ms, border-color 150ms, color 150ms, transform 100ms;
}
.check .icon { width: 1.1rem; height: 1.1rem; stroke-width: 3; }
.check:hover { border-color: var(--muted); color: var(--subtle); }
.check:active { transform: scale(0.92); }
/* Listened is deliberately quiet (neutral grey, no green) so the empty
   circles of albums still to listen are what draws the eye. */
.check[aria-pressed="true"] { background: var(--surface-3); border-color: var(--surface-3); color: var(--muted); }
.check[aria-pressed="true"]:hover { background: var(--border-strong); border-color: var(--border-strong); color: var(--fg); }
.check.htmx-request { opacity: 0.6; }
.album.just-changed .check[aria-pressed="true"] { animation: pop 260ms ease; }
@keyframes pop { 50% { transform: scale(1.18); } }

.album-rank { color: var(--subtle); font-variant-numeric: tabular-nums; text-align: right; font-size: 0.92rem; }
.cover { width: 56px; height: 56px; border-radius: 6px; object-fit: cover; display: block; background: var(--surface-3); transition: opacity 200ms, filter 200ms; }
.cover-placeholder { display: flex; align-items: center; justify-content: center; color: var(--subtle); }
.cover-placeholder .icon { width: 1.4rem; height: 1.4rem; }
.album-main { min-width: 0; }
.album-title { display: block; color: var(--fg); font-weight: 600; overflow-wrap: anywhere; }
.album-title:hover { color: var(--accent); }
.album-sub { color: var(--muted); font-size: 0.9rem; overflow-wrap: anywhere; }
.album-sub .sep { color: var(--subtle); margin: 0 0.35rem; }
.album-sub .listened-tag { color: var(--subtle); white-space: nowrap; }
.album-mobile-meta { display: none; }
.album-genre { font-size: 0.88rem; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.album-genre .more { color: var(--subtle); font-size: 0.8rem; }
.album-rating { text-align: right; font-variant-numeric: tabular-nums; line-height: 1.25; }
.album-rating strong { font-weight: 600; }
.album-rating small { display: block; color: var(--subtle); font-size: 0.78rem; }
.album-actions { display: flex; justify-content: flex-end; gap: 0.1rem; }
.album-sub .type-tag { font-size: 0.78rem; padding: 0.05rem 0.4rem; border-radius: 5px; background: var(--surface-3); color: var(--muted); white-space: nowrap; }
/* Lists carry no genre or rating data, so those two columns are dropped. */
.album-head--plain, .album-list--plain .album { grid-template-columns: 2.5rem 2rem 56px minmax(0, 1fr) 4.75rem; }
.album-section {
  margin: 1.5rem 0 0.25rem; padding: 0 0.5rem 0.4rem; border-bottom: 1px solid var(--border-strong);
  font-size: 0.8rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--subtle);
}
.album-section:first-child { margin-top: 0.5rem; }
.album-note { margin-top: 0.35rem; font-size: 0.88rem; color: var(--muted); max-width: 70ch; }
.album-note summary, .collection-desc summary { list-style: none; cursor: pointer; overflow-wrap: anywhere; }
.album-note summary::-webkit-details-marker, .collection-desc summary::-webkit-details-marker { display: none; }
.album-note summary:hover, .collection-desc summary:hover { color: var(--fg); }
.album-note:not([open]) summary { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.collection-desc { margin: -0.5rem 0 1.25rem; color: var(--muted); max-width: 75ch; }
.collection-desc:not([open]) summary { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.steps ul { margin: 0.4rem 0 0; padding-left: 1.1rem; display: grid; gap: 0.35rem; }
.star-btn[aria-pressed="true"] { color: var(--star); }
.star-btn[aria-pressed="true"] .icon { fill: currentColor; }
.star-btn:hover { color: var(--star); }

.album.is-listened .album-title { color: var(--muted); font-weight: 500; }
.album.is-listened .cover { opacity: 0.5; filter: saturate(0.4); }
.album.is-listened:hover .cover { opacity: 0.85; filter: none; }
/* On /starred, listened albums are still worth coming back to: no dimming. */
.album-list--starred .album.is-listened .album-title { color: var(--fg); font-weight: 600; }
.album-list--starred .album.is-listened .cover { opacity: 1; filter: none; }

/* status filter: pure CSS so the server-rendered state is correct before JS runs */
.album-list[data-show="todo"] .album.is-listened:not(.just-changed),
.album-list[data-show="listened"] .album:not(.is-listened):not(.just-changed),
.album-list[data-show="starred"] .album:not(.is-starred):not(.just-changed) { display: none; }
.album.will-hide { animation: row-out 900ms ease 500ms forwards; }
@keyframes row-out { to { opacity: 0; transform: translateX(12px); } }

.album.is-removed { display: flex; gap: 1rem; justify-content: space-between; color: var(--muted); font-size: 0.93rem; padding: 0.9rem 0.75rem; }
.list-empty { padding: 3rem 1rem; text-align: center; color: var(--muted); }
.list-empty strong { display: block; color: var(--fg); font-size: 1.05rem; margin-bottom: 0.25rem; }
.kbd-hint { margin-top: 1.25rem; color: var(--subtle); font-size: 0.85rem; display: flex; flex-wrap: wrap; gap: 0.35rem 1rem; }

/* ---------- charts grid ---------- */
.summary-line { margin: -0.75rem 0 1.5rem; }
.library-tabs { margin: -0.5rem 0 1.25rem; }
.chart-grid { list-style: none; padding: 0; margin: 0; display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr)); }
.chart-card {
  position: relative; display: flex; flex-direction: column;
  background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
  overflow: hidden; transition: border-color 150ms, transform 150ms;
}
.chart-card:hover { border-color: var(--border-strong); }
.chart-card:has(.chart-card-link:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
.chart-card-link { color: inherit; }
.chart-card-link:hover { text-decoration: none; }
.chart-card-link:focus-visible { outline: none; }
.chart-card-link::after { content: ""; position: absolute; inset: 0; z-index: 1; }
.mosaic { display: grid; grid-template-columns: repeat(4, 1fr); aspect-ratio: 4 / 1; background: var(--surface-2); }
.mosaic img, .mosaic span { width: 100%; height: 100%; object-fit: cover; display: block; }
.mosaic span { background: var(--surface-3); }
.chart-card-body { padding: 1rem 1.1rem 1.1rem; display: grid; gap: 0.75rem; flex: 1; }
.chart-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; }
.chart-card h2 { font-size: 1.08rem; overflow-wrap: anywhere; }
.chart-card .meta { font-size: 0.85rem; margin-top: 0.2rem; }
.chart-card .menu { position: relative; z-index: 2; margin: -0.35rem -0.45rem 0 0; }
.chart-card-progress { display: grid; gap: 0.4rem; }
.chart-card-progress .progress-line { font-size: 0.85rem; }
.chart-card-new {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.5rem;
  min-height: 14rem; border: 1.5px dashed var(--border-strong); border-radius: 14px;
  color: var(--muted); font-weight: 600;
}
.chart-card-new:hover { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); text-decoration: none; }
.chart-card-new .icon { width: 1.5rem; height: 1.5rem; }

.empty-state { max-width: 34rem; margin: 3rem auto; text-align: center; display: grid; gap: 1rem; justify-items: center; }
.empty-state > .icon { width: 3rem; height: 3rem; color: var(--accent); }
.empty-state .steps { text-align: left; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding-right: 1.25rem; width: 100%; }

/* ---------- stats ---------- */
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.75rem; margin-bottom: 2rem; }
.kpi { padding: 1rem 1.1rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); color: inherit; display: block; }
a.kpi:hover { border-color: var(--border-strong); text-decoration: none; }
.kpi .value { font-size: 1.75rem; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; line-height: 1.15; }
.kpi .value small { font-size: 0.95rem; color: var(--subtle); font-weight: 500; letter-spacing: 0; }
.kpi .label { color: var(--muted); font-size: 0.88rem; margin-top: 0.15rem; }
.kpi .bar { margin-top: 0.6rem; height: 6px; }
.panels { display: grid; align-items: start; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 1rem; margin-bottom: 1rem; }
.panel { padding: 1.1rem 1.25rem 1.25rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
.panel h2 { margin-bottom: 1rem; display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; }
.panel h2 small { font-weight: 400; color: var(--subtle); font-size: 0.82rem; letter-spacing: 0; }
.bar-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.7rem; }
.bar-list li { display: grid; grid-template-columns: minmax(0, 9rem) 1fr auto; gap: 0.75rem; align-items: center; font-size: 0.92rem; }
.bar-list .label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar-list .value { color: var(--muted); font-variant-numeric: tabular-nums; font-size: 0.85rem; min-width: 4.5rem; text-align: right; }
.bar-list .bar-accent > span { background: var(--accent); }
.recent { list-style: none; margin: 0; padding: 0; }
.recent li { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 0.85rem; align-items: center; padding: 0.55rem 0; border-bottom: 1px solid var(--border); }
.recent li:last-child { border-bottom: 0; }
.recent .cover { width: 44px; height: 44px; }
.recent .when { color: var(--subtle); font-size: 0.85rem; white-space: nowrap; }

/* ---------- responsive ---------- */
@media (max-width: 760px) {
  .container { padding-top: 1.25rem; }
  h1 { font-size: 1.35rem; }
  .brand span, .upload-link span { display: none; }
  .brand { margin-right: 0.25rem; }
  .upload-link { padding: 0.35rem 0.6rem; }
  .nav-link { padding: 0.4rem 0.55rem; }
  .progress-card { grid-template-columns: 1fr; }
  .progress-figure { grid-row: auto; }
  .progress-figure strong { font-size: 1.7rem; }
  .toolbar { gap: 0.5rem; }
  .segmented { width: 100%; overflow-x: auto; }
  .segmented a { flex: 1; justify-content: center; padding: 0.4rem 0.5rem; }
  .search { min-width: 0; }
  .sort-form label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .album-head { display: none; }
  .album, .album-list--plain .album { grid-template-columns: 2.5rem 48px minmax(0, 1fr) auto; gap: 0 0.75rem; padding: 0.65rem 0.25rem; }
  .album-rank, .album-genre, .album-rating, .album-actions .listen-link { display: none; }
  .album-actions { gap: 0; }
  .cover { width: 48px; height: 48px; }
  .album-mobile-meta { display: block; color: var(--subtle); font-size: 0.82rem; margin-top: 0.1rem; }
  .kbd-hint { display: none; }
  .bar-list li { grid-template-columns: minmax(0, 7rem) 1fr auto; }
}
@media (hover: none) {
  .album:hover { background: transparent; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 1ms !important; animation-delay: 0ms !important; transition-duration: 1ms !important; }
}
`;

// Client behaviour. Everything uses event delegation on document, because
// hx-boost swaps <body> on navigation while this <head> script runs once.
const CLIENT_JS = `
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var typing = function (el) { return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)); };

  /* ---------- toast ---------- */
  var toastTimer;
  function toast(msg, opts) {
    opts = opts || {};
    var el = $("#toast"); if (!el) return;
    el.textContent = "";
    el.classList.toggle("is-error", !!opts.error);
    var span = document.createElement("span"); span.textContent = msg; el.appendChild(span);
    if (opts.action) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "toast-action"; b.textContent = opts.action.label;
      b.addEventListener("click", function () { hide(); opts.action.run(); });
      el.appendChild(b);
    }
    el.classList.add("is-open");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hide, opts.action ? 6000 : 4000);
    function hide() { el.classList.remove("is-open"); }
  }

  /* ---------- theme ---------- */
  function setTheme(light) {
    if (light) document.documentElement.dataset.theme = "light";
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem("theme", light ? "light" : "dark"); } catch (e) {}
  }

  /* ---------- menus ---------- */
  function closeMenus(except) {
    $$(".menu-dropdown.is-open").forEach(function (d) {
      if (d === except) return;
      d.classList.remove("is-open");
      var t = d.parentElement.querySelector(".menu-trigger");
      if (t) t.setAttribute("aria-expanded", "false");
    });
  }

  /* ---------- confirm dialog (replaces window.confirm for hx-confirm) ---------- */
  document.addEventListener("htmx:confirm", function (e) {
    var q = e.detail.question; if (!q) return;
    var dlg = $("#confirm-dialog");
    if (!dlg || typeof dlg.showModal !== "function") return; // fall back to window.confirm
    e.preventDefault();
    closeMenus();
    var src = e.detail.elt;
    $(".dialog-title", dlg).textContent = q;
    $(".dialog-body", dlg).textContent = src.getAttribute("data-confirm-body") || "";
    $("[data-dialog=ok]", dlg).textContent = src.getAttribute("data-confirm-label") || "Confirm";
    dlg.onclick = function (ev) {
      var b = ev.target.closest("[data-dialog]");
      if (ev.target === dlg) { dlg.close(); return; }
      if (!b) return;
      dlg.close();
      if (b.getAttribute("data-dialog") === "ok") e.detail.issueRequest(true);
    };
    dlg.showModal();
    $("[data-dialog=cancel]", dlg).focus();
  });

  /* ---------- htmx glue ---------- */
  // Validation errors on boosted form posts come back as full pages with a
  // 4xx status; htmx ignores 4xx by default, which made failed uploads
  // look like nothing happened. Swap them in like any other page.
  document.addEventListener("htmx:beforeSwap", function (e) {
    var s = e.detail.xhr.status;
    if (e.detail.target === document.body && s >= 400 && s < 500) {
      e.detail.shouldSwap = true;
      e.detail.isError = false;
    }
  });
  document.addEventListener("htmx:responseError", function () {
    toast("Couldn't save that change. Try again.", { error: true });
  });
  document.addEventListener("htmx:sendError", function () {
    toast("Can't reach the server. Is rym-tracker running?", { error: true });
    $$("[data-busy-label]").forEach(function (b) { b.disabled = false; if (b.dataset.label) b.textContent = b.dataset.label; });
  });
  // Shift-, Ctrl- or Cmd-click on the listened button marks it without the date.
  document.addEventListener("htmx:configRequest", function (e) {
    var ev = e.detail.triggeringEvent;
    if (!ev || !(ev.shiftKey || ev.ctrlKey || ev.metaKey)) return;
    if (!e.detail.elt.classList.contains("check")) return;
    e.detail.path += (e.detail.path.indexOf("?") === -1 ? "?" : "&") + "undated=1";
  });
  document.addEventListener("htmx:load", function (e) {
    var el = e.detail.elt;
    if (el && el.classList && el.classList.contains("album") && el.hasAttribute("data-changed")) onAlbumChanged(el);
  });
  document.addEventListener("htmx:afterSettle", function (e) {
    if (e.detail.target === document.body) initPage();
  });

  /* ---------- album list ---------- */
  function list() { return $(".album-list[data-show]"); }
  function hiddenByFilter(row, show) {
    var listened = row.classList.contains("is-listened");
    var starred = row.classList.contains("is-starred");
    return (show === "todo" && listened) || (show === "listened" && !listened) || (show === "starred" && !starred);
  }
  function onAlbumChanged(row) {
    var l = list();
    var what = row.getAttribute("data-changed");
    row.classList.add("just-changed");
    if (l && hiddenByFilter(row, l.dataset.show)) {
      row.classList.add("will-hide");
      row.addEventListener("animationend", function done(ev) {
        if (ev.animationName !== "row-out") return;
        row.removeEventListener("animationend", done);
        row.classList.remove("just-changed", "will-hide");
        refreshList();
        focusNearest(row);
      });
      var btn = $(what === "starred" ? ".star-btn" : ".check", row);
      var title = row.getAttribute("data-title") || "Album";
      if (btn) toast(what === "starred" ? "Removed " + title + " from Starred" : "Marked " + title + " as listened", {
        action: { label: "Undo", run: function () { if (window.htmx) htmx.trigger(btn, "click"); } }
      });
    } else {
      setTimeout(function () { row.classList.remove("just-changed"); }, 400);
    }
    refreshList();
  }
  function focusNearest(row) {
    if (document.activeElement && document.activeElement !== document.body && !row.contains(document.activeElement)) return;
    var next = sibling(row, 1) || sibling(row, -1);
    if (next) { var c = $(".check", next); if (c) c.focus({ preventScroll: true }); }
  }
  function visible(row) { return row.offsetParent !== null; }
  function sibling(row, dir) {
    var n = row;
    while ((n = dir > 0 ? n.nextElementSibling : n.previousElementSibling)) {
      if (n.classList.contains("album") && !n.classList.contains("is-removed") && visible(n)) return n;
    }
    return null;
  }
  function refreshList() {
    var l = list(); if (!l) return;
    // A section heading stays only while some album under it is visible.
    $$(".album-section", l).forEach(function (h) {
      var any = false;
      for (var n = h.nextElementSibling; n && !n.classList.contains("album-section"); n = n.nextElementSibling) {
        if (visible(n)) { any = true; break; }
      }
      h.hidden = !any;
    });
    var n = $$(".album", l).filter(visible).length;
    var empty = $("#list-empty");
    if (empty) empty.hidden = n > 0;
  }
  function setParam(name, value, fallback) {
    var u = new URL(location.href);
    if (!value || value === fallback) u.searchParams.delete(name); else u.searchParams.set(name, value);
    history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    $$('.sort-form input[name="' + name + '"]').forEach(function (i) { i.value = value || ""; });
  }
  function setShow(show) {
    var l = list(); if (!l) return;
    l.dataset.show = show;
    $$(".segmented a[data-show]").forEach(function (a) { a.setAttribute("aria-current", a.dataset.show === show ? "true" : "false"); });
    setParam("show", show, "all");
    document.cookie = "show=" + show + "; path=/; max-age=31536000; samesite=lax";
    refreshList();
  }
  function applySearch(q) {
    var l = list(); if (!l) return;
    var tokens = q.toLowerCase().split(/\\s+/).filter(Boolean);
    $$(".album", l).forEach(function (row) {
      var hay = row.getAttribute("data-search") || "";
      row.hidden = !tokens.every(function (t) { return hay.indexOf(t) !== -1; });
    });
    setParam("q", q.trim(), "");
    refreshList();
  }

  /* ---------- upload ---------- */
  function titleFromFilename(name) {
    var s = name.replace(/\\.(csv|json)$/i, "").replace(/^rym_(album_charts|list)_/, "")
      .replace(/_\\d{4}-\\d{2}-\\d{2}_\\d{2}-\\d{2}-\\d{2}$/, "").replace(/[_-]/g, " ").replace(/\\s+/g, " ").trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function fmtSize(b) { return b < 1024 ? b + " B" : (b / 1024).toFixed(b < 10240 ? 1 : 0) + " KB"; }

  /* ---------- page init (initial load + every boosted navigation) ---------- */
  function initPage() {
    var u = new URL(location.href);
    if (u.searchParams.has("imported")) {
      u.searchParams.delete("imported"); u.searchParams.delete("skipped");
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    }
    refreshList();
    // Deep links like /lists/5#album-12 (from Starred / Stats) must land on
    // the row even when the remembered filter would hide it.
    var target = location.hash && document.getElementById(location.hash.slice(1));
    if (target && target.classList.contains("album")) {
      if (!visible(target)) setShow("all");
      target.scrollIntoView({ block: "center" });
      target.classList.add("is-flash");
    }
  }
  document.addEventListener("DOMContentLoaded", initPage);

  /* ---------- delegated events ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target;
    var trigger = t.closest(".menu-trigger");
    if (trigger) {
      e.preventDefault();
      var dd = trigger.parentElement.querySelector(".menu-dropdown");
      var open = !dd.classList.contains("is-open");
      closeMenus();
      if (open) {
        dd.classList.add("is-open");
        trigger.setAttribute("aria-expanded", "true");
        var first = dd.querySelector("a, button"); if (first) first.focus();
      }
      return;
    }
    if (!t.closest(".menu")) closeMenus();

    if (t.closest("#theme-toggle")) { setTheme(document.documentElement.dataset.theme !== "light"); return; }

    var seg = t.closest(".segmented a[data-show]");
    if (seg && list()) { e.preventDefault(); setShow(seg.dataset.show); return; }

    var dismiss = t.closest("[data-dismiss]");
    if (dismiss) { var f = dismiss.closest(".flash"); if (f) f.remove(); }
  });

  var searchTimer;
  document.addEventListener("input", function (e) {
    if (e.target.id === "album-search") {
      clearTimeout(searchTimer);
      var v = e.target.value;
      searchTimer = setTimeout(function () { applySearch(v); }, 60);
    }
  });

  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.matches(".sort-form select")) { t.form.requestSubmit(); return; }
    if (t.matches(".dropzone input[type=file]")) {
      var zone = t.closest(".dropzone");
      var file = t.files && t.files[0];
      zone.classList.toggle("has-file", !!file);
      if (file) {
        $(".dz-name", zone).textContent = file.name;
        $(".dz-size", zone).textContent = fmtSize(file.size);
        var title = $("#title");
        if (title) title.placeholder = /\\.json$/i.test(file.name)
          ? "Defaults to the list\\u2019s title on RYM"
          : "Defaults to \\u201c" + (titleFromFilename(file.name) || "Untitled") + "\\u201d";
      }
    }
  });

  ["dragenter", "dragover"].forEach(function (n) {
    document.addEventListener(n, function (e) { var z = e.target.closest && e.target.closest(".dropzone"); if (z) z.classList.add("is-dragover"); });
  });
  ["dragleave", "drop"].forEach(function (n) {
    document.addEventListener(n, function (e) { var z = e.target.closest && e.target.closest(".dropzone"); if (z) z.classList.remove("is-dragover"); });
  });

  document.addEventListener("submit", function (e) {
    var b = e.target.querySelector("[data-busy-label]");
    if (b && !e.defaultPrevented) {
      b.dataset.label = b.textContent;
      setTimeout(function () { b.disabled = true; b.textContent = b.getAttribute("data-busy-label"); }, 0);
    }
  });

  /* ---------- keyboard ---------- */
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      var open = $(".menu-dropdown.is-open");
      if (open) { closeMenus(); var tr = open.parentElement.querySelector(".menu-trigger"); if (tr) tr.focus(); return; }
      if (e.target.id === "album-search") { e.target.value = ""; applySearch(""); e.target.blur(); return; }
    }
    if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
    var l = list(); if (!l) return;

    if (e.key === "/") { var s = $("#album-search"); if (s) { e.preventDefault(); s.focus(); s.select(); } return; }

    var current = document.activeElement && document.activeElement.closest && document.activeElement.closest(".album");
    if (e.key === "j" || e.key === "k") {
      e.preventDefault();
      var target = current ? sibling(current, e.key === "j" ? 1 : -1)
        : $$(".album", l).filter(visible)[0];
      if (target) {
        var c = $(".check", target);
        if (c) { c.focus({ preventScroll: true }); target.scrollIntoView({ block: "nearest" }); }
      }
      return;
    }
    if (!current) return;
    if (e.key === "x" || e.key === "X") {
      e.preventDefault();
      var ck = $(".check", current);
      if (ck) ck.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: e.shiftKey }));
    }
    else if (e.key === "s") { e.preventDefault(); var st = $(".star-btn", current); if (st) st.click(); }
    else if (e.key === "o") { var a = $(".album-title", current); if (a) window.open(a.href, "_blank", "noopener"); }
  });
})();
`;
