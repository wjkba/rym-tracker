<h1 align="center">rym-tracker</h1>

<p align="center">
  Work through <a href="https://rateyourmusic.com/charts/">RateYourMusic</a> charts and user lists one album at a time.<br>
  Self-hosted, single-user. Imports come from your own browser, so the server never scrapes RYM.
</p>

<p align="center">
  <img src="docs/chart.png" alt="A RYM chart in rym-tracker: progress bar, filters and the album list with listened and starred marks" width="860">
</p>

## Features

- **Charts and user lists.** Import any RYM chart, or any user list, including every page of it, the author's notes and its section headings.
- **Tick albums off as you listen.** One click, or the keyboard. Progress updates live.
- **Focus on what's left.** Filter by *To listen*, *Listened* or *Starred*. Your choice is remembered.
- **Find things fast.** Search by artist, title, genre, year or list note. Sort by rank, rating, votes, year or artist, or try *Hidden gems*: well-rated albums with few votes first.
- **Jump out to listen.** Each title links to RYM, and ▶ opens a YouTube search.
- **Star albums** to come back to, across your whole library.
- **Marks follow the album.** Tick an album in one chart and it's ticked in every chart and list that has it. Marks survive deleting a collection, so re-importing it brings them back.
- **Stats.** Completion by decade, your top genres, and what you've listened to recently.
- **Dark-first UI** with a light theme toggle. Works on a phone.

<p align="center">
  <img src="docs/library.png" alt="Library page with a list and a chart, cover mosaics and progress" width="600">
  &nbsp;
  <img src="docs/mobile.png" alt="A RYM user list on a phone, with section headings and the author's notes" width="195">
</p>

## Quick start

```bash
git clone https://github.com/wjkba/rym-tracker.git
cd rym-tracker
docker compose up -d --build
```

Open **http://localhost:7331**. Your data lives in `./data/`. Delete that folder to start over.

## Importing charts and lists

RYM sits behind Cloudflare, so the app can't fetch anything from it. Userscripts export from your own browser instead. Install [Violentmonkey](https://violentmonkey.github.io/) or [Tampermonkey](https://www.tampermonkey.net/) first.

### Charts

1. Install [dbeley's chart export script](https://github.com/dbeley/rym-userscripts/raw/main/download-album-charts.user.js).
2. Open any chart on RYM and click **Download CSV**.
3. In rym-tracker, click **Import** and drop the `.csv` file in.

### User lists

1. Install the [rym-tracker list export script](https://github.com/wjkba/rym-tracker/raw/main/userscripts/rym-list-export.user.js) from this repo.
2. Open any list, e.g. `https://rateyourmusic.com/list/<user>/<list>/`, and click **Export for rym-tracker** under the title.
   The script reads every page of the list, pausing between pages, and downloads one `.json` file.
3. In rym-tracker, click **Import** and drop the `.json` file in.

<p align="center">
  <img src="docs/list.png" alt="A RYM user list in rym-tracker, with the author's description, a section heading and per-album notes" width="860">
</p>

What a list import includes:

- **Albums, EPs, singles and other releases, plus artist entries.** Films and other non-music entries are skipped.
- **The author's note on each entry.** Long notes show two lines and expand when clicked.
- **Section headings.** Text-only entries such as "Amazing albums" become dividers in list order.
- **The list's own numbering**, including countdown lists.

RYM list pages don't show genres or ratings, so lists have no Genre or Rating columns and sort by list order, year or artist.

The app works out whether a file is a chart or a list from its contents. Each import creates a new chart or list, and duplicate rows within a file are skipped.

## Keyboard

| Key | Action |
| --- | --- |
| <kbd>j</kbd> / <kbd>k</kbd> | Move down / up the list |
| <kbd>x</kbd> | Mark as listened (again to undo) |
| <kbd>Shift</kbd>+<kbd>x</kbd> | Mark as listened without recording the date (or Shift-click the button) |
| <kbd>s</kbd> | Star |
| <kbd>o</kbd> | Open on RateYourMusic |
| <kbd>/</kbd> | Search |

## Configuration

| Variable | Default | |
| --- | --- | --- |
| `PORT` | `7331` | HTTP port |
| `DB_PATH` | `./data/rym-tracker.db` | SQLite file. In Docker it resolves under `/app`, so it must stay inside the `./data` volume. |

## Upgrading from rym-charts

This project used to be called rym-charts. Your existing data carries over:

1. Back up `./data/`.
2. Run `docker compose down` in the old checkout. The Compose service was renamed, so the old container would otherwise keep port 7331.
3. Pull, then `docker compose up -d --build`.

The app keeps using `data/rym-charts.db` if that's the only database it finds. On first start it upgrades the file so charts sit alongside lists. Listened and starred marks are kept. Old `/charts/<id>` links keep working.

## Development

Requires [Bun](https://bun.sh) 1.1+.

```bash
bun install
bun run dev    # http://localhost:7331, reloads on change
bun test
```

Built with Bun, [Hono](https://hono.dev/), [HTMX](https://htmx.org/) and SQLite. Pages are rendered on the server, with no client framework and no build step.

```
src/
  features/collections/  charts and lists: schema, SQLite queries, migrations
  features/imports/      chart CSV and list JSON parsers
  features/stats/        library-wide aggregations
  shared/views/          server-rendered pages, CSS and the small client script
userscripts/             the RYM list export script
```

<details>
<summary><b>Why userscripts instead of a scraper?</b></summary>
<br>

RateYourMusic put Cloudflare in front of the site in mid-2024. Plain HTTP requests now get 403s, and a working scraper needs TLS fingerprint spoofing, residential proxies and a paid captcha solver. The author of the most-starred scraper ([dbeley/rymscraper](https://github.com/dbeley/rymscraper)) archived it and recommends userscripts instead.

The userscripts run inside your normal, logged-in browser session. Cloudflare sees a regular visitor, and your IP stays off RYM's block list. The list script loads a list's other pages from that same tab, one at a time with a 1.5-second pause, so a 20-page list takes about 30 seconds. If RYM shows a captcha partway through, the script stops and says which page to open and solve.

The chart parser handles everything the real chart exports contain: multi-line quoted fields, `N/A` values, vote shorthand like `1.2k`, three date formats and UTF-8 throughout.

</details>

## License

[AGPL-3.0](LICENSE). If you run a modified version as a network service, you have to make its source available to the people using it.
