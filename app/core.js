/* ETS Community Map: core.js
   The map, its places, groups, cards, search, categories, share links and settings.
   Everything specific to one site comes from the data/ folder; nothing about a place is written here.

   Plain-language guide to this file:
     1. Small helpers (reading files, CSV, wording)
     2. Loading the site's data (and an event folder, if the link asks for one)
     3. Look: theme color, fonts, Day / Night, badge
     4. The map and its background styles
     5. Markers and groups
     6. The card (bottom sheet on phones, side panel on bigger screens)
     7. Controls: search, categories, map style, more menu, about, share
     8. Start-up
*/
(function () {
  "use strict";

  /* ---------- 1. Small helpers ---------- */
  const Q = new URLSearchParams(location.search);
  const EMBED = Q.get("embed") === "1";
  const STILL = Q.get("still") === "1";      // a picture of the map for another page: no controls, no cards, no touching
  const SAFE = Q.get("safe") === "1";
  const DEBUG = Q.get("debug") === "1";
  // ?draft=1 is the editor's Preview: unpublished changes are read from this browser instead of the website
  const DRAFT = Q.get("draft") === "1";
  // Everything this map keeps in the browser is labeled with its own folder, because every map on the same
  // GitHub account (luri-den.github.io/ETS/, /TESTBED/ …) shares one browser storage.
  const SCOPE = location.pathname.replace(/[^/]*$/, "");
  const KEY = k => "ets:" + SCOPE + ":" + k;
  const draftText = path => { try { return localStorage.getItem(KEY("draft:" + path)); } catch (e) { return null; } };
  // the editor holding unpublished pictures: the window that opened the Preview, or the page this one sits in
  // (the website's map block is a frame inside the website, which is a frame inside the editor)
  const findEditor = () => { let w = window; for (let i = 0; i < 4 && w; i++) { try { if (w.ETSEditor) return w.ETSEditor; if (w.opener && w.opener.ETSEditor) return w.opener.ETSEditor; } catch (e) {} if (w.parent === w) break; w = w.parent; } return null; };
  const draftMedia = file => { try { const ed = findEditor(); return ed && ed.pendingUrl ? ed.pendingUrl(file) : ""; } catch (e) { return ""; } };
  const REDUCED = SAFE || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = id => document.getElementById(id);
  const problems = [];
  const warn = msg => { problems.push(msg); if (DEBUG) showDebug(); console.warn("[ETS] " + msg); };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function yes(v, def) {
    if (v == null || v === "") return !!def;
    return /^(yes|y|true|1|on)$/i.test(String(v).trim());
  }
  const store = {
    get(k, d) { try { const v = localStorage.getItem(KEY(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(KEY(k), JSON.stringify(v)); } catch (e) { /* storage blocked: fine */ } }
  };

  // CSV reader: handles quotes, commas and line breaks inside quotes. Returns a list of rows keyed by column name.
  function parseCSV(text) {
    text = String(text || "").replace(/^﻿/, "");
    const rows = []; let row = [], field = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field); rows.push(row); row = []; field = "";
      } else field += c;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    const head = (rows.shift() || []).map(h => h.trim());
    return rows.filter(r => r.some(v => String(v).trim() !== "")).map(r => {
      const o = {}; head.forEach((h, i) => { if (h) o[h] = (r[i] == null ? "" : String(r[i])).trim(); }); return o;
    });
  }

  // Where files come from. With ?sample=demo the sample pack is used; with ?event=name, that event's changed files.
  const SAMPLE = (Q.get("sample") || "").replace(/[^a-z0-9_-]/gi, "");
  const BASE = SAMPLE ? "samples/" + SAMPLE + "/" : "";
  let EVENT = null; // { name, overrides: [] }
  function dataUrl(file) {
    if (EVENT && EVENT.overrides.includes(file)) return BASE + "events/" + EVENT.name + "/data/" + file;
    return BASE + "data/" + file;
  }
  function mediaUrl(file) {
    if (!file) return "";
    if (/^(https?:)?\/\//i.test(file) || file.startsWith("data:") || file.startsWith("blob:")) return file;
    if (DRAFT) { const d = draftMedia(file); if (d) return d; }
    if (EVENT && EVENT.media && EVENT.media.has(file)) return BASE + "events/" + EVENT.name + "/media/" + file;
    return BASE + "media/" + file;
  }
  async function getText(url) {
    if (DRAFT) { const d = draftText(url); if (d != null) return d; }
    try {
      const r = await fetch(url, { cache: "no-cache" });
      if (!r.ok) { if (r.status !== 404) warn(url + " could not be read (" + r.status + ")."); return null; }
      return await r.text();
    } catch (e) { warn(url + " could not be read: " + e.message); return null; }
  }
  async function getCSV(file) {
    const t = await getText(dataUrl(file));
    if (t == null) { warn("data/" + file + " is missing. The map carries on without it."); return []; }
    try { return parseCSV(t); } catch (e) { warn("data/" + file + " has a problem and was skipped: " + e.message); return []; }
  }
  async function getJSON(file, prefix) {
    const t = await getText(prefix != null ? prefix + file : dataUrl(file));
    if (t == null) return null;
    try { return JSON.parse(t); } catch (e) { warn(file + " is not valid and was skipped: " + e.message); return null; }
  }

  // Every phrase a visitor reads. Any of them can be reworded in site.csv as LABEL.<key>.
  const WORDS = {
    search: "Search places and events", noResults: "Nothing matches that search.",
    openMaps: "Open in Maps", website: "Website", call: "Call", share: "Share", close: "Close",
    includes: "Includes {n} places", includesOne: "Includes 1 place", partOf: "Part of", alsoKnown: "Also known as",
    source: "Source", credit: "Photo", all: "All", categories: "Categories", mapStyle: "Map Style",
    standard: "Standard", topo: "Topographic", aerial: "Aerial", dayMode: "Switch to Day Mode", nightMode: "Switch to Night Mode",
    linkCopied: "Link copied", more: "More", shareMap: "Share This Map", openFull: "Open Full Map",
    emptyTitle: "This map is ready to be set up", emptyText: "Open the editor to choose your area and add your first places.",
    since: "Since {y}", listen: "Listen", watch: "Watch", transcript: "Transcript", group: "Group",
    photoSpot: "Photo Spot", story: "Story", storiesSpots: "Stories & Photo Spots", whatsHere: "What's Here", alsoShow: "Also show", about: "About", usOnly: "Only available for places in the United States",
    hours: "Hours", address: "Address", home: "Back to Start View", exitEvent: "Back to Main Map", exitShort: "Exit", seeMore: "See More", eventMap: "Event Map",
    memory: "Do you have a memory of this place? Share it", happening: "Happening", tour: "Tour", trail: "Trail", placeList: "List of Places", skipList: "Skip to the List of Places", series: "Series: {name}", ofN: "{n} of {total}", legend: "Legend", stepInside: "Step Inside", inside: "Inside",
    tags: "Tags", tagsAll: "Show All", tagNone: "Nothing has those tags.", tagNoneAll: "Nothing has all of those tags.", tagShowing: "Showing {n} tagged {tags}", tagWord: "Tag", tagCount: "{n} places", tagCountOne: "1 place", tagMatchAll: "Has every checked tag", tagMatchAny: "Has any checked tag",
    whichOne: "Which One?", showAll: "Show All {n} on the Map", matchesFor: "{n} Matches for \u201c{q}\u201d", inCategory: "Category \u00b7 {n} places",
    saveOffline: "Save for Offline Use", photoOf: "Photo {n} of {total}", prev: "Previous", next: "Next", zoomIn: "Zoom In", zoomOut: "Zoom Out"
  };
  let SITE = {};
  const L = (k, vars) => {
    let s = SITE["LABEL." + k] || WORDS[k] || k;
    if (vars) Object.keys(vars).forEach(v => { s = s.split("{" + v + "}").join(vars[v]); });
    return s;
  };

  /* ---------- 2. Loading the site's data ---------- */
  const DATA = { items: [], byId: new Map(), cats: new Map(), tags: new Map(), media: new Map(), map: null, icons: { icons: {}, shapes: {} }, happenings: [], routes: [] };

  let LATER = Promise.resolve([[], null]);
  async function loadLater() {
    const [haps, routes] = await LATER;
    DATA.happenings = haps || [];
    DATA.routes = (routes && Array.isArray(routes.features)) ? routes.features.filter(f => f && f.properties && f.properties.ID) : [];
    if (EVENT && EVENT.kind === "interior") {     // the main map's happenings and tours stay outside unless the folder has its own
      if (!EVENT.overrides.includes("happenings.csv")) DATA.happenings = [];
      if (!EVENT.overrides.includes("routes.geojson")) DATA.routes = [];
    }
  }
  async function loadAll() {
    const ev = (Q.get("event") || "").replace(/[^a-z0-9_-]/gi, "");
    if (ev) {
      const ej = await getJSON("event.json", BASE + "events/" + ev + "/");
      if (ej) EVENT = { name: ev, overrides: ej.overrides || [], title: ej.title || ev, kind: ej.kind || "event", media: new Set() };
      else warn("The event \"" + ev + "\" wasn't found, so the main map is shown.");
    }
    const siteRows = await getCSV("site.csv");
    SITE = {};
    siteRows.forEach(r => { if (r.KEY) SITE[r.KEY.trim()] = r.VALUE || ""; });
    if (EVENT && EVENT.overrides.includes("site.csv")) {          // an event's site.csv only lists what changes
      const main = parseCSV(await getText(BASE + "data/site.csv") || "");
      const merged = {}; main.forEach(r => { if (r.KEY) merged[r.KEY.trim()] = r.VALUE || ""; });
      SITE = Object.assign(merged, SITE);
    }
    // What the first screen needs is waited for; happenings and tours are fetched alongside but only waited for
    // after the map and its markers are up.
    LATER = Promise.all([getCSV("happenings.csv"), getJSON("routes.geojson")]);
    const [items, cats, media, map, icons, tagText] = await Promise.all([
      getCSV("items.csv"), getCSV("categories.csv"), getCSV("media.csv"), getJSON("map.json"), getJSON("icons.json"),
      getText(dataUrl("tags.csv"))         // tag names; quietly optional, since older maps don't have the file
    ]);
    if (tagText) { try { parseCSV(tagText).forEach(t => { if (t.CODE) DATA.tags.set(t.CODE.trim(), t); }); } catch (e) { warn("data/tags.csv has a problem and was skipped: " + e.message); } }
    if (EVENT && EVENT.kind === "interior" && !EVENT.overrides.includes("passport.csv")) SITE.PASSPORT = "no";   // inside a building: the main map's passport stays outside
    if (EVENT) media.forEach(m => m.FILE && EVENT.media.add(m.FILE));
    DATA.map = map || { outline: null, overlays: [], backdrop: null };
    DATA.icons = icons || { icons: {}, shapes: {} };
    if (window.ETSSvg) window.ETSSvg.cleanIcons(DATA.icons);      // keep only what an icon drawing needs
    cats.forEach(c => { if (c.CODE) DATA.cats.set(c.CODE, c); });
    media.forEach(m => {
      if (!m.ITEM_ID) return;
      if (!DATA.media.has(m.ITEM_ID)) DATA.media.set(m.ITEM_ID, []);
      DATA.media.get(m.ITEM_ID).push(m);
    });
    DATA.media.forEach(list => list.sort((a, b) => (+a.ORDER || 999) - (+b.ORDER || 999)));
    items.forEach(it => {
      const lat = parseFloat(it.LAT), lng = parseFloat(it.LONG);
      if (!it.ID) return;
      if (DATA.byId.has(it.ID)) { warn("Two items share the ID " + it.ID + ". Only the first is shown."); return; }
      it.lat = lat; it.lng = lng; it.hasPos = isFinite(lat) && isFinite(lng);
      it.kind = (it.KIND || "place").toLowerCase();
      it.members = [];
      it.tagList = String(it.TAGS || "").split("|").map(s => s.trim()).filter(Boolean);
      DATA.items.push(it); DATA.byId.set(it.ID, it);
    });
    DATA.items.forEach(it => {
      if (it.PART_OF) {
        const g = DATA.byId.get(it.PART_OF);
        if (g && g !== it && !g.PART_OF) g.members.push(it);
        else { warn(it.ID + " is part of " + it.PART_OF + ", which doesn't exist or is itself in a group. Shown on its own."); it.PART_OF = ""; }
      }
      if (it.CATEGORY && !DATA.cats.has(it.CATEGORY)) warn(it.ID + " uses category " + it.CATEGORY + ", which isn't in categories.csv.");
    });
    // a group counts as having its members' tags, so a tag filter still finds the group marker
    DATA.items.forEach(it => { it.allTags = new Set(it.tagList.concat(...it.members.map(m => m.tagList))); });
  }

  /* ---------- 3. Look: theme color, fonts, Day / Night, badge ---------- */
  function hexToRgb(h) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(h || "").trim());
    if (!m) return null;
    let s = m[1]; if (s.length === 3) s = s.split("").map(c => c + c).join("");
    return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16));
  }
  const luminance = rgb => { const a = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
  const mix = (rgb, to, t) => rgb.map((v, i) => Math.round(v + (to[i] - v) * t));
  const rgbStr = rgb => "rgb(" + rgb.join(",") + ")";

  const FONTS = {
    "": "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    book: "Georgia, 'Times New Roman', serif", serif: "Georgia, 'Times New Roman', serif",
    rounded: "ui-rounded, 'SF Pro Rounded', system-ui, sans-serif", mono: "ui-monospace, 'SF Mono', Menlo, monospace"
  };
  const fontFor = v => FONTS[String(v || "").toLowerCase()] || (v ? "'" + v.replace(/'/g, "") + "', system-ui, sans-serif" : FONTS[""]);

  function applyLook() {
    const root = document.documentElement.style;
    const accent = hexToRgb(SITE.BAR_COLOR) || [11, 122, 117];
    const night = mix(accent, [255, 255, 255], 0.35);
    root.setProperty("--accent-day", rgbStr(accent));
    root.setProperty("--accent-night", rgbStr(night));
    root.setProperty("--on-accent-day", luminance(accent) > 0.45 ? "#14181B" : "#FFFFFF");
    root.setProperty("--on-accent-night", luminance(night) > 0.45 ? "#0B1A1A" : "#FFFFFF");
    root.setProperty("--font-body", fontFor(SITE.FONT_BODY));
    root.setProperty("--font-head", fontFor(SITE.FONT_HEAD || SITE.FONT_BODY));
    const place = (SITE.PLACE || "").trim();
    const fill = s => String(s || "").split("{PLACE}").join(place).trim();
    document.title = fill(SITE.TAB_TITLE) || place || "Map";
    const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = rgbStr(accent);
    if (EMBED) document.body.classList.add("embed");
    if (STILL) document.body.classList.add("still");
    if (REDUCED) document.body.classList.add("reduced");
    const tone = String(SITE.MAP_TONE || "").toLowerCase();             // Warm or Muted street map (the street map only)
    if (!SAFE && (tone === "warm" || tone === "muted")) document.body.dataset.tone = tone;
    if (String(SITE.BAR_STYLE || "").toLowerCase() === "bar") document.body.classList.add("square");   // squarer corners on the bar and buttons
    if (String(SITE.LAYOUT_STYLE || "").toLowerCase() === "band") document.body.classList.add("band");  // a solid colored top band
    const pct = k => { const v = parseFloat(SITE[k]); return v > 20 && v <= 100 ? v : 0; };
    if (pct("SEARCH_WIDTH")) root.setProperty("--search-w", pct("SEARCH_WIDTH") + "%");
    if (pct("SEARCH_WIDTH_PHONE")) root.setProperty("--search-w-phone", pct("SEARCH_WIDTH_PHONE") + "%");
    if (DATA.map.backdrop) document.body.classList.add("has-backdrop");
  }

  // Day / Night: the visitor's own choice is remembered; otherwise it follows the phone's setting.
  let NIGHT = false;
  function initTheme() {
    const saved = store.get("theme", null), asked = Q.get("theme");       // ?theme=day or night: this view only (the website's map picture)
    NIGHT = asked === "day" || asked === "night" ? asked === "night" : saved ? saved === "night" : matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = NIGHT ? "night" : "day";
  }
  function setNight(on) {
    NIGHT = on; store.set("theme", on ? "night" : "day");
    document.documentElement.dataset.theme = on ? "night" : "day";
    renderControls(); setBaseStyle(STYLE_MODE, true); syncTone();
  }
  // Map Tone only colors the standard street map in Day Mode
  function syncTone() { document.body.classList.toggle("tone-on", STYLE_MODE === "standard" && !NIGHT && !!document.body.dataset.tone); }

  // The badge at the start of the search bar: an uploaded logo, initials, an icon, or the area's own outline.
  function outlineRings() {
    const o = DATA.map && DATA.map.outline;
    if (!o) return [];
    const feats = o.type === "FeatureCollection" ? o.features : o.type === "Feature" ? [o] : [{ geometry: o }];
    const rings = [];
    feats.forEach(f => {
      const g = f && f.geometry; if (!g) return;
      if (g.type === "Polygon") rings.push(g.coordinates[0]);
      if (g.type === "MultiPolygon") g.coordinates.forEach(p => rings.push(p[0]));
      if (g.type === "LineString") rings.push(g.coordinates);
    });
    return rings.filter(r => r && r.length > 2);
  }
  function outlineSvgPath(size) {
    const rings = outlineRings(); if (!rings.length) return "";
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let latSum = 0, n = 0; rings.forEach(r => r.forEach(p => { latSum += p[1]; n++; }));
    const k = Math.cos((latSum / n) * Math.PI / 180);
    const proj = ([x, y]) => [x * k, -y];                              // keeps the shape from looking stretched
    rings.forEach(r => r.forEach(p => { const [x, y] = proj(p); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }));
    const pad = size * 0.08, s = (size - pad * 2) / Math.max(maxX - minX, maxY - minY || 1e-9);
    const ox = (size - (maxX - minX) * s) / 2, oy = (size - (maxY - minY) * s) / 2;
    return rings.map(r => {
      const step = Math.max(1, Math.floor(r.length / 160));            // trims fine detail that can't be seen at badge size
      const pts = r.filter((_, i) => i % step === 0).map(p => { const [x, y] = proj(p); return ((x - minX) * s + ox).toFixed(1) + " " + ((y - minY) * s + oy).toFixed(1); });
      return "M" + pts.join("L") + "Z";
    }).join("");
  }
  function iconDataUrl(key, size) {
    const ic = DATA.icons.icons[key]; if (!ic) return "";
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + (size || 120) + '" height="' + (size || 120) + '" viewBox="' + esc(ic.vb || "0 0 60 60") + '">' + (ic.art || "") + "</svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  // The browser tab's icon: the same as the badge (the area's outline unless a logo or icon is picked)
  function setTabIcon() {
    const kind = (SITE.BADGE || "").toLowerCase(); let href = "";
    if (kind === "logo" && SITE.BADGE_LOGO) href = mediaUrl(SITE.BADGE_LOGO);
    else if (kind === "icon" && DATA.icons.icons[SITE.BADGE_ICON]) href = iconDataUrl(SITE.BADGE_ICON, 64);
    else { const p = outlineSvgPath(64); if (p) href = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="' + p + '" fill="' + (/^#[0-9a-f]{3,8}$/i.test(SITE.BAR_COLOR || "") ? SITE.BAR_COLOR : "#0B7A75") + '"/></svg>'); }
    if (!href) return;
    let l = document.querySelector('link[rel~="icon"]'); if (!l) { l = document.createElement("link"); l.rel = "icon"; document.head.appendChild(l); }
    l.href = href;
  }
  function badgeHtml() {
    const kind = (SITE.BADGE || "").toLowerCase();
    const place = (SITE.PLACE || "").trim();
    const initials = (SITE.BADGE_TEXT || place.split(/[\s,]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("")).slice(0, 2).toUpperCase();
    if (kind === "logo" && SITE.BADGE_LOGO) return '<img src="' + esc(mediaUrl(SITE.BADGE_LOGO)) + '" alt="">';
    if (kind === "icon" && DATA.icons.icons[SITE.BADGE_ICON]) return '<img src="' + iconDataUrl(SITE.BADGE_ICON, 48) + '" alt="">';
    const path = (kind === "shape" || !kind) ? outlineSvgPath(48) : "";
    if (path) {
      const st = (SITE.BADGE_STYLE || "filled").toLowerCase();
      const attrs = st === "outline" ? 'fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"'
        : st === "line" ? 'fill="none" stroke="currentColor" stroke-width="3.5" stroke-dasharray="1 5" stroke-linecap="round" stroke-linejoin="round"'
        : 'fill="currentColor"';
      return '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="' + path + '" ' + attrs + "></path></svg>";
    }
    if (initials) return '<span class="badge-text">' + esc(initials) + "</span>";
    return '<svg viewBox="0 0 24 24" aria-hidden="true" class="badge-pin"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"></path><circle cx="12" cy="9.5" r="2.5"></circle></svg>';
  }

  /* ---------- 4. The map and its background styles ---------- */
  let map = null, MAP_LOADED = false;
  let STYLE_READY = false;   // the background style has arrived, so layers can be added (the map's own isStyleLoaded() stays false while tiles load)
  let STYLE_MODE = store.get("mapstyle", "standard");
  const IN_US = () => { const c = map ? map.getCenter() : null; return !!c && c.lat > 17 && c.lat < 72 && c.lng > -180 && c.lng < -64; };

  function rasterStyle(sources) {
    const st = { version: 8, sources: {}, layers: [] };
    sources.forEach((s, i) => {
      st.sources["base" + i] = { type: "raster", tiles: [s.url], tileSize: 256, maxzoom: s.maxzoom || 19, attribution: s.credit || "" };
      st.layers.push({ id: "base" + i, type: "raster", source: "base" + i, minzoom: s.minzoom || 0 });
    });
    return st;
  }
  const USGS = n => "https://basemap.nationalmap.gov/arcgis/rest/services/" + n + "/MapServer/tile/{z}/{y}/{x}";
  const USGS_CREDIT = "U.S. Geological Survey, National Geospatial Program";
  function styleFor(mode) {
    const bd = DATA.map && DATA.map.backdrop;
    if (bd) return { version: 8, sources: {}, layers: [{ id: "ets-bg", type: "background", paint: { "background-color": bd.background || "#FFFFFF" } }] };   // an indoor plan: no street tiles at all
    if (mode === "topo") return rasterStyle([{ url: USGS("USGSTopo"), maxzoom: 16, credit: USGS_CREDIT }]);
    if (mode === "aerial") {
      const src = [{ url: USGS("USGSImageryOnly"), maxzoom: 16, credit: USGS_CREDIT }];
      if (SITE.LOCAL_IMAGERY_URL) src.push({ url: SITE.LOCAL_IMAGERY_URL, minzoom: +SITE.LOCAL_IMAGERY_MINZOOM || 13, maxzoom: 20, credit: SITE.LOCAL_IMAGERY_CREDIT || "" });
      return rasterStyle(src);
    }
    return "https://tiles.openfreemap.org/styles/" + (NIGHT ? "dark" : "liberty");
  }
  let currentStyleKey = "";
  function setBaseStyle(mode, force) {
    STYLE_MODE = mode;
    const key = mode + (mode === "standard" ? (NIGHT ? "-n" : "-d") : "");
    if (!map || key === currentStyleKey) return;
    currentStyleKey = key;
    STYLE_READY = false;
    map.setStyle(styleFor(mode), { diff: false });
    syncTone();
  }

  const STYLE_HOOKS = [];
  function addOverlayLayers() {           // runs every time the background style changes
    if (!map) return;
    STYLE_HOOKS.forEach(f => { try { f(map); } catch (e) { warn(e.message); } });
    const o = DATA.map && DATA.map.outline;
    if (o && !map.getSource("ets-outline")) {
      try {
        map.addSource("ets-outline", { type: "geojson", data: o });
        const p = (o.features && o.features[0] && o.features[0].properties) || o.properties || {};
        const dash = String(p["stroke-dasharray"] || "").toLowerCase();
        const paint = { "line-color": p.stroke || cssVar("--accent"), "line-width": Math.min(+p["stroke-width"] || 3, 10), "line-opacity": 0.85 };
        if (dash === "dotted") paint["line-dasharray"] = [0.1, 2];
        else if (dash === "dashed") paint["line-dasharray"] = [3, 2];
        map.addLayer({ id: "ets-outline", type: "line", source: "ets-outline", paint, layout: { "line-cap": dash === "dotted" ? "round" : "butt", "line-join": "round" } });
      } catch (e) { warn("The area outline couldn't be drawn: " + e.message); }
    }
    if (!map.getSource("ets-group-lines")) {
      map.addSource("ets-group-lines", { type: "geojson", data: groupLinesData() });
      map.addLayer({ id: "ets-group-lines", type: "line", source: "ets-group-lines",
        paint: { "line-color": ["get", "color"], "line-width": 1.6, "line-opacity": 0.8, "line-dasharray": [2, 2] } });
    }
  }
  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#0B7A75"; }

  function startView() {
    const lat = parseFloat(SITE.CENTER_LAT), lng = parseFloat(SITE.CENTER_LNG), z = parseFloat(SITE.ZOOM);
    const view = { center: [0, 20], zoom: 1.4 };
    if (isFinite(lat) && isFinite(lng)) { view.center = [lng, lat]; view.zoom = isFinite(z) ? z : 13; }
    return view;
  }
  function boundsOf(points) {
    if (!points.length) return null;
    let w = 180, s = 90, e = -180, n = -90;
    points.forEach(([x, y]) => { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); });
    return [[w, s], [e, n]];
  }

  function makeMap() {
    if (!window.maplibregl) {
      warn("The map library didn't load (no connection, or it was blocked). Places are still listed in search.");
      document.body.classList.add("no-map");
      return;
    }
    const v = startView();
    const W = parseFloat(SITE.BOUNDS_WEST), S = parseFloat(SITE.BOUNDS_SOUTH), E = parseFloat(SITE.BOUNDS_EAST), N = parseFloat(SITE.BOUNDS_NORTH);
    const opts = {
      container: "map", style: styleFor(STYLE_MODE === "standard" ? "standard" : STYLE_MODE), center: v.center, zoom: v.zoom,
      attributionControl: { compact: true }, cooperativeGestures: EMBED, interactive: !STILL, dragRotate: false, pitchWithRotate: false
    };
    currentStyleKey = STYLE_MODE + (STYLE_MODE === "standard" ? (NIGHT ? "-n" : "-d") : "");
    if ([W, S, E, N].every(isFinite)) opts.maxBounds = [[W, S], [E, N]];
    if (isFinite(parseFloat(SITE.MIN_ZOOM))) opts.minZoom = parseFloat(SITE.MIN_ZOOM);
    if (isFinite(parseFloat(SITE.MAX_ZOOM))) opts.maxZoom = parseFloat(SITE.MAX_ZOOM);
    map = new maplibregl.Map(opts);
    map.touchZoomRotate && map.touchZoomRotate.disableRotation && map.touchZoomRotate.disableRotation();
    const zp = (SITE.ZOOM_POS || "").toLowerCase();
    if (zp !== "off" && zp !== "none") map.addControl(new maplibregl.NavigationControl({ showCompass: false }), zp === "bottom" ? "bottom-right" : "top-right");
    map.on("style.load", () => { STYLE_READY = true; addOverlayLayers(); });
    map.once("load", () => { MAP_LOADED = true; });
    map.on("error", e => { if (e && e.error && /tiles|style/i.test(String(e.error.message))) warn("Map background: " + e.error.message); });
    map.on("zoomend", refreshMarkerVisibility);
    map.on("zoom", queueSize);
    map.on("moveend", () => { if (clusterOn()) cluster(); });
    map.on("movestart", e => { if (e && e.originalEvent && GROUP_VIEW) GROUP_VIEW.moved = true; });   // the visitor moved it themselves
    map.on("click", e => {            // tapping empty map closes menus and the card
      if (!e.originalEvent || e.originalEvent.target !== map.getCanvas()) return;
      // with Shrink to Fit, a tap beside the small dots still reaches them
      if (shrinkOn() && e.point && !touringNow) { const many = crowdAt(e.point); if (many.length === 1) { onMarkerTap(many[0]); return; } if (many.length > 1) { closeMenus(); openPickList(L("whichOne"), many); return; } }
      closeMenus();
      if (SHEET.state !== "closed") { closeSheet(); if (OPEN_GROUP) closeGroup(); }
    });
  }
  // The start view: the saved center and zoom, or else everything on the map, or else the area outline.
  let HOME_OVERRIDE = null, DEEP = false;      // DEEP: the visitor came by a link to one place, tour or happening   // a feature (an indoor plan) can say where "home" is
  function goHome(animate) {
    if (!map) return;
    const dur = animate && !REDUCED ? 700 : 0;
    if (HOME_OVERRIDE) { HOME_OVERRIDE(dur); return; }
    const lat = parseFloat(SITE.CENTER_LAT), lng = parseFloat(SITE.CENTER_LNG), z = parseFloat(SITE.ZOOM);
    const pts = DATA.items.filter(i => i.hasPos && !i.PART_OF).map(i => [i.lng, i.lat]);
    if (yes(SITE.FIT_TO_MARKERS, true) && pts.length > 1) { map.fitBounds(boundsOf(pts), { padding: 70, maxZoom: 16, duration: dur }); return; }
    if (isFinite(lat) && isFinite(lng)) { map.easeTo({ center: [lng, lat], zoom: isFinite(z) ? z : 13, duration: dur }); return; }
    const rings = outlineRings();
    if (rings.length) map.fitBounds(boundsOf(rings.flat()), { padding: 40, duration: dur });
    else if (pts.length === 1) map.easeTo({ center: pts[0], zoom: 15, duration: dur });
  }
  function fitStart(hasDeepLink) { if (!hasDeepLink) goHome(false); }

  /* ---------- 5. Markers and groups ---------- */
  const SHAPES = {   // built-in marker outlines (corners as % of the marker box)
    diamond: "50 0;100 50;50 100;0 50", triangle: "50 3;100 92;0 92", shield: "50 0;100 10;100 60;50 100;0 60;0 10",
    flag1: "0 0;100 0;75 50;100 100;0 100", cross: "35 0;65 0;65 35;100 35;100 65;65 65;65 100;35 100;35 65;0 65;0 35;35 35",
    speechbubble: "10 10;90 10;100 20;100 60;90 70;60 70;50 100;40 70;10 70;0 60;0 20",
    starburst: "50 0;60 25;90 10;75 40;100 50;75 60;90 90;60 75;50 100;40 75;10 90;25 60;0 50;25 40;10 10;40 25",
    pentagon: "50 0;98 35;79 90;21 90;2 35", hexagon: "50 0;93 25;93 75;50 100;7 75;7 25",
    octagon: "29 0;71 0;100 29;100 71;71 100;29 100;0 71;0 29", star: "50 0;63 38;100 38;69 62;81 100;50 77;19 100;31 62;0 38;37 38",
    trapezoid: "20 0;80 0;100 100;0 100"
  };
  function clipFor(code) {
    code = String(code || "").toLowerCase();
    if (!code || code === "circle") return "";
    if (code === "square") return "inset(3% round 18%)";
    const pts = SHAPES[code] || (DATA.icons.shapes[code] && DATA.icons.shapes[code].points);
    if (!pts) return "";
    return "polygon(" + String(pts).split(";").map(p => p.trim().split(/\s+/).map(n => n + "%").join(" ")).join(",") + ")";
  }
  const FIXED = { photospot: { color: "#3F4A52", glyph: "camera" }, story: { color: "#C2410C", glyph: "sparkle" } };
  const GLYPHS = {
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"></path>',
    pin: '<circle cx="12" cy="12" r="4"></circle>'
  };
  function colorFor(it) {
    if (it.ICON_COLOR) return it.ICON_COLOR;
    if (FIXED[it.kind] && !it.CATEGORY) return FIXED[it.kind].color;
    const c = DATA.cats.get(it.CATEGORY);
    return (c && c.COLOR) || (FIXED[it.kind] ? FIXED[it.kind].color : "#4A555E");
  }
  function iconKeyFor(it) { const c = DATA.cats.get(it.CATEGORY); return it.ICON || (c && c.ICON) || ""; }

  const MARKERS = new Map();     // item ID -> { marker, el }
  const FILTERS = [];            // extra rules from feature files (which floor of a building is showing)
  let OPEN_GROUP = null;
  // a picture of the map (for the website) shows what a first-time visitor sees, not this browser's own switches
  let HIDDEN = new Set(STILL ? [] : store.get("hidden_cats", []));
  // Search Tags: a place can have many. The Tags button filters by them: any checked tag, or every one (TAG_MATCH = all).
  let TAG_ON = new Set();
  const tagLabel = code => { const t = DATA.tags.get(code); return (t && t.LABEL) || String(code).replace(/[-_]+/g, " ").replace(/\b\w/g, c => c.toUpperCase()); };
  const tagGroup = code => { const t = DATA.tags.get(code); return (t && t.GROUP) || ""; };
  const matchAll = () => String(SITE.TAG_MATCH || "").toLowerCase() === "all";
  function tagOk(it) {
    if (!TAG_ON.size) return true;
    const has = it.allTags || new Set(it.tagList || []);
    return matchAll() ? [...TAG_ON].every(t => has.has(t)) : [...TAG_ON].some(t => has.has(t));
  }
  function tagsInUse() {         // [{ code, label, group, n }] in the order of tags.csv, then any extra codes
    const n = new Map();
    DATA.items.forEach(it => (it.tagList || []).forEach(t => n.set(t, (n.get(t) || 0) + 1)));
    const order = [...DATA.tags.keys()].filter(c => n.has(c)).concat([...n.keys()].filter(c => !DATA.tags.has(c)));
    return order.map(code => ({ code, label: tagLabel(code), group: tagGroup(code), n: n.get(code) }));
  }
  function setTags(set, quiet) {
    TAG_ON = new Set(set);
    refreshMarkerVisibility(); renderControls(); refreshOpenMenu();
    setUrl({ tag: TAG_ON.size ? [...TAG_ON].join("|") : null });
    if (!TAG_ON.size || quiet) return;
    const hits = DATA.items.filter(it => it.hasPos && !it.PART_OF && tagOk(it) && !HIDDEN.has(it.CATEGORY || ""));
    if (!hits.length) { toast(TAG_ON.size > 1 && matchAll() ? L("tagNoneAll") : L("tagNone")); return; }
    if (map) {
      const pts = hits.map(i => [i.lng, i.lat]);
      if (pts.length === 1) map.easeTo({ center: pts[0], zoom: Math.max(map.getZoom(), 15), duration: REDUCED ? 0 : 600 });
      else map.fitBounds(boundsOf(pts), { padding: { top: 150, bottom: 60, left: desktop() ? 460 : 60, right: 60 }, maxZoom: 16, duration: REDUCED ? 0 : 600 });
    }
  }

  function markerEl(it) {
    const el = document.createElement("button");
    el.className = "mk mk-" + it.kind + (FIXED[it.kind] && !it.CATEGORY && !it.ICON && !it.members.length ? " mk-plain" : "") + (yes(it.MAJOR) ? " mk-major" : "") + (it.PART_OF ? " mk-member" : "") + (it.members.length ? " mk-group" : "");
    el.type = "button";
    el.setAttribute("aria-label", it.NAME || it.ID);
    const color = colorFor(it);
    const cat = DATA.cats.get(it.CATEGORY) || {};
    const shapeCode = it.members.length ? (it.SHAPE || SITE.GROUP_SHAPE || cat.SHAPE) : (it.SHAPE || cat.SHAPE);
    const clip = clipFor(shapeCode);
    const key = iconKeyFor(it);
    let inner;
    const photo = photoMarkerFor(it);
    const fill = fillFor(cat, color);
    if (photo) inner = '<img class="mk-photo" src="' + esc(photo) + '" alt="" loading="lazy">';
    else if (fill && !FIXED[it.kind] && !it.ICON) inner = "";
    else if (FIXED[it.kind] && !it.ICON) inner = '<svg viewBox="0 0 24 24" aria-hidden="true">' + GLYPHS[FIXED[it.kind].glyph] + "</svg>";
    else if (key && DATA.icons.icons[key]) inner = '<img src="' + iconDataUrl(key, 64) + '" alt="">';
    else inner = '<svg viewBox="0 0 24 24" aria-hidden="true">' + GLYPHS.pin + "</svg>";
    const effect = String(it.EFFECT || "").toLowerCase();
    el.innerHTML =
      (it.members.length ? '<span class="mk-stack" style="background:' + esc(color) + (clip ? ";clip-path:" + clip : "") + '"></span>' : "") +
      '<span class="mk-face' + (photo ? " has-photo" : "") + (effect && effect !== "none" && !REDUCED ? " fx-" + esc(effect) : "") + '" style="background:' + (photo ? esc(color) : fill ? "url(&quot;" + esc(fill) + "&quot;) center/cover, " + esc(color) : esc(color)) + ";--ring:" + esc(color) + (clip ? ";clip-path:" + clip : "") + '">' + inner + "</span>" +
      (it.members.length ? '<span class="mk-count">' + it.members.length + "</span>" : "");
    el.addEventListener("click", ev => { ev.stopPropagation(); onMarkerTap(it, ev); });
    const pimg = el.querySelector(".mk-photo");                      // photo missing: fall back to the category icon
    if (pimg) pimg.addEventListener("error", () => { const k = iconKeyFor(it); pimg.closest(".mk-face").classList.remove("has-photo"); pimg.outerHTML = k && DATA.icons.icons[k] ? '<img src="' + iconDataUrl(k, 64) + '" alt="">' : '<svg viewBox="0 0 24 24" aria-hidden="true">' + GLYPHS.pin + "</svg>"; }, { once: true });
    return el;
  }
  // A place's first photo becomes its marker (its small thumbnail when there is one), unless the site turns photo markers off.
  function photoMarkerFor(it) {
    if (!yes(SITE.PHOTO_MARKERS, true) || it.kind !== "place" || it.ICON) return "";
    const p = photoRows(it)[0];
    return p ? mediaUrl(p.THUMB || p.FILE) : "";
  }
  // A category's color or pattern fill, shown instead of an icon when a place has no photo (FILL, FILL_COLOR, FILL_COLOR2)
  const PATTERNS = ["solid", "stripes", "lines", "diagonal", "checks", "dots", "grid", "waves", "zigzag", "crosses"];
  const hexOk = c => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(c || "").trim());
  function fillFor(cat, outline) {
    const p = String((cat && cat.FILL) || "").trim().toLowerCase();
    if (!PATTERNS.includes(p)) return "";
    const base = hexToRgb(outline) || [228, 115, 3];
    const c1 = hexOk(cat.FILL_COLOR) ? cat.FILL_COLOR.trim() : rgbHex(mix(base, [255, 255, 255], 0.78)), c2 = hexOk(cat.FILL_COLOR2) ? cat.FILL_COLOR2.trim() : rgbHex(base);
    return fillUrl(p, c1, c2);
  }
  const rgbHex = a => "#" + a.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
  function fillUrl(pattern, c1, c2) {
    const t = 25, h = t / 2;
    const body = {
      stripes: '<rect width="' + h + '" height="' + t + '" fill="' + c2 + '"/>', diagonal: '<rect width="' + h + '" height="' + t + '" fill="' + c2 + '"/>',
      lines: '<rect width="' + t + '" height="' + h + '" fill="' + c2 + '"/>',
      checks: '<rect width="' + h + '" height="' + h + '" fill="' + c2 + '"/><rect x="' + h + '" y="' + h + '" width="' + h + '" height="' + h + '" fill="' + c2 + '"/>',
      dots: '<circle cx="' + h + '" cy="' + h + '" r="' + (t * 0.22) + '" fill="' + c2 + '"/>',
      grid: '<rect width="' + t + '" height="3" fill="' + c2 + '"/><rect width="3" height="' + t + '" fill="' + c2 + '"/>',
      waves: '<path d="M0 ' + h + " Q" + (t / 4) + " " + (t * 0.1) + " " + h + " " + h + " T" + t + " " + h + '" fill="none" stroke="' + c2 + '" stroke-width="3"/>',
      zigzag: '<path d="M0 ' + (t * 0.7) + " L" + (t / 4) + " " + (t * 0.3) + " L" + h + " " + (t * 0.7) + " L" + (t * 0.75) + " " + (t * 0.3) + " L" + t + " " + (t * 0.7) + '" fill="none" stroke="' + c2 + '" stroke-width="3"/>',
      crosses: '<rect x="' + (h - 1.5) + '" y="' + (h - 6) + '" width="3" height="12" fill="' + c2 + '"/><rect x="' + (h - 6) + '" y="' + (h - 1.5) + '" width="12" height="3" fill="' + c2 + '"/>'
    }[pattern];
    const def = body ? '<defs><pattern id="p" width="' + t + '" height="' + t + '" patternUnits="userSpaceOnUse"' + (pattern === "diagonal" ? ' patternTransform="rotate(45)"' : "") + ">" + body + "</pattern></defs>" : "";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">' + def + '<rect width="100" height="100" fill="' + c1 + '"/>' + (body ? '<rect width="100" height="100" fill="url(#p)"/>' : "") + "</svg>");
  }
  function buildMarkers() {
    if (!map) return;
    DATA.items.forEach(it => {
      if (!it.hasPos) return;
      const el = markerEl(it);
      const marker = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([it.lng, it.lat]).addTo(map);
      MARKERS.set(it.ID, { marker, el });
    });
    refreshMarkerVisibility();
  }
  function membersAlwaysShown(g) { return String(g.SHOW_MEMBERS || SITE.SHOW_MEMBERS || "").toLowerCase() === "always" && map && map.getZoom() >= 15; }
  // Stories and photo spots with no category wait until the map is zoomed in (SPOTS_AT in site.csv: blank = town level, "close" = street level,
  // "always"), unless the visitor turns them on with the Stories & Photo Spots chip. One that's open, searched for or linked to always shows.
  const isPlain = it => !!FIXED[it.kind] && !it.CATEGORY && !it.ICON && !it.members.length;
  const spotsZoom = () => { const v = String(SITE.SPOTS_AT || "").toLowerCase(); return v === "always" ? 0 : v === "close" ? 15 : +v > 0 ? +v : 13; };
  let SPOTS_ON = !STILL && !!store.get("spots_on", false);
  const spotsWaiting = () => !SPOTS_ON && spotsZoom() > 0 && map && map.getZoom() < spotsZoom();
  function setSpotsOn(v) { SPOTS_ON = v; store.set("spots_on", v); refreshMarkerVisibility(); renderControls(); }
  function refreshMarkerVisibility() {
    const wait = spotsWaiting();
    MARKERS.forEach(({ el }, id) => {
      const it = DATA.byId.get(id);
      let show = !HIDDEN.has(it.CATEGORY || "") && tagOk(it) && FILTERS.every(f => f(it));
      if (wait && isPlain(it) && SHEET.item !== it) show = false;
      if (it.PART_OF) { const g = DATA.byId.get(it.PART_OF); show = show && (OPEN_GROUP === g || membersAlwaysShown(g)); }
      el.hidden = !show;
      el.classList.toggle("is-open", it === OPEN_GROUP);
    });
    updateGroupLines();
    cluster();
    measureGaps(); sizeMarkers();
  }
  /* Marker Size (site.csv MARKER_SIZE): blank = always full size; "shrink" = Shrink to Fit. Each marker is then about as big as
     the gap to its nearest visible neighbour at the current zoom: a crowded floor shows small dots far out and full markers up
     close. Groups, the open place, and categories with FULL_SIZE = yes keep their full size. */
  const shrinkOn = () => /^(shrink|fit|shrink to fit)$/i.test(String(SITE.MARKER_SIZE || "").trim());
  const keepFull = it => it.members.length > 0 || SHEET.item === it || yes((DATA.cats.get(it.CATEGORY) || {}).FULL_SIZE);
  const worldXY = it => { const s = Math.max(-0.9999, Math.min(0.9999, Math.sin(it.lat * Math.PI / 180))); return [(it.lng + 180) / 360 * 512, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 512]; };
  let GAPS = new Map();          // id -> distance to the nearest visible marker, in map pixels at zoom 0
  function measureGaps() {
    GAPS = new Map(); if (!shrinkOn()) return;
    const vis = []; MARKERS.forEach(({ el }, id) => { if (!el.hidden) vis.push([id, worldXY(DATA.byId.get(id))]); });
    vis.forEach(([id, a]) => { let d = Infinity; for (const [id2, b] of vis) { if (id2 === id) continue; const k = Math.hypot(a[0] - b[0], a[1] - b[1]); if (k > 1e-9 && k < d) d = k; } GAPS.set(id, d); });
  }
  let sizeFrame = 0;
  function sizeMarkers() {
    sizeFrame = 0; if (!map) return;
    const on = shrinkOn(), k = on ? Math.pow(2, map.getZoom()) : 0;
    MARKERS.forEach(({ el }, id) => {
      const it = DATA.byId.get(id), full = it.PART_OF ? 32 : yes(it.MAJOR) ? 48 : 40, gap = GAPS.get(id);
      const sz = on && !el.hidden && !keepFull(it) && isFinite(gap) ? Math.max(12, Math.min(full, Math.round(gap * k * 0.8))) : full;
      if (sz >= full) { if (el.style.width) { el.style.width = el.style.height = ""; } el.classList.remove("mk-dot"); return; }
      el.style.width = el.style.height = sz + "px"; el.classList.toggle("mk-dot", sz < 26);
    });
  }
  const queueSize = () => { if (!sizeFrame && shrinkOn()) sizeFrame = requestAnimationFrame(sizeMarkers); };
  // The marker whose card is open gets a ring (and its full size)
  let SEL = null;
  function setSel(id) {
    if (SEL === id) return;
    const was = SEL && MARKERS.get(SEL); if (was) was.el.classList.remove("mk-sel");
    SEL = id || null; const now = SEL && MARKERS.get(SEL); if (now) now.el.classList.add("mk-sel");
    if (shrinkOn()) sizeMarkers();
  }
  // Everything under a tap: markers whose face is within reach of the point (at least a fingertip, 18px)
  function crowdAt(pt) {
    const out = [];
    MARKERS.forEach(({ el }, id) => {
      if (el.hidden || el.classList.contains("in-cluster")) return;
      const it = DATA.byId.get(id); if (it.members.length) return;
      const p = map.project([it.lng, it.lat]), d = Math.hypot(p.x - pt.x, p.y - pt.y);
      if (d <= Math.max(18, (el.offsetWidth || 40) / 2 + 2)) out.push([d, it]);
    });
    return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  // A short list in the card: a tap that landed on several markers, all the matches of a search, or a category
  function openPickList(title, list, note) {
    const rows = list.slice(0, 60).map(it => {
      const g = it.PART_OF && DATA.byId.get(it.PART_OF), sub = [(DATA.cats.get(it.CATEGORY) || {}).LABEL, g ? L("partOf") + " " + g.NAME : "", it.BLURB].filter(Boolean).join(" \u00b7 ");
      return '<button type="button" class="result" data-id="' + esc(it.ID) + '"><span class="m-dot" style="background:' + esc(colorFor(it)) + '"></span><span><b>' + esc(it.NAME || it.ID) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span></button>";
    }).join("");
    openSheetHtml('<div class="c-head"><h2 class="c-title">' + esc(title) + "</h2></div>" + (note ? '<p class="c-pick-note">' + esc(note) + "</p>" : "") + '<div class="c-picks">' + rows + "</div>",
      body => body.querySelectorAll("[data-id]").forEach(b => b.addEventListener("click", () => { const it = DATA.byId.get(b.dataset.id); highlight(null); goTo(it); })), "open");
    highlight(list.map(shownId).filter(Boolean));
  }
  // what stands for a place on the map right now: the place itself, or the group it's tucked inside
  function shownId(it) { const m = MARKERS.get(it.ID); if (m && !m.el.hidden) return it.ID; const g = it.PART_OF && DATA.byId.get(it.PART_OF); return g && g.hasPos ? g.ID : it.hasPos ? it.ID : null; }
  // Clustering: with many places, markers that would overlap become one bubble with a count, until zoomed in.
  // CLUSTER in site.csv: yes, no, or blank (on automatically past 150 places).
  const CLUSTERS = [];
  function clusterOn() { const v = String(SITE.CLUSTER || "").toLowerCase(); return v === "yes" || (v !== "no" && MARKERS.size > 150); }
  function cluster() {
    CLUSTERS.forEach(m => m.remove()); CLUSTERS.length = 0;
    MARKERS.forEach(({ el }) => el.classList.remove("in-cluster"));
    if (!map || !clusterOn() || map.getZoom() >= (parseFloat(SITE.CLUSTER_ZOOM) || 15) || touringNow) return;
    // greedy: each unclaimed marker gathers everything within 56px of it (no grid edges to split a crowd)
    const pts = [];
    MARKERS.forEach(({ el }, id) => {
      if (el.hidden) return;
      const it = DATA.byId.get(id); if (it === OPEN_GROUP || (OPEN_GROUP && it.PART_OF === OPEN_GROUP.ID) || (HL && HL.has(id))) return;
      pts.push({ it, p: map.project([it.lng, it.lat]) });
    });
    const R2 = 56 * 56, cells = [], used = new Set();
    pts.forEach(a => {
      if (used.has(a)) return;
      const near = pts.filter(b => !used.has(b) && (a.p.x - b.p.x) ** 2 + (a.p.y - b.p.y) ** 2 <= R2);
      if (near.length >= 3) { near.forEach(b => used.add(b)); cells.push(near.map(b => b.it)); }
    });
    cells.forEach(list => {
      if (list.length < 3) return;
      list.forEach(it => MARKERS.get(it.ID).el.classList.add("in-cluster"));
      const lng = list.reduce((a, i) => a + i.lng, 0) / list.length, lat = list.reduce((a, i) => a + i.lat, 0) / list.length;
      const b = document.createElement("button"); b.type = "button"; b.className = "mk-cluster"; b.textContent = list.length;
      b.setAttribute("aria-label", list.length + " places here. Zoom in.");
      b.addEventListener("click", ev => { ev.stopPropagation(); map.fitBounds(boundsOf(list.map(i => [i.lng, i.lat])), { padding: 80, maxZoom: (parseFloat(SITE.CLUSTER_ZOOM) || 15) + 1, duration: REDUCED ? 0 : 600 }); });
      CLUSTERS.push(new maplibregl.Marker({ element: b, anchor: "center" }).setLngLat([lng, lat]).addTo(map));
    });
  }
  let touringNow = false;
  function groupLinesData() {
    const feats = [];
    if (OPEN_GROUP && OPEN_GROUP.hasPos) {
      OPEN_GROUP.members.filter(m => m.hasPos && !HIDDEN.has(m.CATEGORY || "") && tagOk(m)).forEach(m => feats.push({
        type: "Feature", properties: { color: colorFor(OPEN_GROUP) },
        geometry: { type: "LineString", coordinates: [[OPEN_GROUP.lng, OPEN_GROUP.lat], [m.lng, m.lat]] }
      }));
    }
    return { type: "FeatureCollection", features: feats };
  }
  function updateGroupLines() { const s = map && map.getSource && map.getSource("ets-group-lines"); if (s) s.setData(groupLinesData()); }

  // Highlight some places (a happening's venues) and dim the rest; null clears it.
  let HL = null;
  function highlight(ids) {
    HL = ids && ids.length ? new Set(ids) : null;
    MARKERS.forEach(({ el }, id) => { el.classList.toggle("mk-hl", !!HL && HL.has(id)); el.classList.toggle("mk-dim", !!HL && !HL.has(id)); });
  }

  function onMarkerTap(it, ev) {
    closeMenus();
    // a tap (not a key press) that lands on several markers at once: ask which one
    if (ev && ev.detail && map && !it.members.length) {
      const r = map.getContainer().getBoundingClientRect(), many = crowdAt({ x: ev.clientX - r.left, y: ev.clientY - r.top });
      if (many.length > 1) { openPickList(L("whichOne"), many); return; }
    }
    if (it.members.length) {
      if (OPEN_GROUP === it && SHEET.item === it) { closeGroup(); closeSheet(); return; }
      openGroup(it);
    } else if (it.PART_OF) {
      OPEN_GROUP = DATA.byId.get(it.PART_OF); refreshMarkerVisibility();
    } else if (OPEN_GROUP) { GROUP_VIEW = null; closeGroup(); }
    openCard(it);
  }
  let GROUP_VIEW = null;   // where the map was before a group zoomed in
  function openGroup(g) {
    if (map && OPEN_GROUP !== g) { const c = map.getCenter(); GROUP_VIEW = { center: [c.lng, c.lat], zoom: map.getZoom(), moved: false }; }
    OPEN_GROUP = g; refreshMarkerVisibility();
    const pts = [g, ...g.members].filter(i => i.hasPos).map(i => [i.lng, i.lat]);
    if (map && pts.length > 1) map.fitBounds(boundsOf(pts), { padding: { top: 140, bottom: sheetPad(), left: 60, right: 60 }, maxZoom: 17, duration: REDUCED ? 0 : 700 });
  }
  function closeGroup() {
    OPEN_GROUP = null; refreshMarkerVisibility();
    if (map && GROUP_VIEW && !GROUP_VIEW.moved) map.easeTo({ center: GROUP_VIEW.center, zoom: GROUP_VIEW.zoom, duration: REDUCED ? 0 : 600 });
    GROUP_VIEW = null;
  }

  /* ---------- 6. The card ---------- */
  const SHEET = { item: null, state: "closed" };
  const desktop = () => matchMedia("(min-width: 900px)").matches;
  const sheetPad = () => desktop() ? 60 : 330;

  function photoRows(it) { return (DATA.media.get(it.ID) || []).filter(m => (m.KIND || "photo").toLowerCase() === "photo" && m.FILE); }
  function otherMedia(it) { return (DATA.media.get(it.ID) || []).filter(m => /^(audio|video)$/i.test(m.KIND || "")); }
  function yearsText(it) {
    const a = it.YEAR_START, b = it.YEAR_END;
    if (a && b) return a + " – " + b;
    if (a) return L("since", { y: a });
    return "";
  }
  function kindLabel(it) {
    if (it.members.length) return L("group");
    if (it.kind === "photospot") return L("photoSpot");
    if (it.kind === "story") return L("story");
    return "";
  }
  const ICON = {
    maps: '<path d="M14 3h7v7M21 3l-9 9"></path><path d="M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"></path>',
    web: '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"></path>',
    call: '<path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2z"></path>',
    share: '<path d="M12 3v12M7 8l5-5 5 5"></path><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"></path>',
    clock: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
    place: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"></path><circle cx="12" cy="9.5" r="2.5"></circle>',
    group: '<path d="M3 21h18M5 10h14M12 3l8 5H4z"></path>',
    play: '<path d="M7 4l13 8-13 8z"></path>',
    door: '<path d="M5 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"></path><path d="M3 21h18"></path><circle cx="14" cy="12.5" r="1"></circle>',
    memory: '<path d="M4 5h16v11H8l-4 4z"></path><path d="M8 9h8M8 12h5"></path>'
  };
  const svgI = (k, cls) => '<svg class="' + (cls || "i") + '" viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + "</svg>";
  // Text for cards and stories: a blank line starts a paragraph, a line starting with ## is a heading, **words** are bold
  const isCommunity = it => { const c = DATA.cats.get(it.CATEGORY || ""); return !!c && yes(c.COMMUNITIES); };
  function whatsHere(c) {
    const reach = (v => v >= 0 ? v : 3)(parseFloat(SITE.NEARBY_MILES)), r = x => x * Math.PI / 180, out = [];
    const mi = (a, b) => { const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng), h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2; return 3958.8 * 2 * Math.asin(Math.sqrt(h)); };
    DATA.items.forEach(m => {
      if (m === c || isCommunity(m)) return;
      const d = c.hasPos && m.hasPos ? mi(c, m) : null, mine = m.COMMUNITY === c.ID;
      if (mine || (d != null && d <= reach && !m.COMMUNITY)) out.push({ m, d });
    });
    return out.sort((a, b) => (a.d == null ? -1 : a.d) - (b.d == null ? -1 : b.d));
  }
  function paragraphs(t) {        // a blank line starts a paragraph; a line starting ## is a heading (with or without a blank line after it); **bold**
    return String(t || "").split(/\n\s*\n/).map(blk => {
      const out = [], buf = [], flush = () => { if (buf.length && buf.join("").trim()) out.push("<p>" + bold(esc(buf.join("\n").trim())).replace(/\n/g, "<br>") + "</p>"); buf.length = 0; };
      blk.split("\n").forEach(l => { const m = /^\s*#{2,3}\s+(.+)$/.exec(l); if (m) { flush(); out.push('<h4 class="c-h">' + bold(esc(m[1].trim())) + "</h4>"); } else buf.push(l); });
      flush(); return out.join("");
    }).join("");
  }
  const bold = s => s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  function safeLink(u) { u = String(u || "").trim(); if (!u) return ""; if (!/^https?:\/\//i.test(u)) u = "https://" + u; return u; }

  function cardHtml(it) {
    const photos = photoRows(it);
    const color = colorFor(it);
    const cat = DATA.cats.get(it.CATEGORY);
    const parts = [];
    if (photos.length) {
      parts.push('<div class="gallery" data-count="' + photos.length + '">' + photos.map((p, i) =>
        '<figure class="g-item"><img ' + (i ? 'loading="lazy" ' : "") + 'src="' + esc(mediaUrl(p.FILE)) + '" alt="' + esc(p.CAPTION || it.NAME || "") + '" data-anim="' + esc(p.ANIMATION ? mediaUrl(p.ANIMATION) : "") + '">' +
        (p.CAPTION || p.CREDIT ? "<figcaption>" + esc(p.CAPTION || "") + (p.CREDIT ? ' <span class="credit">' + esc(L("credit")) + ": " + esc(p.CREDIT) + "</span>" : "") + "</figcaption>" : "") + "</figure>").join("") +
        (photos.length > 1 ? '<span class="g-count">1 / ' + photos.length + "</span>" : "") + "</div>");
    }
    const kl = kindLabel(it);
    parts.push('<div class="c-head">' + (kl ? '<div class="c-kind" style="color:' + esc(color) + '">' + esc(kl.toUpperCase()) + "</div>" : "") +
      '<h2 class="c-title">' + esc(it.NAME || it.ID) + "</h2></div>");
    const meta = [];
    if (cat) meta.push('<span class="dot" style="background:' + esc(cat.COLOR || color) + '"></span>' + esc(cat.LABEL || cat.CODE));
    const yt = yearsText(it); if (yt) meta.push(esc(yt));
    if (it.members.length) meta.push(esc(it.members.length === 1 ? L("includesOne") : L("includes", { n: it.members.length })));
    if (meta.length) parts.push('<div class="c-meta">' + meta.join('<span class="sep">·</span>') + "</div>");
    if (it.OTHER_NAMES) parts.push('<div class="c-aka">' + esc(L("alsoKnown")) + ": " + esc(it.OTHER_NAMES) + "</div>");
    if (it.tagList.length) parts.push('<div class="c-tags">' + it.tagList.map(t => '<button type="button" class="tagchip' + (TAG_ON.has(t) ? " on" : "") + '" data-tag="' + esc(t) + '">' + esc(tagLabel(t)) + "</button>").join("") + "</div>");

    const acts = [];
    if (it.hasPos && yes(SITE.MAPS_LINK, true) && !NO_REAL_PLACE) acts.push('<a class="act act-main" target="_blank" rel="noopener" href="' + esc(mapsUrl(it)) + '">' + svgI("maps") + "<span>" + esc(L("openMaps")) + "</span></a>");
    if (it.INSIDE && /^[a-z0-9][a-z0-9_-]*$/i.test(it.INSIDE)) acts.push('<a class="act act-main" href="' + esc(insideUrl(it.INSIDE)) + '">' + svgI("door") + "<span>" + esc(L("stepInside")) + "</span></a>");
    if (it.WEBSITE) acts.push('<a class="act" target="_blank" rel="noopener" href="' + esc(safeLink(it.WEBSITE)) + '">' + svgI("web") + "<span>" + esc(L("website")) + "</span></a>");
    if (it.PHONE) acts.push('<a class="act" href="tel:' + esc(it.PHONE.replace(/[^\d+]/g, "")) + '">' + svgI("call") + "<span>" + esc(L("call")) + "</span></a>");
    acts.push('<button class="act" type="button" data-share="' + esc(it.ID) + '">' + svgI("share") + "<span>" + esc(L("share")) + "</span></button>");
    parts.push('<div class="c-acts">' + acts.join("") + "</div>");

    const info = [];
    if (it.HOURS) info.push('<div class="row">' + svgI("clock") + "<span>" + esc(it.HOURS) + "</span></div>");
    if (it.ADDRESS) info.push('<div class="row">' + svgI("place") + "<span>" + esc(it.ADDRESS) + "</span></div>");
    if (it.PART_OF) { const g = DATA.byId.get(it.PART_OF); if (g) info.push('<div class="row">' + svgI("group") + "<span>" + esc(L("partOf")) + ' <button type="button" class="linkish" data-open="' + esc(g.ID) + '">' + esc(g.NAME || g.ID) + "</button></span></div>"); }
    if (it.COMMUNITY) { const cm = DATA.byId.get(it.COMMUNITY); if (cm) info.push('<div class="row">' + svgI("place") + '<span>In <button type="button" class="linkish" data-open="' + esc(cm.ID) + '">' + esc(cm.NAME || cm.ID) + "</button></span></div>"); }
    if (it.ORG) info.push('<div class="row">' + svgI("group") + "<span>" + esc(it.ORG) + "</span></div>");
    if (info.length) parts.push('<div class="c-info">' + info.join("") + "</div>");

    if (it.members.length) {
      parts.push('<div class="c-members">' + it.members.map(m =>
        '<button type="button" class="member" data-open="' + esc(m.ID) + '"><span class="m-dot" style="background:' + esc(colorFor(m)) + '"></span><span>' + esc(m.NAME || m.ID) + "</span></button>").join("") + "</div>");
    }
    // a community: what's here (everything that says In Community: this one, plus anything else within NEARBY_MILES), nearest first
    const here = isCommunity(it) ? whatsHere(it) : [];
    if (here.length) parts.push('<div class="c-here"><div class="cs-head">' + esc(L("whatsHere")) + " (" + here.length + ')</div><div class="c-members">' + here.slice(0, 40).map(({ m, d }) =>
      '<button type="button" class="member" data-open="' + esc(m.ID) + '"><span class="m-dot" style="background:' + esc(colorFor(m)) + '"></span><span>' + esc(m.NAME || m.ID) + (m.kind === "story" ? " · story" : m.kind === "photospot" ? " · photo spot" : "") + (d != null && d >= 0.1 ? ' <small style="opacity:.6">' + (d < 10 ? d.toFixed(1) : Math.round(d)) + " mi</small>" : "") + "</span></button>").join("") + "</div></div>");
    const om = otherMedia(it);
    if (om.length) {
      parts.push('<div class="c-media">' + om.map((m, i) => {
        const isVid = /video/i.test(m.KIND);
        return '<div class="media-row"><button type="button" class="play" data-media="' + i + '" aria-label="' + esc(isVid ? L("watch") : L("listen")) + '">' + svgI("play") + "</button>" +
          '<div class="m-text"><div class="m-title">' + esc(m.CAPTION || (isVid ? L("watch") : L("listen"))) + (m.SECONDS ? ' · ' + esc(fmtSecs(m.SECONDS)) : "") + "</div>" +
          (m.CREDIT ? '<div class="m-sub">' + esc(m.CREDIT) + "</div>" : "") +
          (m.TRANSCRIPT ? '<details><summary>' + esc(L("transcript")) + "</summary>" + paragraphs(m.TRANSCRIPT) + "</details>" : "") +
          '<div class="m-player"></div></div></div>';
      }).join("") + "</div>");
    }
    if (it.TEXT) parts.push('<div class="c-text">' + paragraphs(it.TEXT) + "</div>");
    const ser = seriesOf(it);          // stories told in a series: "2 of 5" with the story before and after
    if (ser) parts.push('<div class="c-series"><div class="cs-head">' + esc(L("series", { name: it.SERIES })) + " · " + esc(L("ofN", { n: ser.i + 1, total: ser.list.length })) + '</div><div class="cs-nav">' +
      (ser.i > 0 ? '<button type="button" class="act" data-open="' + esc(ser.list[ser.i - 1].ID) + '"><span>‹ ' + esc(ser.list[ser.i - 1].NAME || ser.list[ser.i - 1].ID) + "</span></button>" : "") +
      (ser.i < ser.list.length - 1 ? '<button type="button" class="act" data-open="' + esc(ser.list[ser.i + 1].ID) + '"><span>' + esc(ser.list[ser.i + 1].NAME || ser.list[ser.i + 1].ID) + " ›</span></button>" : "") + "</div></div>");
    if (it.SOURCE) parts.push('<div class="c-source">' + esc(L("source")) + ": " + esc(it.SOURCE) + "</div>");
    if (it.CREDIT && !photos.length) parts.push('<div class="c-source">' + esc(it.CREDIT) + "</div>");
    const mem = memoryUrl(it);       // "Do you have a memory? Share it": a form or email address set in site.csv as MEMORY_LINK
    if (mem) parts.push('<a class="c-memory" target="_blank" rel="noopener" href="' + esc(mem) + '">' + svgI("memory") + "<span>" + esc(L("memory")) + "</span></a>");
    return parts.join("");
  }
  const fmtSecs = s => { s = Math.round(+s || 0); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  let NO_REAL_PLACE = false;     // true on an indoor plan that isn't tied to the real world: no Open in Maps, no Near Me
  // Open in Maps: Apple Maps on iPhones and iPads, Google Maps everywhere else. It shows a pin; no route is planned here.
  function mapsUrl(it) {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    return ios ? "https://maps.apple.com/?ll=" + it.lat + "," + it.lng + "&q=" + encodeURIComponent(it.NAME || "Place") : "https://www.google.com/maps/search/?api=1&query=" + it.lat + "," + it.lng;
  }
  // (an embedded map stays embedded inside)
  function insideUrl(slug) { const u = new URL(location.href); ["place", "happening", "tour", "came"].forEach(k => u.searchParams.delete(k)); u.searchParams.set("event", slug.toLowerCase()); return u.toString(); }

  function seriesOf(it) {
    if (!it.SERIES) return null;
    const list = DATA.items.filter(x => x.SERIES === it.SERIES).sort((a, b) => (+a.ORDER || 999) - (+b.ORDER || 999) || String(a.NAME).localeCompare(String(b.NAME)));
    return list.length > 1 ? { list, i: list.indexOf(it) } : null;
  }
  function memoryUrl(it) {
    let u = String(it.MEMORY_LINK || SITE.MEMORY_LINK || "").trim();
    if (!u || /^no$/i.test(u)) return "";
    const fill = v => encodeURIComponent(v || "");
    u = u.split("{ID}").join(fill(it.ID)).split("{NAME}").join(fill(it.NAME));
    if (/^[^@\s/]+@[^@\s]+$/.test(u)) return "mailto:" + u + "?subject=" + fill("Memory: " + (it.NAME || it.ID));
    return safeLink(u);
  }

  function wireCard(it) {
    const body = $("sheetBody");
    body.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => {
      const t = DATA.byId.get(b.dataset.open); if (!t) return;
      if (t.members.length) openGroup(t);
      if (t.hasPos && map) map.easeTo({ center: [t.lng, t.lat], duration: REDUCED ? 0 : 500 });
      openCard(t);
    }));
    body.querySelectorAll("[data-share]").forEach(b => b.addEventListener("click", () => shareLink(it)));
    body.querySelectorAll("[data-tag]").forEach(b => b.addEventListener("click", () => {      // a tag on the card: show everything with it
      const t = b.dataset.tag; closeSheet(); setTags([t]);
      const n = DATA.items.filter(x => x.hasPos && !x.PART_OF && tagOk(x)).length;
      if (n) toast(L("tagShowing", { n, tags: tagLabel(t) }));
    }));
    const om = otherMedia(it);
    body.querySelectorAll("[data-media]").forEach(b => b.addEventListener("click", () => {   // nothing plays or downloads until pressed
      const m = om[+b.dataset.media], box = b.parentElement.querySelector(".m-player");
      if (!m || box.firstChild) return;
      if (/video/i.test(m.KIND)) {
        const id = (/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/.exec(m.FILE) || [])[1] || (/^[\w-]{11}$/.test(m.FILE) ? m.FILE : "");
        if (id) box.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1" title="' + esc(m.CAPTION || "Video") + '" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';
        else warn("Video for " + it.ID + " isn't a YouTube link: " + m.FILE);
      } else {
        const a = document.createElement("audio"); a.controls = true; a.src = mediaUrl(m.FILE); box.appendChild(a); a.play().catch(() => {});
      }
    }));
    const gal = body.querySelector(".gallery");
    if (gal) {
      const counter = gal.querySelector(".g-count");
      gal.addEventListener("scroll", () => {
        if (!counter) return;
        const i = Math.round(gal.scrollLeft / Math.max(1, gal.clientWidth));
        counter.textContent = (i + 1) + " / " + gal.dataset.count;
      }, { passive: true });
      gal.querySelectorAll("img").forEach((im, i) => im.addEventListener("click", () => openLightbox(photoRows(it), i, it)));
      // a long, wide picture (an arcade marquee, a panorama) is shown whole instead of cropped to the usual shape
      gal.querySelectorAll(".g-item img").forEach(im => { const f = () => { if (im.naturalWidth / Math.max(1, im.naturalHeight) > 2) im.closest(".g-item").classList.add("wide"); }; if (im.complete && im.naturalWidth) f(); else im.addEventListener("load", f, { once: true }); });
      const first = gal.querySelector("img");
      first.addEventListener("error", () => { first.closest("figure").classList.add("missing"); warn("Photo not found: " + first.getAttribute("src")); }, { once: true });
      if (first.dataset.anim && !REDUCED) {                // an animated photo plays once, then rests on the still
        const v = document.createElement("video");
        v.muted = true; v.playsInline = true; v.src = first.dataset.anim; v.className = "g-anim";
        v.addEventListener("ended", () => v.remove()); v.addEventListener("error", () => v.remove());
        first.parentElement.appendChild(v); v.play().catch(() => v.remove());
      }
    }
  }

  function openCard(it, how) {
    if (HL && !HL.has(it.ID)) highlight(null);
    SHEET.item = it; setSel(it.ID); if (isPlain(it) && spotsWaiting()) refreshMarkerVisibility();
    const body = $("sheetBody");
    body.innerHTML = cardHtml(it);
    body.scrollTop = 0;
    wireCard(it);
    document.dispatchEvent(new CustomEvent("ets:open", { detail: { item: it, how: how || "view" } }));  // the passport listens for this
    document.dispatchEvent(new CustomEvent("ets:card", { detail: { item: it, body } }));          // feature files add their own lines (distance, check-in)
    setSheet(desktop() ? "open" : "peek");
    setUrl({ place: it.ID });
  }

  // The photo viewer: full screen, swipe or use the arrows, Escape or tap the X to close
  function openLightbox(rows, start, it) {
    if (!rows.length) return;
    let i = start || 0;
    const box = document.createElement("div"); box.className = "lightbox"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.tabIndex = -1;
    const draw = () => {
      const r = rows[i];
      box.innerHTML = '<button type="button" class="lb-close" aria-label="' + esc(L("close")) + '"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"></path></svg></button>' +
        '<figure><img src="' + esc(mediaUrl(r.FILE)) + '" alt="' + esc(r.CAPTION || (it && it.NAME) || "") + '">' +
        "<figcaption>" + (rows.length > 1 ? '<span class="lb-n">' + esc(L("photoOf", { n: i + 1, total: rows.length })) + "</span>" : "") + esc(r.CAPTION || "") + (r.CREDIT ? ' <span class="credit">' + esc(L("credit")) + ": " + esc(r.CREDIT) + "</span>" : "") + "</figcaption></figure>" +
        (rows.length > 1 ? '<button type="button" class="lb-prev" aria-label="' + esc(L("prev")) + '"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"></path></svg></button><button type="button" class="lb-next" aria-label="' + esc(L("next")) + '"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"></path></svg></button>' : "");
      box.querySelector(".lb-close").onclick = close;
      const pv = box.querySelector(".lb-prev"), nx = box.querySelector(".lb-next");
      if (pv) pv.onclick = e => { e.stopPropagation(); go(-1); };
      if (nx) nx.onclick = e => { e.stopPropagation(); go(1); };
    };
    const go = d => { i = (i + d + rows.length) % rows.length; draw(); };
    const key = e => { if (e.key === "Escape") { e.stopPropagation(); close(); } else if (e.key === "ArrowLeft") go(-1); else if (e.key === "ArrowRight") go(1); };
    let sx = null;
    box.addEventListener("pointerdown", e => { sx = e.clientX; });
    box.addEventListener("pointerup", e => { if (sx != null && Math.abs(e.clientX - sx) > 50 && rows.length > 1) go(e.clientX < sx ? 1 : -1); sx = null; });
    box.addEventListener("click", e => { if (e.target === box) close(); });
    function close() { document.removeEventListener("keydown", key, true); box.remove(); }
    document.addEventListener("keydown", key, true);
    draw(); document.body.appendChild(box); box.focus();
  }
  function closeSheet() { const was = SHEET.item; SHEET.item = null; setSel(null); if (was && isPlain(was) && spotsWaiting()) refreshMarkerVisibility(); setSheet("closed"); setUrl({ place: null }); highlight(null); if (SHEET.onClose) { const f = SHEET.onClose; SHEET.onClose = null; f(); } }
  // Show any content in the card (used by feature files such as Happenings)
  function openSheetHtml(html, wire, state) {
    SHEET.item = null; SHEET.onClose = null; setSel(null);
    const body = $("sheetBody"); body.innerHTML = html; body.scrollTop = 0;
    if (wire) wire(body);
    setSheet(state || "open");
  }
  function setSheet(state) {
    SHEET.state = state;
    const s = $("sheet"); s.dataset.state = state;
    s.inert = state === "closed";          // a closed card is off screen: keep the keyboard out of it
    $("sheetHandle").setAttribute("aria-expanded", state === "open" ? "true" : "false");
    requestAnimationFrame(updateScrollLine);
  }

  // The thick scroll line: always visible when a card has more to read.
  function updateScrollLine() {
    const b = $("sheetBody"), t = $("scrollTrack"), th = $("scrollThumb");
    const ratio = b.clientHeight / Math.max(1, b.scrollHeight);
    if (ratio >= 0.995 || SHEET.state === "closed") { t.hidden = true; return; }
    t.hidden = false;
    const h = Math.max(36, t.clientHeight * ratio);
    th.style.height = h + "px";
    th.style.transform = "translateY(" + ((t.clientHeight - h) * (b.scrollTop / Math.max(1, b.scrollHeight - b.clientHeight))) + "px)";
  }

  function wireSheet() {
    const handle = $("sheetHandle"), sheet = $("sheet");
    $("sheetBody").addEventListener("scroll", updateScrollLine, { passive: true });
    addEventListener("resize", updateScrollLine);
    $("sheetClose").addEventListener("click", () => { closeSheet(); if (OPEN_GROUP) closeGroup(); });
    let startY = null, moved = false, startState = "peek";
    handle.addEventListener("pointerdown", e => { startY = e.clientY; moved = false; startState = SHEET.state; handle.setPointerCapture(e.pointerId); sheet.classList.add("dragging"); });
    handle.addEventListener("pointermove", e => {
      if (startY == null) return;
      const dy = e.clientY - startY; if (Math.abs(dy) > 6) moved = true;
      sheet.style.setProperty("--drag", dy + "px");
    });
    const end = e => {
      if (startY == null) return;
      const dy = e.clientY - startY; startY = null;
      sheet.classList.remove("dragging"); sheet.style.removeProperty("--drag");
      if (!moved) { setSheet(SHEET.state === "open" ? "peek" : "open"); return; }   // a tap toggles
      if (dy < -40) setSheet("open");
      else if (dy > 40) { if (startState === "open") setSheet("peek"); else { closeSheet(); if (OPEN_GROUP) closeGroup(); } }
      else setSheet(startState);
    };
    handle.addEventListener("pointerup", end);
    handle.addEventListener("click", e => { if (e.detail === 0) setSheet(SHEET.state === "open" ? "peek" : "open"); });   // keyboard
    handle.addEventListener("pointercancel", end);
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape") return;
      if (!$("menuPop").hidden || !$("searchResults").hidden) { closeMenus(); return; }
      if (SHEET.state !== "closed") { closeSheet(); if (OPEN_GROUP) closeGroup(); }
    });
  }

  /* ---------- 7. Controls ---------- */
  // Zones (top row, second row, left and right stacks, bottom row, More menu) are set in site.csv
  // with LAYOUT_TOP, LAYOUT_TOP2, LAYOUT_LEFT, LAYOUT_RIGHT, LAYOUT_BOTTOM and LAYOUT_MORE.
  const OLD_NAMES = { chips: "categories", event: "about", tour: "tours", newrow: "" };
  const DEFAULT_LAYOUT = { TOP: "search,daynight", TOP2: "tags,categories", TOP3: "happenings,tours", LEFT: "", RIGHT: "near,passport,mapstyle,home,more", BOTTOM: "", MORE: "share,list,legend,offline,about" };
  function zoneList(z) {
    let v = SITE["LAYOUT_" + z];
    if (z === "RIGHT" && !v && SITE.LAYOUT_FLOAT) v = SITE.LAYOUT_FLOAT;
    if (v == null || (v === "" && !("LAYOUT_" + z in SITE))) v = DEFAULT_LAYOUT[z];
    return String(v).split(",").map(s => s.trim().toLowerCase()).map(s => (s in OLD_NAMES ? OLD_NAMES[s] : s)).filter(Boolean);
  }
  const RENDER = {};   // control name -> function(zoneName) returning an element, or null if it has nothing to show yet

  RENDER.search = () => {
    const wrap = document.createElement("div");
    wrap.className = "ctl-search";
    const place = ((SITE.HEADER || "").split("{PLACE}").join(SITE.PLACE || "") || SITE.PLACE || "").trim();
    wrap.innerHTML =
      '<button type="button" class="badge" aria-label="' + esc(L("about")) + '">' + badgeHtml() + "</button>" +
      '<label class="s-field">' + (place ? '<span class="s-place">' + esc(place.toUpperCase()) + "</span>" : "") +
      '<input id="searchInput" type="search" autocomplete="off" enterkeyhint="search" aria-controls="searchResults" placeholder="' + esc(L("search")) + '"></label>' +
      '<svg class="s-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg>';
    wrap.querySelector(".badge").addEventListener("click", openAbout);
    const inp = wrap.querySelector("input");
    inp.addEventListener("input", () => runSearch(inp.value));
    inp.addEventListener("focus", () => { if (inp.value) runSearch(inp.value); });
    inp.addEventListener("keydown", e => {
      if (e.key === "Enter") { const f = $("searchResults").querySelector("button"); if (f) f.click(); }
      if (e.key === "ArrowDown") { const f = $("searchResults").querySelector("button"); if (f) { e.preventDefault(); f.focus(); } }
    });
    return wrap;
  };
  RENDER.daynight = () => roundBtn(NIGHT ? L("dayMode") : L("nightMode"), NIGHT
    ? '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path>'
    : '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"></path>', () => setNight(!NIGHT), "daynight");
  RENDER.mapstyle = () => DATA.map.backdrop ? null : roundBtn(L("mapStyle"), '<path d="M12 3l9 5-9 5-9-5z"></path><path d="M3 13l9 5 9-5"></path>', e => openMapStyleMenu(e.currentTarget));
  RENDER.aerial = () => (!yes(SITE.AERIAL_BUTTON, true) || DATA.map.backdrop) ? null : roundBtn(L("aerial"), '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18"></path>', () => { setBaseStyle(STYLE_MODE === "aerial" ? "standard" : "aerial"); store.set("mapstyle", STYLE_MODE); });
  RENDER.more = () => { const items = zoneList("MORE").filter(n => MENU_ITEMS[n] && MENU_ITEMS[n].show()); return items.length ? roundBtn(L("more"), '<circle cx="5" cy="12" r="1.6"></circle><circle cx="12" cy="12" r="1.6"></circle><circle cx="19" cy="12" r="1.6"></circle>', e => openMoreMenu(e.currentTarget, items)) : null; };
  RENDER.home = () => roundBtn(L("home"), '<path d="M4 11l8-7 8 7"></path><path d="M6 10v10h12V10"></path>', () => { closeMenus(); if (SHEET.state !== "closed") closeSheet(); OPEN_GROUP = null; GROUP_VIEW = null; refreshMarkerVisibility(); goHome(true); });
  RENDER.share = () => roundBtn(L("shareMap"), ICON.share, () => shareLink(null));
  RENDER.about = () => (SITE.EVENT_TEXT || SITE.EVENT_TITLE) ? pillBtn(SITE.EVENT_BUTTON || L("about"), openAbout) : null;
  const spotsChip = () => spotsZoom() > 0 && DATA.items.some(isPlain);
  // the category switches: the usual categories, then "Also show" for the ones that start off (like Food or Lodging) and Stories & Photo Spots
  const startsOff = c => yes(c.START_OFF);
  RENDER.categories = zone => {
    const cats = [...DATA.cats.values()].filter(c => DATA.items.some(i => i.CATEGORY === c.CODE)), main = cats.filter(c => !startsOff(c)), extra = cats.filter(startsOff);
    if (cats.length < 2 && !spotsChip()) return null;
    if ((SITE.CATEGORY_STYLE || "").toLowerCase() === "dropdown" || zone === "RIGHT" || zone === "LEFT") { const off = main.filter(c => HIDDEN.has(c.CODE)).length; return pillBtn(L("categories") + (off ? " · " + off + " off" : "") + " ▾", e => openCategoryMenu(e.currentTarget, cats)); }
    const row = document.createElement("div"); row.className = "chips";
    const all = document.createElement("button"); all.type = "button"; all.className = "chip" + (main.some(c => HIDDEN.has(c.CODE)) ? "" : " on"); all.textContent = L("all");
    all.addEventListener("click", () => { main.forEach(c => HIDDEN.delete(c.CODE)); saveHidden(); });
    row.appendChild(all);
    const chip = (label, color, on, click, title, isExtra) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (isExtra ? " extra" : "") + (on ? "" : " off");
      b.setAttribute("aria-pressed", String(on)); if (title) b.title = title;
      b.innerHTML = (isExtra && !on ? '<span class="plus">+</span>' : "") + '<span class="dot" style="background:' + esc(color) + '"></span>' + esc(label);
      b.addEventListener("click", click); row.appendChild(b);
    };
    const toggle = c => () => { HIDDEN.has(c.CODE) ? HIDDEN.delete(c.CODE) : HIDDEN.add(c.CODE); saveHidden(); };
    main.forEach(c => chip(c.LABEL || c.CODE, c.COLOR || "#888", !HIDDEN.has(c.CODE), toggle(c)));
    if (spotsChip() || extra.length) {
      const lab = document.createElement("span"); lab.className = "chip-label"; lab.textContent = L("alsoShow"); row.appendChild(lab);
      if (spotsChip()) chip(L("storiesSpots"), FIXED.story.color, SPOTS_ON, () => setSpotsOn(!SPOTS_ON), SPOTS_ON ? "Showing at every zoom" : "They appear as you zoom in. Tap to show them now.", true);
      extra.forEach(c => chip(c.LABEL || c.CODE, c.COLOR || "#888", !HIDDEN.has(c.CODE), toggle(c), "", true));
    }
    return row;
  };
  RENDER.tags = () => {
    if (!DATA.items.some(i => i.tagList.length)) return null;
    const b = pillBtn(L("tags") + (TAG_ON.size ? " · " + TAG_ON.size : "") + " ▾", e => openTagMenu(e.currentTarget));
    b.classList.add("pill-tags"); if (TAG_ON.size) b.classList.add("pill-accent");
    b.setAttribute("aria-haspopup", "true");
    return b;
  };
  RENDER.legend = () => {
    const cats = [...DATA.cats.values()].filter(c => DATA.items.some(i => i.CATEGORY === c.CODE));
    const kinds = ["photospot", "story"].filter(k => DATA.items.some(i => i.kind === k));
    if (!cats.length && !kinds.length) return null;
    return roundBtn(L("legend"), '<path d="M8 6h12M8 12h12M8 18h12"></path><circle cx="4" cy="6" r="1.3"></circle><circle cx="4" cy="12" r="1.3"></circle><circle cx="4" cy="18" r="1.3"></circle>', e => openLegend(e.currentTarget, cats, kinds));
  };
  RENDER.offline = () => null;     // lives in the More menu
  RENDER.eventbanner = () => {        // which event map this is, with an obvious way back to the main map
    const wrap = document.createElement("div"); wrap.className = "ev-banner";
    const u = new URL(location.href); ["event", "place", "happening", "tour"].forEach(k => u.searchParams.delete(k));
    u.searchParams.set("came", EVENT.name);          // the main map opens on the place this interior belongs to
    const more = EMBED && EVENT.kind === "interior";  // inside a website, stepping out reads "See More"
    wrap.innerHTML = '<span class="ev-label">' + esc(EVENT.kind === "interior" ? L("inside") : L("eventMap")) + '</span><span class="ev-title">' + esc(EVENT.title) + "</span>" +
      '<a class="ev-close" href="' + esc(u.toString()) + '" aria-label="' + esc(L("exitEvent")) + '">' + (more ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"></path></svg><span>' + esc(L("seeMore")) + "</span>" : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg><span>' + esc(L("exitShort")) + "</span>") + "</a>";
    return wrap;
  };
  RENDER.openfull = () => { const a = document.createElement("a"); a.className = "pill pill-accent"; const u = new URL(location.href); u.searchParams.delete("embed"); a.href = u.toString(); a.target = "_blank"; a.rel = "noopener"; a.innerHTML = esc(L("openFull")) + svgI("maps"); return a; };

  const MENU_ITEMS = {
    share: { show: () => true, label: () => L("shareMap"), run: () => shareLink(null) },
    about: { show: () => !!(SITE.EVENT_TEXT || SITE.EVENT_TITLE), label: () => SITE.EVENT_BUTTON || L("about"), run: openAbout },
    categories: { show: () => DATA.cats.size > 1, label: () => L("categories"), run: () => openCategoryMenu($("zoneRight"), [...DATA.cats.values()]) },
    tags: { show: () => DATA.items.some(i => i.tagList.length), label: () => L("tags") + (TAG_ON.size ? " · " + TAG_ON.size : ""), run: () => openTagMenu($("zoneRight")) },
    mapstyle: { show: () => !DATA.map.backdrop, label: () => L("mapStyle"), run: () => openMapStyleMenu($("zoneRight")) },   // a floor plan has no other map styles
    home: { show: () => true, label: () => L("home"), run: () => RENDER.home().click() },
    daynight: { show: () => true, label: () => NIGHT ? L("dayMode") : L("nightMode"), run: () => setNight(!NIGHT) },
    list: { show: () => DATA.items.length > 0, label: () => L("placeList"), run: openPlaceList },
    legend: { show: () => DATA.cats.size > 0, label: () => L("legend"), run: () => openLegend($("zoneRight"), [...DATA.cats.values()].filter(c => DATA.items.some(i => i.CATEGORY === c.CODE)), ["photospot", "story"].filter(k => DATA.items.some(i => i.kind === k))) },
    offline: { show: () => "serviceWorker" in navigator && !EMBED && location.protocol !== "file:", label: () => L("saveOffline"), run: () => loadFeature("offline").then(() => window.ETSOffline && window.ETSOffline.open()) }
  };
  // Every place in one plain list, grouped by category: for keyboards and screen readers, and anyone who prefers a list
  function openPlaceList() {
    closeMenus();
    const groups = new Map();
    DATA.items.filter(i => (i.hasPos || i.kind !== "story") && tagOk(i)).forEach(i => { const k = i.CATEGORY && DATA.cats.get(i.CATEGORY) ? i.CATEGORY : ""; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    const html = '<div class="c-head"><h2 class="c-title">' + esc(L("placeList")) + "</h2></div>" +
      (TAG_ON.size ? '<div class="c-tags pl-tags">' + [...TAG_ON].map(t => '<span class="tagchip on">' + esc(tagLabel(t)) + "</span>").join("") + '<button type="button" class="tagchip" data-clear-tags="1">' + esc(L("tagsAll")) + "</button></div>" : "") + [...groups.entries()].map(([k, list]) => {
      const c = DATA.cats.get(k);
      return '<h3 class="pl-h">' + esc(c ? c.LABEL || c.CODE : L("all")) + '</h3><ul class="pl-list">' + list.sort((a, b) => String(a.NAME).localeCompare(String(b.NAME))).map(i => '<li><button type="button" class="pl-item" data-id="' + esc(i.ID) + '"><span class="m-dot" style="background:' + esc(colorFor(i)) + '"></span>' + esc(i.NAME || i.ID) + (i.PART_OF && DATA.byId.get(i.PART_OF) ? "<small>" + esc(L("partOf") + " " + DATA.byId.get(i.PART_OF).NAME) + "</small>" : "") + "</button></li>").join("") + "</ul>";
    }).join("");
    openSheetHtml(html, body => {
      body.querySelectorAll("[data-id]").forEach(b => b.addEventListener("click", () => goTo(DATA.byId.get(b.dataset.id))));
      const ct = body.querySelector("[data-clear-tags]"); if (ct) ct.addEventListener("click", () => { setTags([], true); openPlaceList(); });
    }, "open");
    const first = $("sheetBody").querySelector("button"); if (first) first.focus();
  }
  function openLegend(anchor, cats, kinds) {
    const sw = (color, shape, key, glyph) => { const clip = clipFor(shape); return '<span class="lg-mk" style="background:' + esc(color) + (clip ? ";clip-path:" + clip : "") + '">' + (glyph ? '<svg viewBox="0 0 24 24">' + GLYPHS[glyph] + "</svg>" : key && DATA.icons.icons[key] ? '<img src="' + iconDataUrl(key, 40) + '" alt="">' : "") + "</span>"; };
    showMenu(anchor, () => '<div class="menu-title">' + esc(L("legend")) + "</div>" +
      cats.map(c => '<div class="menu-item lg-row">' + sw(c.COLOR || "#888", c.SHAPE, c.ICON) + esc(c.LABEL || c.CODE) + "</div>").join("") +
      kinds.map(k => '<div class="menu-item lg-row">' + sw(FIXED[k].color, "", "", FIXED[k].glyph) + esc(k === "story" ? L("story") : L("photoSpot")) + "</div>").join(""), () => {});
  }

  function roundBtn(label, path, onClick, extra) {
    const b = document.createElement("button"); b.type = "button"; b.className = "round" + (extra ? " round-" + extra : "");
    b.setAttribute("aria-label", label); b.title = label;
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + path + "</svg>";
    b.addEventListener("click", onClick); return b;
  }
  function pillBtn(label, onClick) { const b = document.createElement("button"); b.type = "button"; b.className = "pill"; b.textContent = label; b.addEventListener("click", onClick); return b; }

  function renderControls() {
    const zones = { TOP: "zoneTop", TOP2: "zoneTop2", TOP3: "zoneTop3", LEFT: "zoneLeft", RIGHT: "zoneRight", BOTTOM: "zoneBottom" };
    const placed = new Set();
    // Tags came later than the rest: a layout that never mentions them gets the button just before Categories
    // (or in the second row), unless it was switched off with TAG_BUTTON = no.
    const lists = {}; Object.keys(zones).concat("MORE").forEach(z => { lists[z] = zoneList(z); });
    if (String(SITE.TAG_BUTTON || "").toLowerCase() !== "no" && !Object.keys(lists).some(z => lists[z].includes("tags"))) {
      const z = Object.keys(zones).find(k => lists[k].includes("categories")) || "TOP2";
      const at = lists[z].indexOf("categories"); lists[z].splice(at < 0 ? lists[z].length : at, 0, "tags");
    }
    Object.keys(zones).forEach(z => {
      const box = $(zones[z]); box.innerHTML = "";
      const names = lists[z];
      if (EMBED && z === "TOP2") names.push("openfull");
      if (EVENT && z === "TOP3" && RENDER.eventbanner) names.unshift("eventbanner");
      names.forEach(n => {
        if (n === "spacer") { if (box.children.length) { const sp = document.createElement("span"); sp.className = "spacer"; box.appendChild(sp); } return; }
        if (placed.has(n) || !RENDER[n]) return;
        const el = RENDER[n](z); if (!el) return;
        placed.add(n); box.appendChild(el);
      });
      while (box.lastElementChild && box.lastElementChild.classList.contains("spacer")) box.lastElementChild.remove();
      box.hidden = !box.children.length;
    });
    $("zoneBottom").classList.toggle("phone-only", String(SITE.BOTTOM_ON || "").toLowerCase() !== "all");
    if (!placed.has("search")) $("zoneTop").prepend(RENDER.search("TOP"));   // the badge and search are always reachable
    $("zoneTop").hidden = false;
  }

  // Categories marked START_OFF (like Food or Lodging on a history map) start switched off for each visitor, once.
  // A visitor who turns one on keeps it on; a category marked later still starts off for them the first time.
  function startOff() {
    const off = [...DATA.cats.values()].filter(c => yes(c.START_OFF)).map(c => c.CODE), seen = new Set(store.get("off_seen", []));
    if (STILL) { off.forEach(c => HIDDEN.add(c)); return; }
    const fresh = off.filter(c => !seen.has(c)); if (!fresh.length) return;
    fresh.forEach(c => HIDDEN.add(c)); store.set("hidden_cats", [...HIDDEN]); store.set("off_seen", [...seen, ...fresh]);
  }
  function saveHidden() { store.set("hidden_cats", [...HIDDEN]); refreshMarkerVisibility(); renderControls(); refreshOpenMenu(); }

  // Pop-up menus
  let menuRefresh = null;
  function closeMenus() { $("menuPop").hidden = true; $("searchResults").hidden = true; menuRefresh = null; if (SEARCH_HL) { SEARCH_HL = false; highlight(null); } }
  function refreshOpenMenu() { if (menuRefresh && !$("menuPop").hidden) menuRefresh(); }
  function placePop(pop, anchor) {
    const r = anchor.getBoundingClientRect();
    pop.hidden = false;
    const w = pop.offsetWidth, h = pop.offsetHeight;
    let left = Math.min(Math.max(8, r.right - w), innerWidth - w - 8);
    let top = r.bottom + 8; if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 8);
    pop.style.left = left + "px"; pop.style.top = top + "px";
  }
  function showMenu(anchor, html, wire) {
    const pop = $("menuPop");
    const draw = () => { pop.innerHTML = html(); wire(pop); placePop(pop, anchor); };
    menuRefresh = draw; draw();
    const f = pop.querySelector("button"); if (f) f.focus({ preventScroll: true });
  }
  function openMapStyleMenu(anchor) {
    const us = IN_US() || !map;
    const opts = [["standard", L("standard"), true], ["topo", L("topo"), us], ["aerial", L("aerial"), us || !!SITE.LOCAL_IMAGERY_URL]].filter(o => o[0] !== "aerial" || yes(SITE.AERIAL_BUTTON, true));
    showMenu(anchor, () => '<div class="menu-title">' + esc(L("mapStyle")) + "</div>" + opts.map(([k, lab, ok]) =>
      '<button type="button" class="menu-item' + (STYLE_MODE === k ? " on" : "") + '" data-k="' + k + '"' + (ok ? "" : ' disabled title="' + esc(L("usOnly")) + '"') + ">" + esc(lab) + (STYLE_MODE === k ? '<span class="tick">✓</span>' : "") + "</button>").join(""),
      pop => pop.querySelectorAll("[data-k]").forEach(b => b.addEventListener("click", () => { setBaseStyle(b.dataset.k); store.set("mapstyle", b.dataset.k); closeMenus(); })));
  }
  function openCategoryMenu(anchor, cats) {
    const main = cats.filter(c => !startsOff(c)), extra = cats.filter(startsOff);
    const row = c => '<button type="button" class="menu-item" data-c="' + esc(c.CODE) + '"><span class="dot" style="background:' + esc(c.COLOR || "#888") + '"></span>' + esc(c.LABEL || c.CODE) + (HIDDEN.has(c.CODE) ? "" : '<span class="tick">✓</span>') + "</button>";
    showMenu(anchor, () => '<div class="menu-title">' + esc(L("categories")) + "</div>" +
      '<button type="button" class="menu-item" data-all="1">' + esc(L("all")) + (main.some(c => HIDDEN.has(c.CODE)) ? "" : '<span class="tick">✓</span>') + "</button>" + main.map(row).join("") +
      (spotsChip() || extra.length ? '<div class="menu-title">' + esc(L("alsoShow")) + "</div>" +
        (spotsChip() ? '<button type="button" class="menu-item" data-spots="1"><span class="dot" style="background:' + FIXED.story.color + '"></span>' + esc(L("storiesSpots")) + (SPOTS_ON ? '<span class="tick">✓</span>' : '<small style="margin-left:auto;opacity:.6">when zoomed in</small>') + "</button>" : "") + extra.map(row).join("") : ""),
      pop => {
        pop.querySelector("[data-all]").addEventListener("click", () => { main.forEach(c => HIDDEN.delete(c.CODE)); saveHidden(); });
        const sp = pop.querySelector("[data-spots]"); if (sp) sp.addEventListener("click", () => { setSpotsOn(!SPOTS_ON); closeMenus(); });
        pop.querySelectorAll("[data-c]").forEach(b => b.addEventListener("click", () => { const c = b.dataset.c; HIDDEN.has(c) ? HIDDEN.delete(c) : HIDDEN.add(c); saveHidden(); }));
      });
  }
  function openTagMenu(anchor) {
    // the Tags button is redrawn with its count after every tap, so the menu follows whichever button is on screen now
    const live = { getBoundingClientRect: () => ((anchor.isConnected ? anchor : document.querySelector(".pill-tags")) || $("zoneRight")).getBoundingClientRect() };
    showMenu(live, () => {
      const list = tagsInUse(), groups = new Map();
      list.forEach(t => { if (!groups.has(t.group)) groups.set(t.group, []); groups.get(t.group).push(t); });
      return '<div class="menu-title">' + esc(L("tags")) + "</div>" +
        '<button type="button" class="menu-item" data-all="1">' + esc(L("tagsAll")) + (TAG_ON.size ? "" : '<span class="tick">✓</span>') + "</button>" +
        [...groups.entries()].map(([g, ts]) => (g && groups.size > 1 ? '<div class="menu-sub">' + esc(g) + "</div>" : "") + ts.map(t =>
          '<button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="' + TAG_ON.has(t.code) + '" data-t="' + esc(t.code) + '">' + esc(t.label) + '<small class="menu-n">' + t.n + "</small>" + (TAG_ON.has(t.code) ? '<span class="tick">✓</span>' : '<span class="tick tick-off"></span>') + "</button>").join("")).join("");
    }, pop => {
      pop.querySelector("[data-all]").addEventListener("click", () => setTags([]));
      pop.querySelectorAll("[data-t]").forEach(b => b.addEventListener("click", () => { const s = new Set(TAG_ON), t = b.dataset.t; s.has(t) ? s.delete(t) : s.add(t); setTags(s); }));
    });
  }
  function openMoreMenu(anchor, names) {
    showMenu(anchor, () => names.map(n => '<button type="button" class="menu-item" data-n="' + n + '">' + esc(MENU_ITEMS[n].label()) + "</button>").join(""),
      pop => pop.querySelectorAll("[data-n]").forEach(b => b.addEventListener("click", () => { closeMenus(); MENU_ITEMS[b.dataset.n].run(); })));
  }

  // Search: names, other names, addresses and text
  // every place matching a search, best first (names that start with it, then names that contain it, then the rest)
  function matchItems(q) {
    q = String(q || "").trim().toLowerCase(); if (!q) return [];
    const words = q.split(/\s+/);
    return DATA.items.map(it => {
      const name = (it.NAME || "").toLowerCase(), hay = [name, it.OTHER_NAMES, it.ADDRESS, it.TEXT, it.BLURB, (DATA.cats.get(it.CATEGORY) || {}).LABEL, it.tagList.map(tagLabel).join(" ")].join(" ").toLowerCase();
      if (!words.every(w => hay.includes(w))) return null;
      return { it, score: name.startsWith(q) ? 0 : name.includes(q) ? 1 : 2 };
    }).filter(Boolean).sort((a, b) => a.score - b.score || (a.it.NAME || "").localeCompare(b.it.NAME || ""));
  }
  // While typing, the matches light up on the map and everything else dims; it lifts when the search closes without a pick.
  let SEARCH_HL = false;
  function searchGlow(list) {
    const ids = list.map(shownId).filter(Boolean);
    if (ids.length) { highlight(ids); SEARCH_HL = true; } else if (SEARCH_HL) { SEARCH_HL = false; highlight(null); }
  }
  // All of a search's matches (or a category): listed in the card, lit on the map, and the map fitted to them
  function showMatches(title, list) {
    SEARCH_HL = false;
    openPickList(title, list);
    fitIds(list.map(shownId).filter(Boolean));
  }
  function fitIds(ids) {
    const its = [...new Set(ids)].map(id => DATA.byId.get(id)).filter(i => i && i.hasPos), pts = its.map(i => [i.lng, i.lat]);
    if (!map || !pts.length) return;
    const own = !!DATA.map.backdrop;
    if (pts.length === 1) map.easeTo({ center: pts[0], zoom: own ? closeZoom(its[0]) : Math.max(map.getZoom(), 15), padding: { bottom: sheetPad(), top: 120, left: desktop() ? 420 : 0, right: 0 }, duration: REDUCED ? 0 : 600 });
    else map.fitBounds(boundsOf(pts), { padding: { top: 150, bottom: sheetPad(), left: desktop() ? 460 : 60, right: 60 }, maxZoom: own ? 21 : 16, duration: REDUCED ? 0 : 600 });
  }
  function runSearch(q) {
    const box = $("searchResults"), raw = String(q || "").trim();
    q = raw.toLowerCase();
    if (!q) { box.hidden = true; if (SEARCH_HL) { SEARCH_HL = false; highlight(null); } return; }
    const words = q.split(/\s+/);
    const all = matchItems(q), scored = all.slice(0, 8), onMap = all.map(x => x.it).filter(it => shownId(it));
    searchGlow(onMap);
    // categories whose name matches: tapping one lights up everything in it
    const catHits = [...DATA.cats.values()].map(c => ({ c, list: DATA.items.filter(i => i.CATEGORY === c.CODE && shownId(i)) }))
      .filter(x => x.list.length && words.every(w => String(x.c.LABEL || x.c.CODE).toLowerCase().includes(w))).slice(0, 2);
    const catHtml = catHits.map(x => '<button type="button" role="option" class="result" data-cat="' + esc(x.c.CODE) + '"><span class="m-dot" style="background:' + esc(x.c.COLOR || "#888") + '"></span><span><b>' + esc(x.c.LABEL || x.c.CODE) + "</b><small>" + esc(L("inCategory", { n: x.list.length })) + "</small></span></button>").join("");
    const allHtml = onMap.length > 1 ? '<button type="button" role="option" class="result r-all" data-all="1"><span class="m-dot m-all"></span><span><b>' + esc(L("showAll", { n: onMap.length })) + "</b></span></button>" : "";
    // happenings and tours are found too
    const extra = [];
    const H = window.ETSHappenings, T = window.ETSTours;
    if (H) H.list.forEach(h => { const hay = [h.name, h.tag, h.text].join(" ").toLowerCase(); if (words.every(w => hay.includes(w))) extra.push({ kind: "happening", id: h.id, name: h.name, sub: L("happening"), color: h.color }); });
    if (T) T.list.filter(t => !T.isOpen || T.isOpen(t.id)).forEach(t => { const hay = [t.title, t.summary, t.intro].join(" ").toLowerCase(); if (words.every(w => hay.includes(w))) extra.push({ kind: "tour", id: t.id, name: t.title, sub: t.type === "trail" ? L("trail") : L("tour"), color: "" }); });
    // tags whose name matches: tapping one filters the map to it
    const tagHits = tagsInUse().filter(t => words.every(w => t.label.toLowerCase().includes(w))).slice(0, 3);
    const tagHtml = tagHits.map(t => '<button type="button" role="option" class="result" data-tag="' + esc(t.code) + '"><span class="m-dot m-tag"></span><span><b>' + esc(t.label) + "</b><small>" + esc(L("tagWord") + " · " + (t.n === 1 ? L("tagCountOne") : L("tagCount", { n: t.n }))) + "</small></span></button>").join("");
    const extraHtml = extra.slice(0, 5).map(x => '<button type="button" role="option" class="result" data-x="' + x.kind + '" data-xid="' + esc(x.id) + '"><span class="m-dot' + (x.kind === "tour" ? " m-route" : "") + '" style="background:' + esc(x.color || "var(--accent)") + '"></span><span><b>' + esc(x.name) + "</b><small>" + esc(x.sub) + "</small></span></button>").join("");
    box.innerHTML = scored.length || extra.length || tagHits.length || catHits.length ? allHtml + tagHtml + catHtml + scored.map(({ it }) => {
      const sub = [kindLabel(it), (DATA.cats.get(it.CATEGORY) || {}).LABEL, it.PART_OF && DATA.byId.get(it.PART_OF) ? L("partOf") + " " + DATA.byId.get(it.PART_OF).NAME : ""].filter(Boolean).join(" · ");
      return '<button type="button" role="option" class="result" data-id="' + esc(it.ID) + '"><span class="m-dot" style="background:' + esc(colorFor(it)) + '"></span><span><b>' + esc(it.NAME || it.ID) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span></button>";
    }).join("") + extraHtml : '<div class="empty">' + esc(L("noResults")) + "</div>";
    box.querySelectorAll("[data-all]").forEach(b => b.addEventListener("click", () => { closeMenus(); $("searchInput").blur(); showMatches(L("matchesFor", { n: onMap.length, q: raw }), onMap); }));
    box.querySelectorAll("[data-cat]").forEach(b => b.addEventListener("click", () => {
      const x = catHits.find(y => y.c.CODE === b.dataset.cat); closeMenus(); $("searchInput").blur(); if (x) showMatches(x.c.LABEL || x.c.CODE, x.list);
    }));
    box.querySelectorAll("[data-tag]").forEach(b => b.addEventListener("click", () => {
      closeMenus(); $("searchInput").value = ""; $("searchInput").blur();
      if (SHEET.state !== "closed") closeSheet();
      setTags([b.dataset.tag]);
    }));
    box.querySelectorAll("[data-x]").forEach(b => b.addEventListener("click", () => {
      closeMenus(); $("searchInput").blur();
      if (b.dataset.x === "happening") { const h = window.ETSHappenings.list.find(x => x.id === b.dataset.xid); if (h) window.ETSHappenings.openOne(h); }
      else window.ETSTours.overview(b.dataset.xid);
    }));
    box.querySelectorAll("[data-id]").forEach(b => b.addEventListener("click", () => {
      const it = DATA.byId.get(b.dataset.id); closeMenus(); $("searchInput").blur(); goTo(it);
    }));
    const anchor = document.querySelector(".ctl-search");
    const r = anchor.getBoundingClientRect();
    box.style.left = r.left + "px"; box.style.top = (r.bottom + 8) + "px"; box.style.width = Math.max(260, r.width) + "px";
    box.hidden = false;
  }
  // On a floor plan, places sit close together (a row of arcade machines, cases in a gallery): zoom in until the nearest
  // neighbor on the same floor is about 110 pixels away, so the place stands out with one or two beside it.
  function closeZoom(it) {
    const z0 = map.getZoom(), fl = v => String(v || "").toLowerCase().split(/[|,;]/).map(s => s.trim()).filter(Boolean), mine = fl(it.FLOOR);
    const same = o => { const f = fl(o.FLOOR); return !mine.length || !f.length || f.some(x => mine.includes(x)); };
    const p = map.project([it.lng, it.lat]); let d = Infinity;
    DATA.items.forEach(o => { if (o === it || !o.hasPos || !same(o) || (o.PART_OF && o.PART_OF !== it.PART_OF && o.PART_OF !== it.ID)) return; const q = map.project([o.lng, o.lat]), k = Math.hypot(q.x - p.x, q.y - p.y); if (k > 0.5 && k < d) d = k; });
    const want = isFinite(d) ? z0 + Math.log2(110 / d) : z0 + 1.5;
    return Math.max(z0, Math.min(21, want));
  }
  function goTo(it, how) {
    if (!it) return;
    if (it.CATEGORY && HIDDEN.has(it.CATEGORY)) { HIDDEN.delete(it.CATEGORY); saveHidden(); }
    if (!tagOk(it)) setTags([], true);      // a place hidden by the tag filter shows again
    if (it.PART_OF) OPEN_GROUP = DATA.byId.get(it.PART_OF);
    else if (it.members.length) OPEN_GROUP = it;
    else OPEN_GROUP = null;
    refreshMarkerVisibility();
    // something with no spot of its own (a product on a shelf, a vendor's item, a game in a row) goes to the group it's in
    const at = it.hasPos ? it : (it.PART_OF && DATA.byId.get(it.PART_OF)) || it;
    if (map && at.hasPos) map.easeTo({ center: [at.lng, at.lat], zoom: DATA.map.backdrop ? closeZoom(at) : isCommunity(at) ? Math.max(map.getZoom(), 14) : Math.max(map.getZoom(), 16), padding: { bottom: sheetPad(), top: 120, left: desktop() ? 420 : 0, right: 0 }, duration: REDUCED ? 0 : 700 });
    document.dispatchEvent(new CustomEvent("ets:goto", { detail: { item: it.FLOOR || it.hasPos ? it : at } }));   // an indoor plan switches to the item's floor (or its group's)
    openCard(it, how);
  }

  // About panel (the "Event" or focus button)
  function openAbout() {
    closeMenus();
    const place = (SITE.PLACE || "").trim();
    const title = (SITE.EVENT_TITLE || L("about")).split("{PLACE}").join(place);
    SHEET.item = null; setSel(null);
    $("sheetBody").innerHTML = '<div class="c-head"><h2 class="c-title">' + esc(title) + "</h2></div>" +
      (DATA.items.length ? "" : '<div class="c-empty"><b>' + esc(L("emptyTitle")) + "</b><br>" + esc(L("emptyText")) + "</div>") +
      '<div class="c-text">' + paragraphs((SITE.EVENT_TEXT || "").split("{PLACE}").join(place)) + "</div>";
    setSheet(desktop() ? "open" : "open");
  }

  // Share links
  function setUrl(p) {
    const u = new URL(location.href);
    Object.keys(p).forEach(k => p[k] == null ? u.searchParams.delete(k) : u.searchParams.set(k, p[k]));
    try { history.replaceState(null, "", u.toString()); } catch (e) { /* some embeds block this: fine */ }
  }
  async function shareLink(it) {
    const u = new URL(location.href);
    u.searchParams.delete("embed");
    if (it) u.searchParams.set("place", it.ID); else u.searchParams.delete("place");
    const title = it ? (it.NAME || it.ID) : document.title;
    if (navigator.share) { try { await navigator.share({ title, url: u.toString() }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(u.toString()); toast(L("linkCopied")); }
    catch (e) { prompt(L("share"), u.toString()); }
  }
  let toastTimer = null;
  function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2200); }

  function showDebug() {
    const d = $("debug"); d.hidden = false;
    d.innerHTML = "<b>Problems found (" + problems.length + ")</b><ol>" + problems.map(p => "<li>" + esc(p) + "</li>").join("") + "</ol>";
  }

  /* ---------- Feature files ----------
     Extras (Happenings now; Tours, Passport and others later) live in their own files in app/ and only
     load when the site has something for them. They use this small set of tools from the core. */
  const API = {
    get SITE() { return SITE; }, DATA, RENDER, MENU_ITEMS, Q, REDUCED, get EVENT() { return EVENT; }, BASE,
    L, words: w => Object.keys(w).forEach(k => { if (!(k in WORDS)) WORDS[k] = w[k]; }),
    esc, yes, store, mediaUrl, svgI, colorFor, toast, warn, setUrl, goTo, highlight, renderControls,
    openSheetHtml, closeSheet, setSheet, get sheetState() { return SHEET.state; }, set onSheetClose(f) { SHEET.onClose = f; },
    get map() { return map; },
    onStyle(f) { STYLE_HOOKS.push(f); if (map && STYLE_READY) { try { f(map); } catch (e) { warn(e.message); } } },   // a feature that loads after the style arrived still gets its layers
    setPeek(px) { const sh = $("sheet"); if (px) sh.style.setProperty("--sheet-peek", px + "px"); else sh.style.removeProperty("--sheet-peek"); },
    setTouring(on) { touringNow = !!on; cluster(); document.body.classList.toggle("touring", !!on); if (on) { closeMenus(); OPEN_GROUP = null; refreshMarkerVisibility(); } },
    openCard, closeMenus, boundsOf, sheetPad, desktop, getCSV, getJSON, dataUrl, iconDataUrl, clipFor, GLYPHS, FIXED, ICON, openLightbox, loadFeature: n => loadFeature(n),
    addFilter(f) { FILTERS.push(f); }, refreshMarkers: () => refreshMarkerVisibility(), markerEl: id => (MARKERS.get(id) || {}).el,
    setHome(f) { HOME_OVERRIDE = f; }, get deepLink() { return DEEP; }, get still() { return STILL; }, goHome: a => goHome(a), set noRealPlace(v) { NO_REAL_PLACE = !!v; }, get noRealPlace() { return NO_REAL_PLACE; },
    EMBED, SAFE, DEBUG, get NIGHT() { return NIGHT; }, get styleMode() { return STYLE_MODE; }, groupOf: it => it.PART_OF ? DATA.byId.get(it.PART_OF) : null,
    get openItem() { return SHEET.item; }, fixed: k => FIXED[k],
    fitTo: ids => fitIds(ids), showMatches: (title, ids) => showMatches(title, ids.map(id => DATA.byId.get(id)).filter(Boolean)), matchItems: q => matchItems(q).map(x => x.it),
  };
  const STARTERS = [];
  let STARTED = false;
  API.onStart = f => { if (STARTED) { try { f(); } catch (e) { warn(e.message); } } else STARTERS.push(f); };     // runs once the map is ready
  window.ETSCore = API;
  function loadFeature(name) {
    return new Promise(res => {
      const sc = document.createElement("script"); sc.src = "app/" + name + ".js";
      sc.onload = res; sc.onerror = () => { warn("app/" + name + ".js couldn't load, so that part is skipped."); res(); };
      document.head.appendChild(sc);
    });
  }

  /* ---------- 8. Start-up ---------- */
  async function start() {
    initTheme();
    await loadAll();
    applyLook();
    startOff();
    if (window.ETS_LIB) await window.ETS_LIB;       // the map library, from this site or unpkg
    makeMap();
    // Extras load only when the site has something for them (and never in safe mode)
    // The extras are fetched all at once, while the markers are drawn, instead of one after another.
    // An indoor plan comes first because it decides which floor's markers show and whether Near Me applies.
    let extras = Promise.resolve();
    if (SAFE) await loadLater();
    if (!SAFE) {
      if (DATA.map.backdrop) await loadFeature("interiors");
      await loadLater();
      const want = [];
      if (DATA.happenings.length) want.push("happenings");
      if (DATA.routes.length) want.push("tours");
      if ((DATA.map.overlays || []).length && yes(SITE.OVERLAY_SLIDER, true)) want.push("oldmaps");
      if (!NO_REAL_PLACE && yes(SITE.NEAR_ME, true)) want.push("nearme");
      if (yes(SITE.PASSPORT, false) && !EMBED) want.push("passport");
      extras = Promise.all(want.map(loadFeature));
    }
    renderControls();
    wireSheet();
    buildMarkers();
    const skip = $("skipList"); if (skip) { skip.textContent = L("skipList"); skip.addEventListener("click", e => { e.preventDefault(); openPlaceList(); }); }
    await extras;
    renderControls();
    document.addEventListener("click", e => {
      // (a menu redraws itself after a tap, so a tapped button that's no longer on the page was inside the menu)
      if (e.target.isConnected && !e.target.closest(".pop, .ctl-search, .round, .pill")) closeMenus();
    });
    // Deep links: ?place=ID (older links used ?spot= or ?site=), ?cat=CODE shows only that category, ?tag=CODE only that tag.
    // ?site= (the old QR signs) and &qr=1 count as scanning the place's QR sign.
    const want = Q.get("place") || Q.get("spot") || Q.get("site");
    const viaQR = !!Q.get("site") || Q.get("qr") === "1";
    const cat = Q.get("cat");
    if (cat && DATA.cats.has(cat)) { HIDDEN = new Set([...DATA.cats.keys()].filter(c => c !== cat)); refreshMarkerVisibility(); renderControls(); }
    const tagParam = String(Q.get("tag") || "").split(/[|,]/).map(s => s.trim()).filter(t => t && DATA.items.some(i => i.tagList.includes(t)));       // ?tag=furniture|tools
    if (tagParam.length) setTags(tagParam, true);
    const came = String(Q.get("came") || "").toLowerCase();     // stepping out of an interior: back to the place it belongs to
    const target = (want && DATA.byId.get(want)) || (!want && came && !EVENT ? DATA.items.find(i => String(i.INSIDE || "").toLowerCase() === came) : null);
    if (want && !target) warn("The link asked for " + want + ", which isn't on this map.");
    const go = () => {
      // ?show=ID|ID (the website's Search block: See All on the Map) or ?find=words: those places listed and lit up
      const find = String(Q.get("find") || "").trim(), showIds = String(Q.get("show") || "").split("|").map(x => x.trim()).filter(Boolean);
      const found = (showIds.length ? showIds.map(id => DATA.byId.get(id)).filter(Boolean) : find ? matchItems(find).map(x => x.it) : []).filter(it => shownId(it));
      const deep = !!target || !!Q.get("happening") || !!Q.get("tour") || found.length > 0; DEEP = deep;
      fitStart(deep);
      if (target) goTo(target, viaQR ? "qr" : "view"); else if (found.length) showMatches(find ? L("matchesFor", { n: found.length, q: find }) : L("includes", { n: found.length }), found);
      else if (!DATA.items.length && !DATA.happenings.length) openAbout();
      else if (tagParam.length) setTags(tagParam);         // a ?tag= link opens on just those places
      STARTED = true; STARTERS.splice(0).forEach(f => { try { f(); } catch (e) { warn(e.message); } });
      bridge(); try { setTabIcon(); } catch (e) { /* fine */ }
      // the welcome screen: skipped in embeds, safe mode, and for visitors who arrive by a QR code or a shared link
      if (!SAFE && !EMBED && Q.get("intro") !== "0" && (Q.get("intro") === "1" || (!deep && !Q.get("event") && yes(SITE.WELCOME, true) && DATA.items.length))) loadFeature("welcome");
    };
    const ready = () => {
      if (STYLE_MODE !== "standard" && !IN_US() && !(STYLE_MODE === "aerial" && SITE.LOCAL_IMAGERY_URL)) setBaseStyle("standard");
      go();
    };
    if (map) { if (MAP_LOADED) ready(); else map.once("load", ready); }     // the map may already have loaded while the extras were fetched
    else go();
    if (EVENT) document.body.dataset.event = EVENT.name;
    if (DEBUG) showDebug();
    window.ETS = { SITE, DATA, map: () => map, problems, openCard, goTo };
    window.ETSCore && (window.ETSCore.iconDataUrl = iconDataUrl);
  }
  /* ---------- 9. Talking to the page this map is embedded in ----------
     Only when the map is inside another page (an iframe). The page can send:
       { ets: 1, cmd: "show",  id: "ITEM_ID" }   open a place (switches floors on an indoor plan)
       { ets: 1, cmd: "tour",  id: "TOUR_ID" }   start a tour        ("tourInfo" shows its overview instead)
       { ets: 1, cmd: "floor", id: "ground" }    change floors
       { ets: 1, cmd: "home" } / { ets: 1, cmd: "close" } / { ets: 1, cmd: "back" } (one step back, like the browser's Back)
     and hears back { ets: 1, type: "ready" | "open" | "floor", ... }. Commands only move the visitor around the map,
     and only the page that holds this map can send them. Everything reported back is already public in data/. */
  function bridge() {
    if (window.parent === window) return;
    const post = m => { try { window.parent.postMessage(Object.assign({ ets: 1 }, m), "*"); } catch (e) { /* fine */ } };
    window.addEventListener("message", e => {
      if (e.source !== window.parent) return;
      const m = e.data; if (!m || m.ets !== 1 || typeof m.cmd !== "string") return;
      const id = m.id == null ? "" : String(m.id), T = window.ETSTours;
      if (m.cmd === "show") { const it = DATA.byId.get(id); if (it) { closeMenus(); goTo(it, "view"); } else warn("The page asked for " + id + ", which isn't on this map."); }
      else if (m.cmd === "tour" || m.cmd === "tourInfo") { if (T && T.has(id)) { closeMenus(); if (m.cmd === "tour") T.start(id); else T.overview(id); } else warn("The page asked for tour " + id + ", which isn't on this map."); }
      else if (m.cmd === "floor") { if (window.ETSInterior) window.ETSInterior.setFloor(id); }
      else if (m.cmd === "home") { closeMenus(); closeSheet(); goHome(true); }
      else if (m.cmd === "close") closeSheet();
      else if (m.cmd === "back") history.back();
    });
    document.addEventListener("ets:goto", e => post({ type: "open", id: e.detail.item.ID }));
    document.addEventListener("ets:floor", e => post({ type: "floor", id: e.detail.id, name: e.detail.name }));
    post({ type: "ready", url: location.href, place: SITE.PLACE || "", event: EVENT ? EVENT.name : "", title: EVENT ? EVENT.title : (SITE.PLACE || ""), items: DATA.items.length,
      tours: window.ETSTours ? window.ETSTours.list.map(t => ({ id: t.id, title: t.title, type: t.type })) : [],
      floors: window.ETSInterior ? window.ETSInterior.floors.map(f => ({ id: f.id, name: f.name })) : [] });
  }
  start().catch(e => { warn("The map couldn't start: " + e.message); console.error(e); });
})();
