// ==UserScript==
// @name         rym-tracker: export RYM list
// @namespace    https://github.com/wjkba/rym-tracker
// @version      1.0.0
// @description  Export a RateYourMusic user list (every page) as a JSON file you can import into rym-tracker.
// @author       wjkba
// @match        https://rateyourmusic.com/list/*/*
// @grant        none
// @downloadURL  https://github.com/wjkba/rym-tracker/raw/main/userscripts/rym-list-export.user.js
// @updateURL    https://github.com/wjkba/rym-tracker/raw/main/userscripts/rym-list-export.user.js
// ==/UserScript==

// Why a userscript: RYM sits behind Cloudflare, so a server-side scraper gets
// 403s. This runs in your own logged-in tab, and the extra pages it fetches
// are same-origin requests from that tab.
//
// What it does: adds an "Export for rym-tracker" button under the list title.
// Clicking it reads the list's page count, loads each page in turn (with a
// pause between requests so RYM isn't hammered) and downloads one JSON file
// with the list's title, author, intro and every entry.
//
// Format: see src/features/imports/list-json.ts in the rym-tracker repo.

(function () {
  "use strict";

  var FORMAT = "rym-tracker/list";
  var ORIGIN = "https://rateyourmusic.com";
  var PAGE_DELAY_MS = 1500;

  /** "/list/<user>/<slug>/[<page>/]" → { user, slug, page, base } or null. */
  function parseListPath(pathname) {
    var parts = pathname.split("/").filter(Boolean);
    if (parts[0] !== "list" || parts.length < 3) return null;
    var page = /^\d+$/.test(parts[3] || "") ? Number(parts[3]) : 1;
    return {
      user: decodeURIComponent(parts[1]),
      slug: decodeURIComponent(parts[2]),
      page: page,
      base: "/list/" + parts[1] + "/" + parts[2] + "/",
    };
  }

  function pageUrl(base, n) {
    return ORIGIN + base + (n > 1 ? n + "/" : "");
  }

  /**
   * Highest page number in the pager, 1 when there's no pager. Read from the
   * link targets: numbered lists label their pages with item ranges
   * ("199 - 50", "49 - 1") rather than page numbers.
   */
  function pageCount(doc, current) {
    var max = current || 1;
    doc.querySelectorAll("#nav_bottom a[href]").forEach(function (a) {
      var m = (a.getAttribute("href") || "").match(/^\/list\/[^/]+\/[^/]+\/(\d+)\/?$/);
      if (m && Number(m[1]) > max) max = Number(m[1]);
    });
    return max;
  }

  function absolute(href) {
    if (!href) return null;
    if (href.indexOf("//") === 0) return "https:" + href;
    if (href.charAt(0) === "/") return ORIGIN + href;
    return href;
  }

  /** Text of a RYM rich-text block, keeping line breaks, minus video embeds. */
  function richText(el) {
    if (!el) return null;
    var clone = el.cloneNode(true);
    clone.querySelectorAll(".youtube_container, script, style").forEach(function (n) { n.remove(); });
    clone.querySelectorAll("br").forEach(function (br) { br.replaceWith("\n"); });
    var text = clone.textContent
      .split("\n")
      .map(function (line) { return line.replace(/\s+/g, " ").trim(); })
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return text || null;
  }

  function cleanText(el) {
    if (!el) return "";
    var clone = el.cloneNode(true);
    clone.querySelectorAll(".list_mobile_number").forEach(function (n) { n.remove(); });
    return clone.textContent.replace(/\s+/g, " ").trim();
  }

  function listMeta(doc) {
    var h1 = doc.querySelector("h1");
    var header = h1 ? h1.parentElement : null;
    return {
      title: h1 ? h1.textContent.replace(/\s+/g, " ").trim() : null,
      author: header && header.querySelector("a.user") ? header.querySelector("a.user").textContent.trim() : null,
      // The intro is the rich-text block sitting directly in the header column.
      description: header ? richText(header.querySelector(":scope > .rendered_text")) : null,
    };
  }

  /**
   * Entries on one page. `state` carries the running position and the current
   * section heading across pages: { index, section, skipped }.
   */
  function parsePage(doc, state) {
    var items = [];
    doc.querySelectorAll("#user_list tr").forEach(function (tr) {
      if (tr.classList.contains("show-for-small-table-row")) return; // mobile copy of the note

      // Text-only entries usually act as headings ("**Amazing albums**").
      var generic = tr.querySelector("td.generic_item");
      if (generic) {
        var heading = cleanText(generic.querySelector(".generic_title"))
          .replace(/^[\s*=~#_\-–—•·:|]+|[\s*=~#_\-–—•·:|]+$/g, "");
        if (heading) state.section = heading;
        return;
      }

      var main = tr.querySelector("td.main_entry");
      if (!main) return; // ad rows

      var artistLink = main.querySelector("a.list_artist");
      var releaseLink = main.querySelector("a.list_album");
      if (!artistLink && !releaseLink) {
        state.skipped++; // films, labels, … nothing to listen to
        return;
      }

      state.index++;
      var numberCell = tr.querySelector("td.number");
      var number = numberCell ? parseInt(numberCell.textContent, 10) : NaN;

      var typeMatch = releaseLink && (releaseLink.getAttribute("href") || "").match(/^\/release\/([^/]+)\//);
      var dateMatch = (main.querySelector(".rel_date") || { textContent: "" }).textContent.match(/\(([^)]*)\)/);

      var img = tr.querySelector(".list_art img");
      var src = img ? img.getAttribute("data-src") || img.getAttribute("src") : null;
      if (src && src.indexOf("blank.png") !== -1) src = null;

      var note = main.querySelector(".hide-for-small-block .rendered_text") || main.querySelector(".rendered_text");

      items.push({
        position: number > 0 ? number : state.index,
        type: releaseLink ? (typeMatch ? typeMatch[1] : "album") : "artist",
        // Release entries keep all credited artists in the <h2>; artist entries
        // wrap the single link in <b>.
        artist: artistLink ? cleanText(artistLink.closest("h2") || artistLink) : "",
        title: releaseLink ? cleanText(releaseLink) : "",
        release_date: dateMatch && dateMatch[1].trim() ? dateMatch[1].trim() : null,
        url: absolute((releaseLink || artistLink).getAttribute("href")),
        image_url: absolute(src),
        comment: richText(note),
        section: state.section,
      });
    });
    return items;
  }

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  async function fetchPage(url) {
    var res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) throw new Error("RYM answered " + res.status + " for " + url);
    var doc = new DOMParser().parseFromString(await res.text(), "text/html");
    if (!doc.querySelector("#user_list")) {
      throw new Error("No list on " + url + ". RYM may be showing a captcha; open that page, solve it, then retry.");
    }
    return doc;
  }

  async function exportList(path, onProgress) {
    var pages = pageCount(document, path.page);
    var state = { index: 0, section: null, skipped: 0 };
    var items = [];
    for (var n = 1; n <= pages; n++) {
      onProgress(n, pages);
      var doc = n === path.page ? document : await fetchPage(pageUrl(path.base, n));
      items = items.concat(parsePage(doc, state));
      if (n < pages && n + 1 !== path.page) await wait(PAGE_DELAY_MS);
    }
    var meta = listMeta(document);
    return {
      data: {
        format: FORMAT,
        version: 1,
        url: ORIGIN + path.base,
        title: meta.title,
        author: meta.author || path.user,
        description: meta.description,
        exported_at: new Date().toISOString(),
        items: items,
      },
      skipped: state.skipped,
    };
  }

  function download(content, filename) {
    var blob = new Blob([content], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.hidden = true;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function addButton() {
    var path = parseListPath(location.pathname);
    var h1 = document.querySelector("h1");
    if (!path || !h1 || !document.querySelector("#user_list") || document.getElementById("rym-tracker-export")) return;

    var wrap = document.createElement("div");
    wrap.style.cssText = "margin:0.5em 0 1em;display:flex;align-items:center;gap:0.75em;flex-wrap:wrap";
    var btn = document.createElement("button");
    btn.id = "rym-tracker-export";
    btn.type = "button";
    btn.textContent = "Export for rym-tracker";
    btn.style.cssText = "padding:6px 12px;border:0;border-radius:6px;background:#7c5cff;color:#fff;font-weight:600;cursor:pointer";
    var status = document.createElement("span");
    status.style.cssText = "font-size:0.9em;color:var(--mono-6, #666)";
    wrap.append(btn, status);
    h1.after(wrap);

    btn.addEventListener("click", async function () {
      btn.disabled = true;
      try {
        var result = await exportList(path, function (n, total) {
          status.textContent = total > 1 ? "Reading page " + n + " of " + total + "…" : "Reading the list…";
        });
        var count = result.data.items.length;
        if (count === 0) {
          status.textContent = "Nothing to export: this list has no albums or artists.";
          return;
        }
        download(JSON.stringify(result.data, null, 2), "rym_list_" + path.user + "_" + path.slug + ".json");
        status.textContent = "Exported " + count + " entries" +
          (result.skipped ? " (skipped " + result.skipped + " that aren't music)" : "") + ".";
      } catch (err) {
        status.textContent = "Export failed: " + err.message;
      } finally {
        btn.disabled = false;
      }
    });
  }

  // Exposed for tests, which load this file outside a browser.
  if (typeof window === "undefined" && typeof module !== "undefined") {
    module.exports = { parseListPath: parseListPath, pageCount: pageCount, parsePage: parsePage, listMeta: listMeta };
    return;
  }

  addButton();
})();
