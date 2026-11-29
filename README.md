<h1 align="center">rym-charts</h1>

<p align="center">
  Work through <a href="https://rateyourmusic.com/charts/">RateYourMusic charts</a> one album at a time.<br>
  Self-hosted, single-user, no scraping.
</p>

<p align="center">
  <img src="docs/chart.png" alt="A chart in rym-charts: progress bar, filters and the album list with listened marks" width="860">
</p>

## Features

- **Tick albums off as you listen.** One click, or the keyboard. Progress updates live.
- **Focus on what's left.** Filter by *To listen*, *Listened* or *Starred*. Your choice is remembered.
- **Find things fast.** Search by artist, title, genre or year, and sort by rank, rating, votes, year or artist.
- **Jump out to listen.** Each title links to RYM search, and ▶ opens a YouTube search.
- **Star albums** to come back to, across all charts.
- **Stats.** Completion by decade, your top genres, and what you've listened to recently.
- **Dark-first UI** with a light theme toggle. Works on a phone.

<p align="center">
  <img src="docs/charts.png" alt="Charts overview with cover mosaics and progress" width="600">
  &nbsp;
  <img src="docs/mobile.png" alt="Chart page on a phone" width="195">
</p>

## Quick start

```bash
git clone https://github.com/wjkba/rym-charts.git
cd rym-charts
docker compose up -d --build
```

Open **http://localhost:7331**. Data lives in `./data/rym-charts.db`. Delete that folder to start over.

## Getting a chart CSV

RYM sits behind Cloudflare, so the app doesn't scrape. A userscript exports the chart from your own browser instead:

1. Install [Violentmonkey](https://violentmonkey.github.io/) or [Tampermonkey](https://www.tampermonkey.net/).
2. Install [dbeley's chart export script](https://github.com/dbeley/rym-userscripts/raw/main/download-album-charts.user.js).
3. Open any chart on RYM and click **Download CSV**.
4. In rym-charts, click **Upload** and drop the file in.

Re-uploading the same file is safe: duplicate rows are skipped.

## Keyboard

| Key | Action |
| --- | --- |
| <kbd>j</kbd> / <kbd>k</kbd> | Move down / up the list |
| <kbd>x</kbd> | Mark as listened (again to undo) |
| <kbd>s</kbd> | Star |
| <kbd>o</kbd> | Open on RateYourMusic |
| <kbd>/</kbd> | Search |

## Configuration

| Variable | Default | |
| --- | --- | --- |
| `PORT` | `7331` | HTTP port |
| `DB_PATH` | `/app/data/rym-charts.db` | SQLite file (must match the volume mount) |

## Development

Requires [Bun](https://bun.sh) 1.1+.

```bash
bun install
bun run dev    # http://localhost:7331, reloads on change
bun test
```

Built with Bun, [Hono](https://hono.dev/), [HTMX](https://htmx.org/) and SQLite. Pages are rendered on the server, with no client framework and no build step.

<details>
<summary><b>Why a userscript instead of a scraper?</b></summary>
<br>

RateYourMusic put Cloudflare in front of the site in mid-2024. Plain HTTP requests now get 403s, and a working scraper needs TLS fingerprint spoofing, residential proxies and a paid captcha solver. The author of the most-starred scraper ([dbeley/rymscraper](https://github.com/dbeley/rymscraper)) archived it and recommends userscripts instead.

The userscript runs inside your normal, logged-in browser session. Cloudflare sees a regular visitor, your IP stays off RYM's block list, and you get the full chart metadata in one CSV. The parser handles everything the real exports contain: multi-line quoted fields, `N/A` values, vote shorthand like `1.2k`, three date formats and UTF-8 throughout.

</details>
