/* ETS Community Map: ed-core.js
   The editor's foundation: loading the data files, keeping changes in this browser, the map, the panels,
   the form pieces every panel uses, photo shrinking, the data check, Publish (GitHub or ZIP) and Restore.
   The editor only ever writes data files and media. It never changes code.

   Plain-language guide:
     1. Helpers           2. The data files and changes       3. Photos and other uploads (kept until Publish)
     4. The map           5. Panels and the form pieces       6. The data check
     7. Publish, ZIP and Restore                               8. Start-up */
(function () {
  "use strict";
  const ED = window.ETSEditor = {};

  /* ---------- 1. Helpers ---------- */
  const Q = new URLSearchParams(location.search);
  // storage is labeled with this map's folder: every map on one GitHub account shares the browser's storage
  const SCOPE = location.pathname.replace(/[^/]*$/, "");
  const KEY = k => "ets:" + SCOPE + ":" + k;
  ED.key = KEY;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const yes = (v, d) => (v == null || v === "") ? !!d : /^(yes|y|true|1|on)$/i.test(String(v).trim());
  const slug = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  function parseCSV(text) {
    text = String(text || "").replace(/^﻿/, "");
    const rows = []; let row = [], field = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(field); rows.push(row); row = []; field = ""; }
      else field += c;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    const head = (rows.shift() || []).map(h => h.trim()).filter((h, i, a) => h || i < a.length - 1);
    const data = rows.filter(r => r.some(v => String(v).trim() !== "")).map(r => { const o = {}; head.forEach((h, i) => { if (h) o[h] = r[i] == null ? "" : String(r[i]); }); return o; });
    return { cols: head.filter(Boolean), rows: data };
  }
  const cell = v => { v = v == null ? "" : String(v); return /[",\r\n]/.test(v) || /^\s|\s$/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  function toCSV(cols, rows) { return [cols.map(cell).join(",")].concat(rows.map(r => cols.map(c => cell(r[c])).join(","))).join("\r\n") + "\r\n"; }
  ED.esc = esc; ED.yes = yes; ED.slug = slug; ED.parseCSV = parseCSV; ED.toCSV = toCSV; ED.Q = Q;

  let toastT = 0;
  ED.toast = (msg, ms) => { const t = $("edToast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 2600); };

  /* ---------- 2. The data files and changes ---------- */
  const SAMPLE = (Q.get("sample") || "").replace(/[^a-z0-9_-]/gi, "");
  const BASE = SAMPLE ? "samples/" + SAMPLE + "/" : "";
  const EVENT = (Q.get("event") || "").replace(/[^a-z0-9_-]/gi, "").toLowerCase() || null;
  ED.BASE = BASE; ED.EVENT = EVENT; ED.SAMPLE = SAMPLE;
  const COLS = {
    "site.csv": ["KEY", "VALUE"],
    "items.csv": ["ID", "KIND", "PART_OF", "NAME", "OTHER_NAMES", "ADDRESS", "YEAR_START", "YEAR_END", "LAT", "LONG", "CATEGORY", "MAJOR", "TEXT", "BLURB", "SOURCE", "CREDIT", "SERIES", "ORDER", "CHECKIN", "RADIUS", "INSIDE", "FLOOR", "ICON", "ICON_COLOR", "EFFECT", "WEBSITE", "PHONE", "HOURS", "ORG", "SHAPE", "SHOW_MEMBERS", "MEMORY_LINK", "TAGS", "STAFF_NOTE", "COMMUNITY"],
    "categories.csv": ["CODE", "LABEL", "COLOR", "ICON", "SHAPE", "FILL", "FILL_COLOR", "FILL_COLOR2", "RANKED", "START_OFF", "COMMUNITIES", "FULL_SIZE"],
    "media.csv": ["ITEM_ID", "ORDER", "KIND", "FILE", "THUMB", "CAPTION", "CREDIT", "TRANSCRIPT", "SECONDS", "ANIMATION"],
    "passport.csv": ["TYPE", "ID", "TITLE", "CATEGORY", "ICON", "STARS", "RANKS", "NEEDS", "HINT", "BUTTON", "SCOPE", "TARGET", "COUNT", "REWARD", "CODE", "ORDER"],
    "tags.csv": ["CODE", "LABEL", "GROUP"],
    "happenings.csv": ["ID", "NAME", "TAG", "COLOR", "TEXT", "FEATURES", "TOUR_ID", "LINK", "LINK_TEXT", "ENABLED", "REPEAT", "START", "END", "START_DAY", "END_DAY", "DAYS", "START_TIME", "END_TIME", "SOON_DAYS", "FOLDER", "KIND", "PUBLIC"]
  };
  const JSON_BLANK = { "map.json": () => ({ outline: null, overlays: [], backdrop: null }), "icons.json": () => ({ icons: {}, shapes: {} }), "routes.geojson": () => ({ type: "FeatureCollection", features: [] }), "website.json": () => ({}) };
  const FILES = ["site.csv", "items.csv", "categories.csv", "media.csv", "map.json", "icons.json", "routes.geojson", "passport.csv", "happenings.csv", "tags.csv", "website.json"];      // website.json: the group's website (website.html)
  ED.FILES = FILES;
  const F = {};            // name -> { name, kind, cols, rows | data, orig (published text), text (current), path }
  let eventInfo = null;    // event.json when designing an event
  ED.F = F;

  const eventDir = () => BASE + "events/" + EVENT + "/";
  function pathFor(name) {
    if (EVENT && eventInfo && (eventInfo.overrides || []).includes(name)) return eventDir() + "data/" + name;
    return BASE + "data/" + name;
  }
  ED.pathFor = pathFor;
  ED.mediaDir = () => (EVENT ? eventDir() : BASE) + "media/";
  const serialize = f => f.kind === "csv" ? toCSV(f.cols, f.rows) : JSON.stringify(f.data, null, 2) + "\n";
  ED.serialize = serialize;

  async function fetchText(url) {
    try { const r = await fetch(url, { cache: "no-cache" }); return r.ok ? await r.text() : null; } catch (e) { return null; }
  }
  const draftKey = path => KEY("draft:" + path);
  const getDraft = path => { try { return localStorage.getItem(draftKey(path)); } catch (e) { return null; } };
  const setDraft = (path, text) => { try { if (text == null) localStorage.removeItem(draftKey(path)); else localStorage.setItem(draftKey(path), text); } catch (e) { ED.toast("This browser is full, so changes can't be kept here. Publish soon."); } };
  ED.setDraft = setDraft; ED.getDraft = getDraft;
  const getJust = path => { try { return JSON.parse(localStorage.getItem(KEY("published:" + path)) || "null"); } catch (e) { return null; } };
  const setJust = (path, text) => { try { if (text == null) localStorage.removeItem(KEY("published:" + path)); else localStorage.setItem(KEY("published:" + path), JSON.stringify({ text, t: Date.now() })); } catch (e) { /* fine */ } };

  function load1(name, text) {
    const kind = name.endsWith(".csv") ? "csv" : "json";
    const f = { name, kind, path: pathFor(name) };
    if (kind === "csv") {
      const p = parseCSV(text || "");
      const cols = p.cols.length ? p.cols.slice() : (COLS[name] || []).slice();
      (COLS[name] || []).forEach(c => { if (!cols.includes(c)) cols.push(c); });      // older files get the newer columns
      f.cols = cols; f.rows = p.rows;
    } else {
      try { f.data = text ? JSON.parse(text) : JSON_BLANK[name](); } catch (e) { f.data = JSON_BLANK[name](); ED.problems.push(name + " couldn't be read, so it starts empty: " + e.message); }
    }
    return f;
  }
  ED.problems = [];
  async function loadAll() {
    if (EVENT) {
      const t = getDraft(eventDir() + "event.json") || await fetchText(eventDir() + "event.json");
      try { eventInfo = t ? JSON.parse(t) : null; } catch (e) { eventInfo = null; }
      if (!eventInfo) { ED.problems.push("The event folder " + EVENT + " wasn't found. Make it from the Happenings panel first."); eventInfo = { title: EVENT, kind: "event", overrides: [] }; }
      eventInfo.overrides = eventInfo.overrides || [];
      ED.eventOrig = JSON.stringify(eventInfo, null, 2) + "\n";
    }
    await Promise.all(FILES.map(async name => {
      const path = pathFor(name);
      let published = await fetchText(path);
      // GitHub Pages can keep serving the old copy for about 10 minutes after a publish. Until it catches up,
      // the editor uses what it just published, so recent edits never look lost.
      const jp = getJust(path);
      if (jp) { if (published === jp.text || Date.now() - jp.t > 20 * 60000) setJust(path, null); else { published = jp.text; ED.catchingUp = true; } }
      let text = published;
      // an event's site.csv only lists what changes, so the main one is read underneath it
      const draft = getDraft(path);
      const f = load1(name, draft != null ? draft : text);
      f.orig = published == null ? null : serialize(load1(name, published));
      f.raw = published;            // exactly what the website has, to spot someone else's changes before publishing
      f.text = serialize(f);
      if (EVENT && name === "site.csv") {
        const main = load1(name, await fetchText(BASE + "data/site.csv"));
        f.base = {}; main.rows.forEach(r => { f.base[r.KEY] = r.VALUE; });
      }
      F[name] = f;
    }));
    if (FILES.some(n => F[n].orig != null && F[n].text !== F[n].orig) && FILES.some(n => getDraft(F[n].path) != null)) ED.restoredDrafts = true;
  }

  // Every change goes through here: it remembers the old version (for Undo), keeps the new one in this browser, and redraws.
  const UNDO = [];
  ED.change = function (name, fn, label) {
    const f = F[name];
    if (EVENT && !eventInfo.overrides.includes(name)) {          // the first change to a file in an event copies it into the event's folder
      eventInfo.overrides.push(name); f.path = pathFor(name); saveEventInfo();
    }
    UNDO.push({ name, text: f.text, label });
    if (UNDO.length > 60) UNDO.shift();
    fn(f);
    f.text = serialize(f);
    setDraft(f.path, f.text === f.orig ? null : f.text);
    afterChange(name);
  };
  function saveEventInfo() { const t = JSON.stringify(eventInfo, null, 2) + "\n"; setDraft(eventDir() + "event.json", t === ED.eventOrig ? null : t); }
  ED.eventInfo = () => eventInfo; ED.saveEventInfo = saveEventInfo;
  function afterChange(name) {
    ED.data = view();
    ED.refreshMarkers();
    updateCount();
    LISTENERS.forEach(fn => { try { fn(name); } catch (e) { console.error(e); } });
    const s = $("edSaved"); s.hidden = false; s.textContent = "Saved on This Device";
  }
  const LISTENERS = []; ED.onChange = fn => LISTENERS.push(fn);
  ED.undo = function () {
    const u = UNDO.pop(); if (!u) return;
    if (u.name === "*startover") { undoStartOver(u); ED.data = view(); afterChange("all"); rerender(); rerenderInspector(); ED.toast("Undone: Start Over. Everything is back."); return; }
    const f = F[u.name]; const fresh = load1(u.name, u.text); Object.assign(f, { cols: fresh.cols, rows: fresh.rows, data: fresh.data });
    f.text = serialize(f); setDraft(f.path, f.text === f.orig ? null : f.text);
    if (ED.selected && ED.selected.ID) { ED.data = view(); ED.selected = ED.data.byId.get(ED.selected.ID) || null; }
    afterChange(u.name); ED.toast("Undone" + (u.label ? ": " + u.label : ""));
    PANELS[current] && PANELS[current].render && rerender();
    rerenderInspector();
  };
  function changedFiles() {
    const list = FILES.filter(n => F[n].text !== (F[n].orig == null ? serialize(load1(n, null)) : F[n].orig)).map(n => ({ path: F[n].path, text: F[n].text, name: n }));
    if (EVENT) { const t = JSON.stringify(eventInfo, null, 2) + "\n"; if (t !== ED.eventOrig) list.push({ path: eventDir() + "event.json", text: t, name: "event.json" }); }
    EXTRA_FILES.forEach((text, path) => list.push({ path, text, name: path.split("/").pop() }));
    return list;
  }
  const EXTRA_FILES = new Map();     // other text files to publish (a new event folder's event.json)
  ED.addExtraFile = (path, text) => { EXTRA_FILES.set(path, text); setDraft(path, text); updateCount(); };
  /* ---------- your own map: a picture as the whole map, from an upload or the Building Designer ---------- */
  // adds a floor to this map's plan (or gives the floor of that name the new picture); the first one replaces the streets
  ED.useOwnMap = ED.useOwnMap || (async (file, floorName) => {
    let blob = file, ext = (file.name.split(".").pop() || "png").toLowerCase();
    if (!/svg/.test(file.type) && ext !== "svg") { const r = await ED.shrinkPhoto(file, 4096, 0); blob = r.main; ext = r.ext; }
    const base = "plans/" + (slug(file.name.replace(/\.[^.]+$/, "")) || "map"), floors = ((ED.data.map || {}).backdrop || {}).floors || [];
    const name = floors.some(x => x.image === base + "." + ext) ? base + "-" + Date.now().toString(36).slice(-5) + "." + ext : base + "." + ext;
    ED.addPending(ED.mediaDir() + name, blob);
    ED.change("map.json", f => {
      f.data = f.data || {}; const b = f.data.backdrop = f.data.backdrop || { title: "", background: "#F4F1EA", floors: [] }; b.floors = b.floors || [];
      const hit = floorName && b.floors.find(x => String(x.name).toLowerCase() === String(floorName).toLowerCase());
      if (hit) { if (hit.image !== name) ED.dropPending(ED.mediaDir() + hit.image); hit.image = name; } else b.floors.push({ id: "floor" + (b.floors.length + 1), name: floorName || (b.floors.length ? "Floor " + (b.floors.length + 1) : "Ground Floor"), image: name });
    }, "your own map");
  });
  const asFile = plan => new File([plan.blob], (ED.slug(plan.name || "floor") || "floor") + ".png", { type: "image/png" });
  // the designer in a big window, from the setup or the Map panel: Use This Map puts the drawing on the main map
  ED.openDesigner = function (after, cancel) {
    ED.planTarget = async plan => { await ED.useOwnMap(asFile(plan), plan.name || ""); ED.planTarget = null; if (after) after(); else { close(); if (ED.map) ED.show("map"); ED.toast("Your map is in place. Places go on it; publish to put it live.", 6000); } };
    const close = ED.modal("<h2>Create Your Own Map</h2><p class=\"ed-note\">Draw walls, rooms, booths, aisles, paths and labels. When it's ready, press <b>Use This Map</b> at the top. Save JSON keeps the drawing on your computer so you can change it later.</p>" +
      '<iframe class="bld-frame su-bld" src="app/building.html?blank=1" title="Building Designer"></iframe>' + (cancel ? '<div class="ed-btnrow"><button type="button" class="ed-btn" data-back>← Back to the Setup</button></div>' : ""),
      (m, cl) => { const quit = () => { ED.planTarget = null; cl(); if (cancel) cancel(); }; m.querySelector(".ed-x").addEventListener("click", () => { ED.planTarget = null; if (cancel) setTimeout(cancel, 0); }); const bk = m.querySelector("[data-back]"); if (bk) bk.addEventListener("click", quit); }, { full: true });
    return close;
  };
  ED.sendPlan = async function (plan) {
    if (ED.planTarget) { ED.planTarget(plan); return; }
    const folders = ED.interiorFolders ? ED.interiorFolders() : [...new Set(ED.data.items.map(i => i.INSIDE).filter(Boolean))];
    const main = !ED.EVENT;
    if (!folders.length && !main) { ED.modal("<h2>No Interior Yet</h2><p>Make one first: in the editor, open the place it belongs to, then Inside This Place, then Make an Interior. Then come back and send the plan.</p>"); return; }
    ED.modal("<h2>Send to Indoor Plan</h2><p>The floor \"" + esc(plan.name) + "\" goes onto a map as a picture.</p>", (m, close) => {
      let folder = main ? "" : folders[0], fname = plan.name || "Ground Floor";
      ED.ui.select(m, "Which Map", folder, (main ? [["", "This map (it replaces the streets)"]] : []).concat(folders.map(f => [f, "Inside map: " + f])), v => { folder = v; });
      ED.ui.text(m, "Floor Name", fname, v => { fname = v; }, "A floor with the same name is replaced; a new name adds a floor.", { live: v => { fname = v; } });
      ED.ui.buttons(m, [{ text: "Send It", primary: true, onClick: async () => {
        if (!folder) { await ED.useOwnMap(asFile(plan), fname); close(); ED.toast("The floor " + fname + " is on this map now. Publish to put it live.", 6000); return; }
        const dir = ED.BASE + "events/" + folder + "/", read = async path => { const d = ED.getDraft(path); if (d != null) return d; try { const r = await fetch(path, { cache: "no-cache" }); return r.ok ? await r.text() : null; } catch (e) { return null; } };
        let mapj = null; try { mapj = JSON.parse(await read(dir + "data/map.json") || "null"); } catch (e) { /* new */ }
        mapj = mapj || { outline: null, overlays: [], backdrop: null };
        const b = mapj.backdrop = mapj.backdrop || { title: plan.title || folder, background: "#FFFFFF", floors: [] };
        const file = "plans/" + (ED.slug(fname) || "floor") + ".png";
        const hit = (b.floors || []).find(f => String(f.name).toLowerCase() === fname.toLowerCase());
        if (hit) hit.image = file; else { b.floors = b.floors || []; b.floors.push({ id: ED.slug(fname) || "floor" + (b.floors.length + 1), name: fname, image: file }); }
        ED.addPending(dir + "media/" + file, plan.blob);
        ED.addExtraFile(dir + "data/map.json", JSON.stringify(mapj, null, 2) + "\n");
        let ej = null; try { ej = JSON.parse(await read(dir + "event.json") || "null"); } catch (e) { /* new */ }
        ej = ej || { title: folder, kind: "interior", overrides: [] };
        if (!(ej.overrides || []).includes("map.json")) { ej.overrides = (ej.overrides || []).concat("map.json"); ED.addExtraFile(dir + "event.json", JSON.stringify(ej, null, 2) + "\n"); }
        close(); ED.toast((hit ? "Replaced" : "Added") + " the floor " + fname + " in " + folder + ". Publish to put it on the website.", 6000);
      } }]);
    });
  };

  ED.changedFiles = changedFiles;

  // Start Over: the data files become blank, and the folders of uploaded files are deleted at the next publish.
  // Until then, Undo or Discard All Changes puts everything back.
  const WIPE_FOLDERS = ["media/", "events/", "overlays/"].map(d => BASE + d);
  const wipeKey = () => KEY("wipe");
  let WIPE = false; try { WIPE = localStorage.getItem(wipeKey()) === "1"; } catch (e) { /* fine */ }
  function setWipe(on) { WIPE = !!on; try { if (on) localStorage.setItem(wipeKey(), "1"); else localStorage.removeItem(wipeKey()); } catch (e) { /* fine */ } updateCount(); }
  ED.wipePending = () => WIPE; ED.WIPE_FOLDERS = WIPE_FOLDERS;
  ED.startOver = function (opts) {
    if (EVENT) return;
    snapshot("Before Start Over", true);
    const keepIcons = !(opts && opts.icons);
    const snap = { name: "*startover", label: "Start Over", texts: {}, pending: [...PENDING.entries()], extra: [...EXTRA_FILES.entries()], wipe: WIPE };
    FILES.forEach(n => {
      const f = F[n]; snap.texts[n] = f.text;
      if (n === "icons.json" && keepIcons) return;        // icons and marker shapes are tools, not map data
      const blank = load1(n, null); Object.assign(f, { cols: blank.cols, rows: blank.rows, data: blank.data });
      f.text = serialize(f); setDraft(f.path, f.text === f.orig ? null : f.text);
    });
    PENDING.forEach((b, p) => idb.del(p)); PENDING.clear();          // unpublished uploads would land in the deleted folders
    EXTRA_FILES.forEach((t, p) => setDraft(p, null)); EXTRA_FILES.clear();
    UNDO.push(snap);
    try { ["setup_done", "tut_at", "tut_place", "tut_cat", "tut_make", "tut_purpose", "tut_pack"].forEach(k => localStorage.removeItem(KEY(k))); sessionStorage.removeItem(KEY("tut_later")); } catch (e) { /* fine */ }
    setWipe(true);
    ED.selected = null; ED.closeInspector && ED.closeInspector();
    afterChange("all"); rerender();
  };
  function undoStartOver(u) {
    FILES.forEach(n => { const f = F[n]; const fresh = load1(n, u.texts[n]); Object.assign(f, { cols: fresh.cols, rows: fresh.rows, data: fresh.data }); f.text = serialize(f); setDraft(f.path, f.text === f.orig ? null : f.text); });
    u.pending.forEach(([p, b]) => { PENDING.set(p, b); idb.put(p, b); });
    u.extra.forEach(([p, t]) => { EXTRA_FILES.set(p, t); setDraft(p, t); });
    try { localStorage.setItem(KEY("setup_done"), "1"); } catch (e) { /* fine */ }
    setWipe(u.wipe);
  }
  function updateCount() {
    const n = changedFiles().length + PENDING.size + (WIPE ? 1 : 0);
    const c = $("edCount"); c.hidden = !n; c.textContent = n;
    $("edUndo").disabled = !UNDO.length;
  }
  ED.updateCount = updateCount;

  // A friendlier view of the data for the panels
  function view() {
    const site = {}; F["site.csv"].rows.forEach(r => { if (r.KEY) site[r.KEY] = r.VALUE; });
    if (F["site.csv"].base) Object.keys(F["site.csv"].base).forEach(k => { if (!(k in site)) site[k] = F["site.csv"].base[k]; });
    const byId = new Map(); F["items.csv"].rows.forEach(r => { if (r.ID) byId.set(r.ID, r); });
    const cats = new Map(); F["categories.csv"].rows.forEach(r => { if (r.CODE) cats.set(r.CODE, r); });
    const tags = new Map(); F["tags.csv"].rows.forEach(r => { if (r.CODE) tags.set(r.CODE, r); });
    if (window.ETSSvg) window.ETSSvg.cleanIcons(F["icons.json"].data);
    return { site, items: F["items.csv"].rows, byId, cats, tags, media: F["media.csv"].rows, map: F["map.json"].data, icons: F["icons.json"].data, routes: F["routes.geojson"].data, passport: F["passport.csv"].rows, happenings: F["happenings.csv"].rows, website: F["website.json"].data };
  }
  ED.site = k => (ED.data.site[k] == null ? "" : ED.data.site[k]);
  ED.setSite = function (k, v, label) {
    ED.change("site.csv", f => {
      const r = f.rows.find(x => x.KEY === k);
      if (r) r.VALUE = v; else f.rows.push({ KEY: k, VALUE: v });
    }, label || k);
  };
  ED.newId = function (prefix) {
    const used = new Set(F["items.csv"].rows.map(r => r.ID).concat(F["passport.csv"].rows.map(r => r.ID), F["happenings.csv"].rows.map(r => r.ID), (F["routes.geojson"].data.features || []).map(f => f.properties && f.properties.ID)));
    for (let n = 1; n < 100000; n++) { const id = prefix + "-" + String(n).padStart(3, "0"); if (!used.has(id)) return id; }
    return prefix + "-" + Date.now();
  };
  ED.colorFor = it => { if (it.ICON_COLOR) return it.ICON_COLOR; const c = ED.data.cats.get(it.CATEGORY); if (c && c.COLOR) return c.COLOR; return it.KIND === "story" ? "#C2410C" : it.KIND === "photospot" ? "#3F4A52" : "#4A555E"; };
  ED.iconUrl = (key, size) => { const ic = ED.data.icons.icons && ED.data.icons.icons[key]; if (!ic) return ""; return "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + (size || 64) + '" height="' + (size || 64) + '" viewBox="' + (ic.vb || "0 0 60 60") + '">' + (ic.art || "") + "</svg>"); };

  /* ---------- 3. Photos and other uploads (kept in this browser until Publish) ---------- */
  const PENDING = new Map();       // path from the site's folder -> Blob
  const URLS = new Map();
  ED.PENDING = PENDING;
  const idb = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open("ets-editor:" + SCOPE, 1); r.onupgradeneeded = () => r.result.createObjectStore("files"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
    const tx = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction("files", mode); const s = t.objectStore("files"); const out = fn(s); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }));
    return { put: (k, v) => tx("readwrite", s => s.put(v, k)).catch(() => {}), del: k => tx("readwrite", s => s.delete(k)).catch(() => {}), all: () => open().then(db => new Promise(res => { const out = []; const t = db.transaction("files"); const c = t.objectStore("files").openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out.push([cur.key, cur.value]); cur.continue(); } else res(out); }; c.onerror = () => res([]); })).catch(() => []) };
  })();
  // a picture replaced before it was ever published doesn't need publishing
  // which copy of the program is running (shown in Help and in Update the Program), to tell at a glance whether an update took
  ED.VERSION = "2026-12-16.2";
  ED.dropPending = function (path) { if (!PENDING.has(path)) return; PENDING.delete(path); if (URLS.has(path)) { URL.revokeObjectURL(URLS.get(path)); URLS.delete(path); } idb.del(path); updateCount(); };
  ED.addPending = function (path, blob) { PENDING.set(path, blob); if (URLS.has(path)) URL.revokeObjectURL(URLS.get(path)); URLS.delete(path); idb.put(path, blob); updateCount(); };
  // where a media file can be seen right now: a fresh upload's in-browser copy, or the published file
  ED.mediaSrc = function (file, folder) {
    if (!file) return "";
    if (/^(https?:)?\/\//i.test(file) || file.startsWith("data:")) return file;
    const path = (folder || ED.mediaDir()) + file;
    if (PENDING.has(path)) { if (!URLS.has(path)) URLS.set(path, URL.createObjectURL(PENDING.get(path))); return URLS.get(path); }
    if (EVENT && !folder) { const main = BASE + "media/" + file; if (PENDING.has(main)) return ED.mediaSrc(file, BASE + "media/"); }
    return path;
  };
  ED.pendingUrl = file => {          // used by the Preview page
    for (const p of [ED.mediaDir() + file, BASE + "media/" + file]) if (PENDING.has(p)) return ED.mediaSrc(file, p.slice(0, p.length - file.length));
    return "";
  };
  const SEC_OPEN = new Map();      // panel + section title -> open or closed, for this visit
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That file isn't a picture this browser can read.")); i.src = src; });
  const canvasBlob = (c, type, q) => new Promise(res => c.toBlob(b => res(b), type, q));
  // Shrink a photo on this device: the photo (longest side maxSide) and a small thumbnail, both WebP (JPEG on old browsers)
  ED.shrinkPhoto = async function (file, maxSide, thumbSide) {
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImg(url);
      const out = async side => {
        const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        let b = await canvasBlob(c, "image/webp", 0.82);
        if (!b || b.type !== "image/webp") b = await canvasBlob(c, "image/jpeg", 0.85);
        return b;
      };
      const main = await out(maxSide || 1600);
      const thumb = thumbSide === 0 ? null : await out(thumbSide || 200);
      return { main, thumb, ext: main.type === "image/webp" ? "webp" : "jpg", w: img.naturalWidth, h: img.naturalHeight };
    } finally { URL.revokeObjectURL(url); }
  };
  ED.fileName = (base, ext) => {
    const s = slug(base) || "file";
    const taken = new Set(F["media.csv"].rows.map(r => r.FILE).concat([...PENDING.keys()].map(p => p.split("/").slice(-1)[0])));
    let name = s + "." + ext, n = 2;
    while (taken.has(name)) name = s + "-" + (n++) + "." + ext;
    return name;
  };

  /* ---------- 4. The map ---------- */
  let map = null, aerial = false;
  const MARKERS = new Map();
  ED.selected = null;              // the item shown in the inspector
  let MODE = null;                 // a map mode: { text, onMapClick, onMarkerClick, onDone }
  const USGS = n => "https://basemap.nationalmap.gov/arcgis/rest/services/" + n + "/MapServer/tile/{z}/{y}/{x}";
  const styleFor = () => aerial ? { version: 8, sources: { a: { type: "raster", tiles: [USGS("USGSImageryOnly")], tileSize: 256, maxzoom: 16, attribution: "USGS" } }, layers: [{ id: "a", type: "raster", source: "a" }] } : "https://tiles.openfreemap.org/styles/liberty";
  const HOOKS = [];
  let STYLE_READY = false;
  ED.styleReady = () => STYLE_READY;
  ED.onStyle = f => { HOOKS.push(f); if (map && STYLE_READY) try { f(map); } catch (e) { console.error(e); } };
  function makeMap() {
    if (!window.maplibregl) { $("edMap").innerHTML = '<div class="ed-nomap">The map library didn\'t load. Check the connection and reload.</div>'; return; }
    const s = ED.data.site, lat = parseFloat(s.CENTER_LAT), lng = parseFloat(s.CENTER_LNG);
    map = new maplibregl.Map({ container: "edMap", style: styleFor(), center: isFinite(lng) ? [lng, lat] : [-96, 39], zoom: isFinite(lng) ? (parseFloat(s.ZOOM) || 14) : 3.4, attributionControl: { compact: true }, dragRotate: false });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("style.load", () => { STYLE_READY = true; HOOKS.forEach(f => { try { f(map); } catch (e) { console.error(e); } }); });
    map.on("click", e => {
      if (!e.originalEvent || e.originalEvent.target !== map.getCanvas()) return;
      if (MODE && MODE.onMapClick) MODE.onMapClick([e.lngLat.lng, e.lngLat.lat], e);
    });
    ED.map = map;
    map.on("zoom", () => { if (shrinkOn()) ED.sizeMarkers(); });
    map.once("load", () => { fitAll(false); });
  }
  function fitAll(anim) {
    if (!map) return;
    const pts = ED.data.items.filter(i => isFinite(parseFloat(i.LAT)) && isFinite(parseFloat(i.LONG)) && !i.PART_OF).map(i => [parseFloat(i.LONG), parseFloat(i.LAT)]);
    // on your own map (a floor plan or a picture), the whole plan is the view until places are on it
    const bd = (ED.data.map || {}).backdrop;
    if (bd && (bd.floors || []).length && pts.length < 2 && ED.fitPlan && ED.fitPlan(anim)) return;
    if (pts.length > 1) map.fitBounds(bounds(pts), { padding: 60, maxZoom: bd ? 21 : 16, duration: anim ? 600 : 0 });
    else if (pts.length === 1) map.jumpTo({ center: pts[0], zoom: 15 });
  }
  ED.fitAll = fitAll;
  function bounds(pts) { let w = 180, s = 90, e = -180, n = -90; pts.forEach(([x, y]) => { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }); return [[w, s], [e, n]]; }
  ED.bounds = bounds;
  ED.toggleAerial = () => { aerial = !aerial; $("edAerial").textContent = aerial ? "Street Map" : "Aerial"; if (map) { STYLE_READY = false; map.setStyle(styleFor()); } };

  ED.refreshMarkers = function () {
    if (!map || !window.maplibregl) return;
    const seen = new Set();
    const counts = new Map(); ED.data.items.forEach(x => { if (x.PART_OF) counts.set(x.PART_OF, (counts.get(x.PART_OF) || 0) + 1); });   // counted once, not once per marker
    const sel = ED.selected, selGroup = sel ? (sel.PART_OF || (counts.has(sel.ID) ? sel.ID : "")) : "";
    ED.data.items.forEach(it => {
      const lat = parseFloat(it.LAT), lng = parseFloat(it.LONG);
      if (!it.ID || !isFinite(lat) || !isFinite(lng)) return;
      seen.add(it.ID);
      let m = MARKERS.get(it.ID);
      const isGroup = counts.has(it.ID);
      const sig = [ED.colorFor(it), it.KIND, isGroup, it.PART_OF, (ED.data.cats.get(it.CATEGORY) || {}).ICON, it.ICON, it.NAME].join("|");
      if (!m || m.sig !== sig) {
        if (m) m.marker.remove();
        const el = document.createElement("button"); el.type = "button"; el.className = "edm edm-" + (it.KIND || "place") + (it.PART_OF ? " edm-member" : "") + (isGroup ? " edm-group" : "");
        el.setAttribute("aria-label", it.NAME || it.ID); el.title = it.NAME || it.ID;
        const key = it.ICON || (ED.data.cats.get(it.CATEGORY) || {}).ICON;
        const glyph = it.KIND === "story" ? "✦" : it.KIND === "photospot" ? "◉" : "";
        el.innerHTML = '<span class="edm-face" style="background:' + esc(ED.colorFor(it)) + '">' + (key && ED.iconUrl(key) ? '<img src="' + ED.iconUrl(key, 48) + '" alt="">' : glyph ? "<b>" + glyph + "</b>" : "") + "</span>" + (isGroup ? '<span class="edm-n">' + counts.get(it.ID) + "</span>" : "");
        el.addEventListener("click", ev => { ev.stopPropagation(); const cur = ED.data.byId.get(it.ID); if (!cur) return; if (MODE && MODE.onMarkerClick) MODE.onMarkerClick(cur); else ED.select(cur); });
        const marker = new maplibregl.Marker({ element: el, draggable: true, anchor: "center" }).setLngLat([lng, lat]).addTo(map);
        marker.on("dragend", () => {
          const p = marker.getLngLat(), cur = ED.data.byId.get(it.ID); if (!cur) return;
          ED.change("items.csv", () => { cur.LAT = p.lat.toFixed(6); cur.LONG = p.lng.toFixed(6); }, "moved " + (cur.NAME || cur.ID));
          if (ED.selected === cur) rerenderInspector();
        });
        m = { marker, el, sig }; MARKERS.set(it.ID, m);
      } else m.marker.setLngLat([lng, lat]);
      m.el.classList.toggle("sel", sel === it);
      m.el.classList.toggle("in-group", !!selGroup && (it.PART_OF === selGroup || it.ID === selGroup));
      m.el.classList.toggle("picked", !!(MODE && MODE.picked && MODE.picked.has(it.ID)));
      m.el.classList.toggle("dim", !!(MODE && MODE.dim && !MODE.dim(it)) || (!!HL && !HL.has(it.ID)));
      m.el.classList.toggle("hl", !!HL && HL.has(it.ID));
    });
    MARKERS.forEach((m, id) => { if (!seen.has(id)) { m.marker.remove(); MARKERS.delete(id); } });
    measureGaps(); sizeMarkers();
  };
  // Marker Size: Shrink to Fit (the same rule as the map): each marker about as big as the gap to its nearest neighbour,
  // a small dot far out and full size up close. The selected one, groups and Keep Full Size categories stay full.
  const shrinkOn = () => /^shrink/i.test(String(ED.data.site.MARKER_SIZE || ""));
  let GAPS = new Map(), sizeFrame = 0;
  function measureGaps() {
    GAPS = new Map(); if (!shrinkOn()) return;
    const pts = []; MARKERS.forEach((m, id) => { const it = ED.data.byId.get(id); if (!it) return; const lat = parseFloat(it.LAT), s = Math.max(-0.9999, Math.min(0.9999, Math.sin(lat * Math.PI / 180))); pts.push([id, (parseFloat(it.LONG) + 180) / 360 * 512, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 512]); });
    pts.forEach(a => { let d = Infinity; for (const b of pts) { if (b[0] === a[0]) continue; const k = Math.hypot(a[1] - b[1], a[2] - b[2]); if (k > 1e-9 && k < d) d = k; } GAPS.set(a[0], d); });
  }
  function sizeMarkers() {
    sizeFrame = 0; if (!map) return;
    const on = shrinkOn(), k = Math.pow(2, map.getZoom());
    MARKERS.forEach((m, id) => {
      const it = ED.data.byId.get(id), cat = it && ED.data.cats.get(it.CATEGORY), gap = GAPS.get(id);
      const full = !on || !it || m.el.classList.contains("edm-group") || ED.selected === it || (cat && ED.yes(cat.FULL_SIZE)) || !isFinite(gap);
      const sz = full ? 34 : Math.max(12, Math.min(34, Math.round(gap * k * 0.8)));
      if (sz >= 34) { m.el.style.width = m.el.style.height = ""; m.el.classList.remove("edm-dot"); return; }
      m.el.style.width = m.el.style.height = sz + "px"; m.el.classList.toggle("edm-dot", sz < 24);
    });
  }
  ED.sizeMarkers = () => { if (!sizeFrame) sizeFrame = requestAnimationFrame(sizeMarkers); };

  let HL = null;          // places lit up (a happening's featured places)
  ED.setHighlight = ids => { HL = ids && ids.length ? new Set(ids) : null; ED.refreshMarkers(); };
  // Map modes: "tap the map to place it", "tap markers to add them", "tap to draw the route"
  ED.setMode = function (mode) {
    const prev = MODE; MODE = mode;
    if (prev && prev !== mode && prev.onEnd) { try { prev.onEnd(); } catch (e) { console.error(e); } }    // e.g. a preview drawn on the map goes away
    const box = $("edMode");
    if (!mode) { box.hidden = true; document.body.classList.remove("ed-moding"); ED.refreshMarkers(); return; }
    box.hidden = false; document.body.classList.add("ed-moding");
    box.innerHTML = '<span class="em-text"><b>' + esc(mode.title || "") + "</b>" + (mode.text ? "<small>" + esc(mode.text) + "</small>" : "") + "</span>" +
      (mode.extra || "") + '<button type="button" class="ed-btn ed-primary" data-done="1">' + esc(mode.doneText || "Done") + "</button>";
    box.querySelector("[data-done]").addEventListener("click", () => { const m = MODE; ED.setMode(null); if (m && m.onDone) m.onDone(); });
    if (mode.wire) mode.wire(box);
    ED.refreshMarkers();
  };
  ED.mode = () => MODE;

  /* ---------- 5. Panels and the form pieces ---------- */
  const PANELS = {}; const ORDER = []; let current = null;
  ED.panel = (id, def) => { PANELS[id] = def; ORDER.push(id); };
  ED.show = function (id) {
    if (!PANELS[id]) return;
    if (MODE) ED.setMode(null);
    if (current && current !== id && PANELS[current] && PANELS[current].onHide) { try { PANELS[current].onHide(); } catch (e) { console.error(e); } }
    current = id; ED.selected = null; HL = null;
    document.querySelectorAll("#edTabs button").forEach(b => b.setAttribute("aria-current", b.dataset.p === id ? "page" : "false"));
    try { history.replaceState(null, "", setParam("panel", id)); } catch (e) { /* fine */ }
    closeInspector();
    rerender();
    if (PANELS[id].onShow) PANELS[id].onShow();
    ED.refreshMarkers();
  };
  function setParam(k, v) { const u = new URL(location.href); if (v == null) u.searchParams.delete(k); else u.searchParams.set(k, v); return u.toString(); }
  function rerender() { const side = $("edSide"); const top = side.scrollTop; side.innerHTML = ""; PANELS[current].render(side); modeSwitch(side); side.scrollTop = top; }
  ED.rerender = rerender;
  ED.current = () => current;
  // The inspector (right column on a computer; a sheet over the map on a phone)
  let INSP = null;
  ED.inspect = function (render) { INSP = render; rerenderInspector(); };
  function rerenderInspector() {
    const box = $("edInsp");
    if (!INSP) { box.hidden = true; document.body.classList.remove("ed-has-insp"); return; }
    const top = box.scrollTop; box.hidden = false; document.body.classList.add("ed-has-insp"); box.innerHTML = "";
    INSP(box); modeSwitch(box); box.scrollTop = top;
  }
  ED.rerenderInspector = rerenderInspector;
  function closeInspector() { INSP = null; rerenderInspector(); }
  ED.closeInspector = () => { closeInspector(); ED.selected = null; ED.refreshMarkers(); if (PANELS[current] && PANELS[current].onClose) PANELS[current].onClose(); };
  // after picking something with the keyboard: go to its details (the first field), or else the panel's heading
  let INSP_FROM = null;
  ED.focusPanel = fromId => { requestAnimationFrame(() => {
    const insp = $("edInsp");
    if (!insp.hidden) { const f = insp.querySelector("input:not([type=hidden]):not([type=file]), textarea, select, button:not(.ed-x)"); if (f) { INSP_FROM = fromId || null; f.focus(); return; } }
    const side = $("edSide"), t = side.querySelector("h2, h3"), f = side.querySelector("input:not([type=hidden]), textarea, select");
    if (t) { t.tabIndex = -1; t.focus({ preventScroll: false }); } else if (f) f.focus();
  }); };
  ED.select = it => { if (PANELS[current] && PANELS[current].selectItem) PANELS[current].selectItem(it); else if (PANELS.items) { ED.show("items"); PANELS.items.selectItem(it); } };
  ED.flyTo = it => { const lat = parseFloat(it.LAT), lng = parseFloat(it.LONG); if (map && isFinite(lat) && isFinite(lng)) map.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 16), duration: 500 }); };

  // Form pieces. Each one takes a label, the current value, a change handler and plain-language help.
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  ED.h = h;
  /* ---------- teaching: Basic and Advanced, the ? beside each section, and empty panels that explain themselves ---------- */
  let ADVANCED = false; try { ADVANCED = localStorage.getItem(KEY("ed_advanced")) === "1"; } catch (e) { /* fine */ }
  function applyMode() { document.body.classList.toggle("ed-basic", !ADVANCED); }
  ED.advanced = () => ADVANCED;
  ED.setAdvanced = on => { ADVANCED = !!on; try { localStorage.setItem(KEY("ed_advanced"), on ? "1" : "0"); } catch (e) { /* fine */ } applyMode(); rerender(); rerenderInspector(); };
  const ADV = ["Arrange the Controls", "Fonts", "Wording", "Embed on Another Site", "More Options", "Inside This Place", "When and How It Shows", "Its Own Map", "Showing It"];
  function isAdvanced(title) { if (title === "Passport and Check-In") return !yes((ED.data && ED.data.site && ED.data.site.PASSPORT) || ""); return ADV.includes(title); }
  function modeSwitch(box) {
    const n = box.querySelectorAll(".ed-adv").length;
    if (!n) return;
    const w = h("div", "ed-modesw", ADVANCED ? '<span>Showing every setting.</span><button type="button" class="ed-btn ed-small">Back to Basic</button>'
      : "<span>" + n + " less-used setting" + (n > 1 ? "s are" : " is") + ' tucked away.</span><button type="button" class="ed-btn ed-small">Show Advanced Settings</button>');
    w.querySelector("button").addEventListener("click", () => ED.setAdvanced(!ADVANCED));
    box.appendChild(w);
  }
  const HELP = {
    "Search Tags": "Labels that help visitors find things, like Tools, Furniture or Underground Railroad. A place can have as many as it needs, unlike its one category. Visitors filter by them with the Tags button, and search finds them.",
    "Tags": "Every tag this map uses, and how many places have each. Tap one to rename it, move it to another group, or delete it. Renaming changes it everywhere at once.",
    "Categories": "Kinds of places, like Churches or Food. Each one is a filter chip and a legend entry, and it holds the look: color, shape, icon or pattern. Every place in a category matches it. A single place can override the look in its own More Details.",
    "Copy or Remove": "Duplicate makes a copy right beside it. Delete takes it off the map; Undo brings it back until you publish.",
    "Members": "The places inside this group. Visitors see one marker until they tap it. Add places one by one, or Draw a Box around many at once.",
    "Photos": "The first photo is the cover: it's the big picture on the card, and it can be the marker. Large photos are shrunk automatically so the map stays fast.",
    "Audio and Video": "A recording plays from the card, like an oral history or a tour narration. Add a written transcript so everyone can follow it.",
    "More Details": "The words on the card, plus website, phone, hours, years, sources and credit. Also where a single place can have its own icon, color or shape instead of its category's.",
    "Passport and Check-In": "How visitors collect this place's stamp: by opening its card, scanning a QR sign there, or walking up to it. Major places are the ones the passport asks visitors to find.",
    "Inside This Place": "An interior: a floor plan with rooms, opened from this place's card with Step Inside. Floor puts this place on a floor of a building's plan.",
    "Notes": "For you and other editors only. Visitors never see notes.",
    "When": "The dates and times it's on. Times are in the map's time zone. Repeating happenings can run weekly, monthly or yearly.",
    "Where and What": "The places it lights up on the map, and a tour it can start. Tap places on the map to add them.",
    "Its Own Map": "A big event can have its own map, with its own places and look, at its own link. It goes away when the happening is over.",
    "Showing It": "Whether it shows a Soon chip ahead of time, and whether it's public or hidden for now.",
    "Name, Badge and Colors": "The map's name, the little picture at the start of the search bar, and the theme color used for buttons, chips and highlights.",
    "Arrange the Controls": "Which buttons visitors get and where they sit. Drag them onto the phone picture.",
    "Fonts": "The lettering for headings and body text.",
    "Welcome Screen": "What visitors see the first time they open the map: a plain or seasonal welcome, then a quick look at a few places.",
    "Feature Switches": "Turn whole features on or off for visitors: the passport, old maps, aerial photos, Near Me and more.",
    "About This Map": "The About button's page. Say who made the map, why, and how to share a memory or a correction.",
    "Wording": "Every word on the visitor's map, so you can change \"Tours\" to \"Walks\" or translate it.",
    "Embed on Another Site": "Code to paste into another website so the map shows inside a page there.",
    "More Options": "Time zone, local aerial photos, tour camera settings, the tutorial, and Start Over.",
    "Start View": "Where the map opens and how close in. Visitors who share a place's link start at that place instead.",
    "Allowed Area": "The box visitors can't scroll out of. Near Me (their dot, distances and arrival alerts) only works inside it.",
    "Area Outline": "The line around your town or county. Find it by name or draw it, then pick its style, color and width.",
    "Old Maps": "Scanned old maps laid over today's map, pinned by four corners. Visitors slide between then and now.",
    "Pinning": "Drag the four corner pins until streets and buildings line up with today's map. Turn the see-through slider down to check.",
    "Indoor Plan": "The floor plans for this interior, pinned to the real building or shown on their own.",
    "Your Own Map Instead of Streets": "A picture becomes the whole map: a floor plan, a drawing, a park, campus or festival map. Upload one, or Create Your Own in the Building Designer. A building with upstairs gets a button for each floor. Go Back to Streets undoes it.",
    "Passport Settings": "Whether ranks, stars and prizes show, and how check-ins work across the map.",
    "When and How It Shows": "Whether the line shows all the time or only during a happening, plus its color, width and camera.",
    "Try It, Copy or Remove": "Preview flies along the route like a visitor would. A Pretend Walk tests arrival alerts without going outside.",
    "Stops": "The places a tour visits, in order. Each stop can have its own note, audio and vehicle.",
    "The Line": "The route itself. Tap the map point by point; drag any dot to adjust it.",
    "About It": "Its name, words and color, as visitors see them in the Tours list.",
    "Ranks": "Titles visitors earn as they collect stamps and stars, like Explorer, then Historian.",
    "Tasks": "Things to do that earn stars, like opening any story or finishing a tour.",
    "Prizes": "Rewards with a code to show at your desk, won at a set number of stars or by finding set places."
  };
  function helpFor(title) { const t = String(title).replace(/\s*\(.*$/, "").replace(/:.*$/, "").trim(); return HELP[t] || HELP[Object.keys(HELP).find(k => t.startsWith(k))] || ""; }
  const art = body => '<svg viewBox="0 0 96 72" width="96" height="72">' + body + "</svg>";
  const TEACH = {
    items: { title: "No places yet", text: "A place is anything with a spot on the map. Press <b>+ Add a Place</b> above, then tap the map. Or bring in a spreadsheet you already have.",
      art: art('<rect x="8" y="10" width="80" height="54" rx="8" fill="var(--surface-2)"/><path d="M48 20c-7 0-12 5-12 12 0 9 12 20 12 20s12-11 12-20c0-7-5-12-12-12z" fill="var(--accent)"/><circle cx="48" cy="32" r="4.5" fill="#fff"/>') },
    tours: { title: "No tours yet", text: "A <b>tour</b> is a walk or drive with stops in order. A <b>trail</b> is a path to follow anywhere. A <b>line</b> just shows on the map, like an old railroad. Press <b>+ New Tour</b> above to draw one.",
      art: art('<rect x="8" y="10" width="80" height="54" rx="8" fill="var(--surface-2)"/><path d="M18 52 C30 20, 50 56, 62 30 S80 22, 80 22" fill="none" stroke="var(--accent)" stroke-width="3" stroke-dasharray="2 5" stroke-linecap="round"/><circle cx="18" cy="52" r="7" fill="var(--accent)"/><text x="18" y="55.5" font-size="9" text-anchor="middle" fill="#fff" font-weight="700">1</text><circle cx="47" cy="40" r="7" fill="var(--accent)"/><text x="47" y="43.5" font-size="9" text-anchor="middle" fill="#fff" font-weight="700">2</text><circle cx="80" cy="22" r="7" fill="var(--accent)"/><text x="80" y="25.5" font-size="9" text-anchor="middle" fill="#fff" font-weight="700">3</text>') },
    happenings: { title: "Nothing scheduled", text: "A happening is anything with a date: a festival, a walk, open hours. While it's on, visitors see a <b>Now</b> chip and its places light up. Press <b>+ New Happening</b> above. With none, visitors never see any of it.",
      art: art('<rect x="24" y="8" width="48" height="56" rx="7" fill="var(--surface-2)"/><rect x="24" y="8" width="48" height="14" rx="7" fill="var(--accent)"/><rect x="24" y="16" width="48" height="6" fill="var(--accent)"/><text x="48" y="50" font-size="22" text-anchor="middle" font-weight="800" fill="var(--text)">14</text>') },
    oldmaps: { title: "No old maps yet", text: "Upload a scan of an old map, plat or aerial photo, then pin its four corners to today's streets. Visitors slide between then and now.",
      art: art('<rect x="10" y="12" width="76" height="50" rx="4" fill="#E8DCC4"/><path d="M10 30h76M10 46h76M34 12v50M60 12v50" stroke="#B49C74" stroke-width="1.5"/><circle cx="10" cy="12" r="4" fill="var(--accent)"/><circle cx="86" cy="12" r="4" fill="var(--accent)"/><circle cx="10" cy="62" r="4" fill="var(--accent)"/><circle cx="86" cy="62" r="4" fill="var(--accent)"/>') },
    categories: { title: "No categories yet", text: "A category is a kind of place, like Churches or Food. It's a filter chip for visitors, and it holds the look: color, shape and icon or pattern, so every place in it matches.",
      art: art('<circle cx="24" cy="36" r="13" fill="#1D4ED8"/><path d="M48 23l13 13-13 13-13-13z" fill="#C2410C"/><path d="M72 23l12 22H60z" fill="#15803D"/>') },
    stamp: { title: "No ranks yet", text: "Ranks are titles visitors earn, like Explorer, then Historian. Each has three stars, earned by finishing its tasks.",
      art: art('<circle cx="48" cy="36" r="24" fill="none" stroke="var(--accent)" stroke-width="4" stroke-dasharray="4 3"/><path d="M48 24l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="var(--accent)"/>') },
    task: { title: "No tasks yet", text: "Tasks earn stars: open any story, finish a tour, visit three churches. Visitors see them as a checklist in their passport.",
      art: art('<rect x="22" y="10" width="52" height="54" rx="7" fill="var(--surface-2)"/><path d="M31 25l4 4 7-8M31 41l4 4 7-8" stroke="var(--accent)" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M48 26h18M48 42h18M48 56h18" stroke="var(--muted)" stroke-width="3" stroke-linecap="round"/>') },
    prize: { title: "No prizes yet", text: "A prize shows a code once a visitor reaches a goal. They show it at your desk for a sticker, a book or a pie.",
      art: art('<circle cx="48" cy="30" r="16" fill="#B45309"/><path d="M38 42l-6 20 10-5 6 8 4-21M58 42l6 20-10-5-6 8" fill="#B45309" opacity=".7"/><path d="M48 21l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#fff"/>') }
  };
  ED.TEACH = TEACH; ED.HELP = HELP;

  ED.ui = {
    section(parent, title, opts) {
      const d = h("details", "ed-sec"); d.open = !opts || opts.open !== false;
      // remember what the person opened or closed, so redrawing the panel (like clicking a block's ⚙) doesn't undo it
      const key = (ED.current ? ED.current() : "") + "|" + String(title).replace(/\s*\(.*$/, "").replace(/\d+/g, "").trim();
      if (SEC_OPEN.has(key) && !(opts && opts.open === true)) d.open = SEC_OPEN.get(key);
      d.addEventListener("toggle", () => SEC_OPEN.set(key, d.open));
      const help = helpFor(title);
      d.innerHTML = "<summary>" + esc(title) + (opts && opts.badge ? ' <span class="ed-pill">' + esc(opts.badge) + "</span>" : "") + (help ? '<button type="button" class="ed-q" aria-label="What is ' + esc(title.replace(/\s*\(.*$/, "")) + '?" aria-expanded="false">?</button>' : "") + "</summary>";
      const body = h("div", "ed-sec-body"); d.appendChild(body); parent.appendChild(d);
      if (help) {
        const q = d.querySelector(".ed-q"), box = h("div", "ed-qhelp", esc(help)); box.hidden = true; body.appendChild(box);
        q.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); box.hidden = !box.hidden; q.setAttribute("aria-expanded", String(!box.hidden)); if (!box.hidden) d.open = true; });
      }
      // Basic mode tucks away the less-used settings, unless this item already uses them
      if (isAdvanced(title) && !(opts && opts.open === true)) d.classList.add("ed-adv");
      return body;
    },
    teach(parent, key) {     // an empty panel that explains itself
      const t = TEACH[key]; if (!t) return;
      parent.appendChild(h("div", "ed-teach", '<div class="ed-teach-art" aria-hidden="true">' + t.art + "</div><div><b>" + esc(t.title) + "</b><p>" + t.text + "</p></div>"));
    },
    head(parent, title, sub) { const e = h("div", "ed-head", "<h2>" + esc(title) + "</h2>" + (sub ? "<p>" + esc(sub) + "</p>" : "")); parent.appendChild(e); return e; },
    note(parent, text, cls) { const e = h("p", "ed-note " + (cls || ""), esc(text)); parent.appendChild(e); return e; },
    field(parent, label, input, help) {
      const w = h("label", "ed-field"); w.innerHTML = '<span class="ed-label">' + esc(label) + "</span>";
      w.appendChild(input); if (help) w.appendChild(h("small", "ed-help", esc(help)));
      parent.appendChild(w); return input;
    },
    text(parent, label, value, onChange, help, opts) {
      opts = opts || {};
      const i = opts.multi ? h("textarea", "ed-input") : h("input", "ed-input");
      if (!opts.multi) i.type = opts.type || "text";
      if (opts.multi) i.rows = opts.rows || 4;
      i.value = value == null ? "" : value; if (opts.placeholder) i.placeholder = opts.placeholder;
      let last = i.value;
      const commit = () => { if (i.value !== last) { last = i.value; onChange(i.value); } };
      i.addEventListener("change", commit); i.addEventListener("blur", commit);
      if (opts.live) i.addEventListener("input", () => opts.live(i.value));
      return ED.ui.field(parent, label, i, help);
    },
    number(parent, label, value, onChange, help, opts) { return ED.ui.text(parent, label, value, onChange, help, Object.assign({ type: "number" }, opts || {})); },
    select(parent, label, value, options, onChange, help) {
      const s = h("select", "ed-input");
      options.forEach(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; const op = h("option"); op.value = v; op.textContent = t; if (String(v) === String(value == null ? "" : value)) op.selected = true; s.appendChild(op); });
      s.addEventListener("change", () => onChange(s.value));
      return ED.ui.field(parent, label, s, help);
    },
    toggle(parent, label, on, onChange, help) {
      const w = h("label", "ed-toggle");
      w.innerHTML = '<input type="checkbox"' + (on ? " checked" : "") + '><span class="ed-switch"></span><span class="ed-tl"><b>' + esc(label) + "</b>" + (help ? "<small>" + esc(help) + "</small>" : "") + "</span>";
      w.querySelector("input").addEventListener("change", e => onChange(e.target.checked));
      parent.appendChild(w); return w;
    },
    color(parent, label, value, onChange, help) {
      const w = h("div", "ed-colorrow");
      const c = h("input", "ed-color"); c.type = "color"; c.value = /^#[0-9a-f]{6}$/i.test(value || "") ? value : "#0B7A75";
      const t = h("input", "ed-input ed-hex"); t.value = value || ""; t.placeholder = "#0B7A75";
      c.addEventListener("change", () => { t.value = c.value.toUpperCase(); onChange(t.value); });
      t.addEventListener("change", () => { if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t.value) || !t.value) { if (t.value.length === 7) c.value = t.value; onChange(t.value.toUpperCase()); } else ED.toast("A color looks like #0B7A75."); });
      w.appendChild(c); w.appendChild(t);
      return ED.ui.field(parent, label, w, help);
    },
    // A searchable list to pick from: never typed by hand, so IDs can't be wrong
    picker(parent, label, value, options, onChange, help, opts) {
      opts = opts || {};
      const w = h("div", "ed-picker");
      const multi = !!opts.multi;
      const vals = () => multi ? String(value || "").split("|").map(s => s.trim()).filter(Boolean) : [value].filter(Boolean);
      const name = v => { const o = options.find(o => o[0] === v); return o ? o[1] : v + " (missing)"; };
      const draw = () => {
        const vs = vals();
        w.innerHTML = (multi ? '<div class="ed-chips">' + vs.map((v, i) => '<span class="ed-chip' + (options.some(o => o[0] === v) ? "" : " bad") + '">' + (opts.ordered ? '<span class="ed-ord">' + (i + 1) + "</span>" : "") + esc(name(v)) +
          (opts.ordered && i ? '<button type="button" data-up="' + i + '" aria-label="Move up">↑</button>' : "") + '<button type="button" data-x="' + i + '" aria-label="Remove">✕</button></span>').join("") + "</div>" : "") +
          '<div class="ed-pick-row"><input class="ed-input" placeholder="' + esc(multi ? "Add…" : (vs[0] ? name(vs[0]) : (opts.none || "None"))) + '" aria-label="' + esc(label) + '">' + (!multi && vs[0] && !opts.required ? '<button type="button" class="ed-btn ed-small" data-clear="1">Clear</button>' : "") + '</div><div class="ed-pick-list" hidden></div>';
        const inp = w.querySelector("input"), list = w.querySelector(".ed-pick-list");
        const show = () => {
          const q = inp.value.trim().toLowerCase();
          const hits = options.filter(o => (!multi || !vs.includes(o[0])) && (!q || (o[1] + " " + o[0]).toLowerCase().includes(q))).slice(0, 40);
          list.innerHTML = hits.length ? hits.map(o => '<button type="button" data-v="' + esc(o[0]) + '">' + esc(o[1]) + (o[2] ? "<small>" + esc(o[2]) + "</small>" : "") + "</button>").join("") : '<div class="ed-empty">Nothing matches.</div>';
          list.hidden = false;
          list.querySelectorAll("[data-v]").forEach(b => b.addEventListener("mousedown", e => { e.preventDefault(); const v = b.dataset.v; value = multi ? vs.concat(v).join("|") : v; onChange(value); draw(); }));
        };
        inp.addEventListener("focus", show); inp.addEventListener("input", show); inp.addEventListener("blur", () => setTimeout(() => { list.hidden = true; inp.value = ""; }, 150));
        w.querySelectorAll("[data-x]").forEach(b => b.addEventListener("click", () => { const a = vals(); a.splice(+b.dataset.x, 1); value = a.join("|"); onChange(value); draw(); }));
        w.querySelectorAll("[data-up]").forEach(b => b.addEventListener("click", () => { const a = vals(), i = +b.dataset.up; [a[i - 1], a[i]] = [a[i], a[i - 1]]; value = a.join("|"); onChange(value); draw(); }));
        const cl = w.querySelector("[data-clear]"); if (cl) cl.addEventListener("click", () => { value = ""; onChange(""); draw(); });
      };
      draw();
      return ED.ui.field(parent, label, w, help);
    },
    buttons(parent, list) {
      const w = h("div", "ed-btnrow");
      list.forEach(b => { if (!b) return; const e = h("button", "ed-btn" + (b.primary ? " ed-primary" : "") + (b.danger ? " ed-danger" : "")); e.type = "button"; e.textContent = b.text; if (b.title) e.title = b.title; e.addEventListener("click", b.onClick); w.appendChild(e); });
      parent.appendChild(w); return w;
    },
    list(parent, rows, opts) {    // a list of rows to pick from: [{ id, title, sub, color, icon, on }]
      if (!rows.length && opts && opts.teach && TEACH[opts.teach]) { ED.ui.teach(parent, opts.teach); return h("div"); }
      const w = h("div", "ed-list");
      w.innerHTML = rows.length ? rows.map(r => '<button type="button" class="ed-row' + (r.on ? " on" : "") + (r.bad ? " bad" : "") + '" data-id="' + esc(r.id) + '"><span class="ed-dot" style="background:' + esc(r.color || "#9AA5AD") + '">' + (r.icon ? '<img src="' + r.icon + '" alt="">' : "") + '</span><span class="ed-rt"><b>' + esc(r.title) + "</b>" + (r.sub ? "<small>" + esc(r.sub) + "</small>" : "") + "</span>" + (r.badge ? '<span class="ed-pill">' + esc(r.badge) + "</span>" : "") + "</button>").join("") : '<div class="ed-empty">' + esc((opts && opts.empty) || "Nothing here yet.") + "</div>";
      // picked with the keyboard (Enter or Space): move the keyboard to what opened, so Tab carries on there
      w.querySelectorAll("[data-id]").forEach(b => b.addEventListener("click", ev => { opts.onPick(b.dataset.id); if (ev.detail === 0) ED.focusPanel(b.dataset.id); }));
      parent.appendChild(w); return w;
    },
    file(parent, label, accept, onFiles, help, multiple) {
      const z = h("label", "ed-drop");
      z.innerHTML = '<input type="file" accept="' + esc(accept) + '"' + (multiple ? " multiple" : "") + '><b>' + esc(label) + "</b><small>" + esc(help || "or tap to choose") + "</small>";
      const inp = z.querySelector("input");
      inp.addEventListener("change", () => { if (inp.files.length) onFiles([...inp.files]); inp.value = ""; });
      z.addEventListener("dragover", e => { e.preventDefault(); z.classList.add("over"); });
      z.addEventListener("dragleave", () => z.classList.remove("over"));
      z.addEventListener("drop", e => { e.preventDefault(); z.classList.remove("over"); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); });
      parent.appendChild(z); return z;
    }
  };
  // A window over the editor (Publish, confirmations)
  ED.modal = function (html, wire, opts) {
    const back = $("edModal");
    if (MODAL_KEY) document.removeEventListener("keydown", MODAL_KEY, true);     // a window opened from another window replaces it
    const opener = MODAL_OPENER && !back.hidden ? MODAL_OPENER : document.activeElement;
    back.hidden = false; back.className = "ed-modal-back";
    back.innerHTML = '<div class="ed-modal' + (opts && opts.wide ? " wide" : "") + (opts && opts.full ? " full" : "") + '" role="dialog" aria-modal="true" tabindex="-1"><button type="button" class="ed-x" aria-label="Close">✕</button>' + html + "</div>";
    const box = back.querySelector(".ed-modal"), h = box.querySelector("h2");
    if (h) { h.id = "edModalTitle"; box.setAttribute("aria-labelledby", "edModalTitle"); }
    let closed = false;
    const close = () => {
      if (closed) return; closed = true;
      if (back.firstChild !== box) return;             // already replaced by another window
      back.hidden = true; back.innerHTML = ""; document.removeEventListener("keydown", key, true); MODAL_KEY = null; MODAL_OPENER = null;
      if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });   // back to where the keyboard was
    };
    // Escape closes; Tab stays inside the window, going round from the last control to the first
    const key = e => {
      if (e.key === "Escape") { e.stopPropagation(); close(); return; }
      if (e.key !== "Tab" || back.classList.contains("tut-on")) return;      // the setup card lets the keyboard reach the editor behind it
      const list = [...box.querySelectorAll('button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled && el.offsetParent !== null && !el.closest("[hidden], details:not([open]) > :not(summary)"));
      if (!list.length) { e.preventDefault(); box.focus(); return; }
      const first = list[0], last = list[list.length - 1], at = document.activeElement;
      if (e.shiftKey && (at === first || at === box || !box.contains(at))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (at === last || !box.contains(at))) { e.preventDefault(); first.focus(); }
    };
    MODAL_KEY = key; MODAL_OPENER = opener;
    back.querySelector(".ed-x").addEventListener("click", close);
    document.addEventListener("keydown", key, true);
    if (wire) wire(box, close);
    const auto = box.querySelector("[autofocus]");
    (auto || box).focus({ preventScroll: true });
    return close;
  };
  let MODAL_KEY = null, MODAL_OPENER = null;
  ED.confirm = (title, text, yesText, onYes, noText, onNo) => ED.modal("<h2>" + esc(title) + "</h2><p>" + esc(text) + '</p><div class="ed-btnrow"><button type="button" class="ed-btn" data-no="1">' + esc(noText || "Cancel") + '</button><button type="button" class="ed-btn ed-primary" data-yes="1">' + esc(yesText) + "</button></div>",
    (m, close) => { m.querySelector("[data-yes]").addEventListener("click", () => { close(); onYes(); }); m.querySelector("[data-no]").addEventListener("click", () => { close(); if (onNo) onNo(); }); });

  /* ---------- 6. The data check ---------- */
  // Errors would break the map, so Publish refuses them. Warnings are worth a look but don't stop Publish.
  const FOUND = new Set();        // files already found on the website, so each Publish doesn't check them all again
  ED.check = async function (opts) {
    const D = ED.data, out = [], S = k => (D.site && D.site[k]) || "";
    const err = (where, msg, go) => out.push({ level: "error", where, msg, go });
    const warn = (where, msg, go) => out.push({ level: "warn", where, msg, go });
    const ids = new Map();
    D.items.forEach((it, i) => {
      const where = "Items: " + (it.NAME || it.ID || "row " + (i + 2));
      if (!it.ID) return err(where, "This item has no ID.");
      if (ids.has(it.ID)) err(where, "Two items share the ID " + it.ID + ".");
      ids.set(it.ID, it);
      if (!it.NAME) warn(where, "This item has no name.", it.ID);
      const lat = parseFloat(it.LAT), lng = parseFloat(it.LONG), hasPos = isFinite(lat) && isFinite(lng);
      if ((it.LAT || it.LONG) && !hasPos) err(where, "Its location isn't a number. Drag its marker to fix it.", it.ID);
      if (!hasPos && it.KIND !== "story") warn(where, "It has no location, so it won't show on the map.", it.ID);
      if (hasPos && (Math.abs(lat) > 90 || Math.abs(lng) > 180)) err(where, "Its location is off the edge of the world.", it.ID);
      if (it.CATEGORY && !D.cats.has(it.CATEGORY)) err(where, "Its category " + it.CATEGORY + " doesn't exist.", it.ID);
      if (it.PART_OF) { const g = D.byId.get(it.PART_OF); if (!g) err(where, "It's part of " + it.PART_OF + ", which doesn't exist.", it.ID); else if (g.PART_OF) err(where, "It's part of a group that is itself in a group. Groups only go one level deep.", it.ID); }
      if (it.ICON && !(D.icons.icons || {})[it.ICON]) warn(where, "Its icon " + it.ICON + " isn't in the icon set.", it.ID);
      String(it.TAGS || "").split("|").map(s => s.trim()).filter(Boolean).forEach(t => { if (!D.tags.has(t)) warn(where, "Its tag " + t + " isn't in the tag list, so it shows with a plain name.", it.ID); });
    });
    D.cats.forEach(c => { if (c.ICON && !(D.icons.icons || {})[c.ICON]) warn("Categories: " + (c.LABEL || c.CODE), "Its icon " + c.ICON + " isn't in the icon set."); });
    const mediaPaths = [];
    D.media.forEach((m, i) => {
      const where = "Media: " + (m.CAPTION || m.FILE || "row " + (i + 2));
      if (!ids.has(m.ITEM_ID)) err(where, "It belongs to " + (m.ITEM_ID || "nothing") + ", which isn't an item.");
      if (!m.FILE) err(where, "It has no file.");
      else if (!/video/i.test(m.KIND || "")) { mediaPaths.push([where, m.FILE]); if (m.THUMB) mediaPaths.push([where, m.THUMB]); }
    });
    const routeIds = new Set();
    ((D.routes && D.routes.features) || []).forEach(f => {
      const p = f.properties || {}, where = "Tours: " + (p.TITLE || p.ID);
      if (!p.ID) return err(where, "A route has no ID.");
      if (routeIds.has(p.ID)) err(where, "Two routes share the ID " + p.ID + ".");
      routeIds.add(p.ID);
      (p.STOPS || []).forEach((s, i) => { if (!ids.has(s.ITEM)) err(where, "Stop " + (i + 1) + " is " + s.ITEM + ", which isn't an item."); });
      if (!f.geometry || !(f.geometry.coordinates || []).length) { if (String(p.TYPE) !== "tour" || !(p.STOPS || []).length) warn(where, "It has no line drawn yet."); }
    });
    const tasks = new Set(D.passport.filter(r => r.TYPE === "task").map(r => r.ID)), stamps = new Set(D.passport.filter(r => r.TYPE === "stamp").map(r => r.ID));
    D.passport.forEach(r => {
      const where = "Passport: " + (r.TITLE || r.ID);
      String(r.NEEDS || "").split("|").map(s => s.trim()).filter(Boolean).forEach(n => {
        if (r.TYPE === "stamp" && !tasks.has(n)) err(where, "It needs task " + n + ", which doesn't exist.");
        if (r.TYPE === "prize" && !tasks.has(n) && !stamps.has(n.split(":")[0]) && !ids.has(n)) err(where, "It needs " + n + ", which isn't a stamp, task or item.");
      });
      if (r.TYPE === "task" && r.SCOPE === "item" && r.TARGET && !ids.has(r.TARGET)) err(where, "It points at " + r.TARGET + ", which isn't an item.");
      if (r.TYPE === "task" && r.SCOPE === "category" && r.TARGET && !D.cats.has(r.TARGET)) err(where, "It points at category " + r.TARGET + ", which doesn't exist.");
    });
    D.happenings.forEach(r => {
      const where = "Happenings: " + (r.NAME || r.ID);
      String(r.FEATURES || "").split("|").map(s => s.trim()).filter(Boolean).forEach(n => { if (!ids.has(n)) err(where, "It features " + n + ", which isn't an item."); });
      if (r.TOUR_ID && !routeIds.has(r.TOUR_ID)) err(where, "It features tour " + r.TOUR_ID + ", which doesn't exist.");
      const rep = String(r.REPEAT || "once").toLowerCase();
      if (!["once", "yearly", "monthly", "weekly", "ongoing", ""].includes(rep)) err(where, "Its repeat setting \"" + r.REPEAT + "\" isn't one the map knows.");
      if ((rep === "once" || rep === "yearly" || rep === "") && !r.START) warn(where, "It has no start date.");
    });
    const W = D.website || {};
    if ((W.events || []).length) warn("Website", "It has events from before events moved to Happenings. Move them in the Website panel, under Events and What's On.");
    (W.closures || []).forEach(c => { if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date || "")) warn("Website: a closed day", "It has no date, so it won't show."); });
    if (!EVENT && W.map && W.map.exhibits && (W.map.exhibitsFolder || "main") === "main" && !D.cats.has(W.map.exhibits)) warn("Website", "Its exhibit cards come from category " + W.map.exhibits + ", which isn't on this map.");
    // ready to share? things that make a map look unfinished (warnings only)
    if (!EVENT) {
      const R = (msg, go) => out.push({ level: "warn", where: "Ready to Share", msg, go });
      const placesOnMap = D.items.filter(i => isFinite(parseFloat(i.LAT)) && isFinite(parseFloat(i.LONG)));
      if (!S("PLACE")) R("The map has no name. Set it in Look, under Name, Badge and Colors.");
      if (!/\S/.test(S("EVENT_TEXT")) || /^Tap a place\. Its card slides up/.test(S("EVENT_TEXT"))) R("The About text is still the standard one. Say who made the map and why, in Look, under About This Map.");
      const unnamed = D.items.filter(i => /^New (Place|Story|Photo Spot)$/.test(i.NAME || ""));
      if (unnamed.length) R(unnamed.length + (unnamed.length > 1 ? " items are" : " item is") + " still called \"" + unnamed[0].NAME + "\".", unnamed[0].ID);
      const withPhoto = new Set(D.media.filter(m => !/audio|video/i.test(m.KIND || "")).map(m => m.ITEM_ID));
      const noPhoto = placesOnMap.filter(i => (i.KIND || "place") !== "story" && !withPhoto.has(i.ID));
      if (noPhoto.length) R(noPhoto.length + " of " + placesOnMap.length + " places have no photo yet. Photos are what visitors tap for.", noPhoto[0].ID);
      const noCat = placesOnMap.filter(i => (i.KIND || "place") === "place" && !i.CATEGORY && !i.PART_OF);
      if (noCat.length) R(noCat.length + (noCat.length > 1 ? " places have" : " place has") + " no category, so " + (noCat.length > 1 ? "they" : "it") + " can't be filtered.", noCat[0].ID);
      if (placesOnMap.length && !["BOUNDS_WEST", "BOUNDS_SOUTH", "BOUNDS_EAST", "BOUNDS_NORTH"].every(k => isFinite(parseFloat(S(k))))) R("There's no visitor area, so visitors can scroll anywhere and Near Me works everywhere. Set one in Map, under Allowed Area.");
    }
    // are the photos and audio really there?
    if (!opts || opts.files !== false) {
      const missing = [];
      await Promise.all(mediaPaths.slice(0, 400).map(async ([where, file]) => {
        if (/^(https?:)?\/\//i.test(file) || file.startsWith("data:")) return;
        const paths = [ED.mediaDir() + file, BASE + "media/" + file];
        if (paths.some(p => PENDING.has(p))) return;
        if (paths.some(p => FOUND.has(p))) return;
        for (const p of paths) { try { const r = await fetch(p, { method: "HEAD", cache: "no-cache" }); if (r.ok) { FOUND.add(p); return; } } catch (e) { /* offline */ } }
        missing.push([where, file]);
      }));
      missing.forEach(([where, file]) => err(where, "The file " + file + " isn't on the website and wasn't uploaded here."));
    }
    accessibility(D, warn);
    return out;
  };
  /* accessibility: things that make the map or website hard to use for someone who can't see well, can't hear,
     or uses a screen reader. Warnings only: they never stop Publish. */
  const lumOf = hex => { const p = [1, 3, 5].map(i => parseInt(String(hex).slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * p[0] + .7152 * p[1] + .0722 * p[2]; };
  const contrastOf = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const isHex = v => /^#[0-9a-f]{6}$/i.test(String(v || ""));
  const VAGUE = /^(click here|here|click|read more|more|link|this|learn more|go|button)\.?$/i;
  function accessibility(D, warn) {
    const A = "Accessibility: ", S = k => (D.site && D.site[k]) || "";
    // photos with no description (the Caption is what a screen reader says)
    const noCap = D.media.filter(m => (m.KIND || "photo") === "photo" && m.FILE && !String(m.CAPTION || "").trim());
    const byItem = new Map(); noCap.forEach(m => byItem.set(m.ITEM_ID, (byItem.get(m.ITEM_ID) || 0) + 1));
    [...byItem].slice(0, 12).forEach(([id, n]) => { const it = D.byId.get(id); warn(A + ((it && it.NAME) || id), n + " photo" + (n === 1 ? " has" : "s have") + " no caption. A screen reader says nothing for " + (n === 1 ? "it" : "them") + ", so add a short caption that says what's in the picture.", id); });
    if (byItem.size > 12) warn(A + "Photos", (byItem.size - 12) + " more places have photos without captions.");
    // sound and video with no words
    D.media.filter(m => /audio|video/i.test(m.KIND || "") && !String(m.TRANSCRIPT || "").trim()).slice(0, 8).forEach(m => { const it = D.byId.get(m.ITEM_ID); warn(A + ((it && it.NAME) || m.ITEM_ID), "Its " + (/audio/i.test(m.KIND) ? "recording" : "video") + " has no transcript, so someone who can't hear it gets nothing. Add the words as a transcript.", m.ITEM_ID); });
    // stories with no words
    D.items.filter(it => it.KIND === "story" && !String(it.TEXT || "").trim()).forEach(it => warn(A + (it.NAME || it.ID), "This story has no text yet, so visitors get only its title.", it.ID));
    // colors that are hard to read
    // the map picks dark or white words for the Theme Color; some middle colors are hard to read either way
    const bar = S("BAR_COLOR"); if (isHex(bar)) { const ink = lumOf(bar) > .45 ? "#14181b" : "#ffffff"; if (contrastOf(bar, ink) < 4.5) warn(A + "Look", "Words on the Theme Color (" + bar + ") are hard to read. A darker or a lighter color reads better for everyone."); }
    // categories told apart only by color
    const looks = new Map(); [...D.cats.values()].forEach(c => { if (!D.items.some(i => i.CATEGORY === c.CODE)) return; const k = (c.ICON || "") + "|" + (c.SHAPE || "circle"); looks.set(k, (looks.get(k) || []).concat(c.LABEL || c.CODE)); });
    looks.forEach(list => { if (list.length > 1) warn(A + "Categories", list.join(", ") + " have the same icon and shape, so only color tells them apart. Someone who sees color differently can't. Give each its own icon or shape."); });
    // the website
    const W = D.website || {}, L = W.look || {}, blocks = Array.isArray(W.blocks) ? W.blocks : [];
    if (!blocks.length) return;
    const pri = L.primary, paper = L.paper || "#fffdf8";
    if (isHex(pri) && contrastOf(pri, "#ffffff") < 4.5) warn(A + "Website colors", "White words on the main color (" + pri + ") are hard to read, like on buttons. A darker main color fixes it.");
    if (isHex(pri) && contrastOf(pri, paper) < 3) warn(A + "Website colors", "The main color is hard to see on the box color, like small labels and links.");
    if (isHex(L.bg) && isHex(L.paper) && contrastOf(L.bg, L.paper) < 1.08) warn(A + "Website colors", "The page and the boxes are almost the same color, so the boxes have no visible edges.");
    const TYPE = { text: "Text and Photo", cards: "Boxes with Buttons", communities: "Communities", plan: "Plan Your Visit", spots: "Photo Spots", photo: "Big Photo", announcements: "Announcements", timeline: "Timeline", schedule: "Schedule by Day", conditions: "Trail Conditions" };
    blocks.filter(b => !b.hidden).forEach(b => {
      const name = A + "Website, " + (TYPE[b.type] || b.type) + " block";
      if (["text", "cards", "communities", "plan", "spots", "announcements", "timeline", "schedule", "conditions"].includes(b.type) && !String(b.title || "").trim()) warn(name, "It has no heading. Headings let screen-reader users jump between sections, so give it one.");
      if (b.type === "photo" && b.photo && !String(b.caption || "").trim()) warn(name, "The big photo has no caption, so a screen reader says nothing for it.");
      const btns = (b.buttons || []).concat(b.button || b.link ? [{ label: b.button, link: b.link }] : []).concat((b.cards || []).filter(c => c.button || c.link).map(c => ({ label: c.button, link: c.link })))
        .concat((b.notes || []).filter(c => c.button || c.link).map(c => ({ label: c.button, link: c.link })));
      btns.forEach(x => {
        if (x.link && !String(x.label || "").trim()) warn(name, "A button has a link but no words, so nobody can tell where it goes.");
        else if (x.label && VAGUE.test(String(x.label).trim())) warn(name, "A button says \"" + x.label + "\". Words that say where it goes (like Explore the Cemetery Survey) help everyone, especially screen-reader users who hear buttons out of order.");
        else if (x.label && !x.link) warn(name, "The button \"" + x.label + "\" has no link yet, so it won't show.");
      });
      (b.cards || []).forEach((c, i) => { if (!String(c.title || "").trim() && (c.text || c.button)) warn(name, "Box " + (i + 1) + " has no title."); });
      (b.entries || []).forEach((c, i) => { if (c.photo && !String(c.title || "").trim()) warn(name, "Date " + (i + 1) + " has a photo but no words saying what happened."); });
    });
    if (blocks.some(b => b.type === "hero" && !b.hidden) && !String((W.text || {}).heroTitle || "").trim()) warn(A + "Website header", "The header has no headline. It's the page's main heading, which screen readers and search engines look for first.");
  }

  /* ---------- 7. Publish, ZIP and Restore ---------- */
  // GitHub settings. The token is kept on this computer only if "Remember the Token" is on; otherwise only until the tab closes.
  const GH = {
    get: () => { let v = {}; try { v = JSON.parse(localStorage.getItem(KEY("gh")) || "{}"); } catch (e) { /* fine */ } try { const s = sessionStorage.getItem(KEY("gh_token")); if (s && !v.token) v.token = s; } catch (e) { /* fine */ } return v; },
    set: v => { try { const keep = Object.assign({}, v); if (!v.remember) { sessionStorage.setItem(KEY("gh_token"), v.token || ""); delete keep.token; } else sessionStorage.removeItem(KEY("gh_token")); localStorage.setItem(KEY("gh"), JSON.stringify(keep)); } catch (e) { /* fine */ } },
    forget: () => { try { const v = JSON.parse(localStorage.getItem(KEY("gh")) || "{}"); delete v.token; localStorage.setItem(KEY("gh"), JSON.stringify(v)); sessionStorage.removeItem(KEY("gh_token")); } catch (e) { /* fine */ } }
  };
  function summary() {
    const lines = [];
    changedFiles().forEach(c => {
      const f = F[c.name];
      if (f && f.kind === "csv") {
        const key = f.cols.includes("ID") ? "ID" : f.cols.includes("CODE") ? "CODE" : f.cols.includes("KEY") ? "KEY" : null;
        const before = f.orig ? parseCSV(f.orig).rows : [];
        if (key) {
          const b = new Map(before.map(r => [r[key], JSON.stringify(r)])), a = new Map(f.rows.map(r => [r[key], JSON.stringify(r)]));
          const added = [...a.keys()].filter(k => !b.has(k)), removed = [...b.keys()].filter(k => !a.has(k)), changed = [...a.keys()].filter(k => b.has(k) && b.get(k) !== a.get(k));
          const nm = k => { const r = f.rows.find(x => x[key] === k) || before.find(x => x[key] === k) || {}; return r.NAME || r.TITLE || r.LABEL || k; };
          const bits = [];
          if (added.length) bits.push("added " + added.map(nm).slice(0, 4).join(", ") + (added.length > 4 ? " and " + (added.length - 4) + " more" : ""));
          if (changed.length) bits.push("changed " + changed.map(nm).slice(0, 4).join(", ") + (changed.length > 4 ? " and " + (changed.length - 4) + " more" : ""));
          if (removed.length) bits.push("removed " + removed.map(nm).slice(0, 4).join(", ") + (removed.length > 4 ? " and " + (removed.length - 4) + " more" : ""));
          lines.push([c.path, bits.join("; ") || "reordered"]);
        } else lines.push([c.path, "changed"]);
      } else lines.push([c.path, c.name === "event.json" ? "event folder settings" : "changed"]);
    });
    PENDING.forEach((b, p) => lines.push([p, "new file (" + Math.max(1, Math.round(b.size / 1024)) + " KB)"]));
    if (WIPE) WIPE_FOLDERS.forEach(d => lines.unshift([d, "every file in this folder will be deleted (Start Over)"]));
    return lines;
  }
  ED.summary = summary;
  /* ---------- backups of unpublished work ----------
     Unpublished changes live in this browser. Every few minutes (and before Publish, Discard, Start Over, Recover or Load)
     a snapshot goes into this browser's database, which has much more room than its everyday storage. The last 25 are kept.
     Recover Earlier Work brings one back; Save My Drafts to a File keeps a copy anywhere. Photos are kept once, shared by snapshots. */
  const bk = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open("ets-backups:" + SCOPE, 1); r.onupgradeneeded = () => { r.result.createObjectStore("snaps", { keyPath: "t" }); r.result.createObjectStore("blobs"); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
    const tx = async (store, mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(store, mode), s = t.objectStore(store); let out; const r = fn(s); if (r) r.onsuccess = () => { out = r.result; }; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); }); };
    return {
      put: snap => tx("snaps", "readwrite", s => s.put(snap)),
      all: () => tx("snaps", "readonly", s => s.getAll()),
      del: t => tx("snaps", "readwrite", s => s.delete(t)),
      putBlob: (k, b) => tx("blobs", "readwrite", s => s.put(b, k)),
      getBlob: k => tx("blobs", "readonly", s => s.get(k)),
      blobKeys: () => tx("blobs", "readonly", s => s.getAllKeys()),
      delBlob: k => tx("blobs", "readwrite", s => s.delete(k))
    };
  })();
  const KEEP = 25;
  let lastSig = "";
  function currentWork() {          // everything unpublished, as text plus the names of new photos
    const texts = {}; FILES.forEach(n => { const f = F[n]; if (f.text !== (f.orig == null ? serialize(load1(n, null)) : f.orig)) texts[n] = f.text; });
    return { texts, extra: [...EXTRA_FILES.entries()], pending: [...PENDING.entries()].map(([p, b]) => [p, p + "|" + b.size]), wipe: WIPE };
  }
  async function snapshot(label, force) {
    try {
      const w = currentWork(), sig = JSON.stringify([w.texts, w.extra, w.pending.map(x => x[1]), w.wipe]);
      const empty = !Object.keys(w.texts).length && !w.extra.length && !w.pending.length && !w.wipe;
      if (empty || (!force && sig === lastSig)) return false;
      for (const [p, key] of w.pending) await bk.putBlob(key, PENDING.get(p));
      const changes = summary().map(l => l[0] + ": " + l[1]);
      await bk.put({ t: Date.now(), label: label || "Saved automatically", texts: w.texts, extra: w.extra, pending: w.pending, wipe: w.wipe, changes });
      lastSig = sig;
      const all = (await bk.all()).sort((a, b) => b.t - a.t), drop = all.slice(KEEP);
      for (const s of drop) await bk.del(s.t);
      const used = new Set(all.slice(0, KEEP).flatMap(s => s.pending.map(x => x[1])));
      for (const k of await bk.blobKeys()) if (!used.has(k)) await bk.delBlob(k);
      return true;
    } catch (e) { return false; }
  }
  ED.snapshot = snapshot;
  async function applyWork(w) {     // put a snapshot (or a drafts file) back as the unpublished work
    FILES.forEach(n => { const f = F[n], text = w.texts[n] != null ? w.texts[n] : f.orig; const fresh = load1(n, text); Object.assign(f, { cols: fresh.cols, rows: fresh.rows, data: fresh.data }); f.text = serialize(f); setDraft(f.path, f.text === f.orig ? null : f.text); });
    EXTRA_FILES.forEach((t, p) => setDraft(p, null)); EXTRA_FILES.clear();
    (w.extra || []).forEach(([p, t]) => { EXTRA_FILES.set(p, t); setDraft(p, t); });
    PENDING.forEach((b, p) => idb.del(p)); PENDING.clear();
    for (const [p, b] of w.blobs || []) if (b) { PENDING.set(p, b); idb.put(p, b); }
    setWipe(!!w.wipe); UNDO.length = 0;
    ED.selected = null; ED.closeInspector && ED.closeInspector(); afterChange("all"); rerender();
  }
  const when = t => { const d = new Date(t), today = new Date().toDateString() === d.toDateString(); return (today ? "Today" : d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })) + ", " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); };
  ED.openRecover = async function () {
    let list = []; try { list = (await bk.all()).sort((a, b) => b.t - a.t); } catch (e) { /* none */ }
    ED.modal("<h2>Recover Earlier Work</h2><p class=\"ed-note\">Unpublished work is saved here every few minutes, and before Publish, Discard and Start Over. Pick one to bring it back. What you have now is saved first, so you can come back to it.</p>" +
      (list.length ? '<div class="ed-snaps">' + list.map((s, i) => '<div class="ed-snap"><div><b>' + esc(when(s.t)) + "</b> <small>" + esc(s.label) + "</small><ul>" + (s.changes || []).slice(0, 4).map(c => "<li>" + esc(c) + "</li>").join("") + ((s.changes || []).length > 4 ? "<li>and " + ((s.changes || []).length - 4) + " more</li>" : "") + '</ul></div><button type="button" class="ed-btn ed-small" data-snap="' + i + '">Bring This Back</button></div>').join("") + "</div>" : '<p class="ed-note"><b>No saved work yet.</b> Snapshots start once something has changed.</p>') +
      '<h3>Keep a Copy Somewhere Else</h3><p class="ed-note">A drafts file holds every unpublished change and photo. Load it on this or another computer.</p><div class="ed-btnrow"><button type="button" class="ed-btn" data-savefile>Save My Drafts to a File</button><label class="ed-btn">Load Drafts From a File<input type="file" accept=".json,application/json" hidden data-loadfile></label></div>', (m, close) => {
      m.querySelectorAll("[data-snap]").forEach(b => b.addEventListener("click", async () => {
        const s = list[+b.dataset.snap]; await snapshot("Before recovering earlier work", true);
        const blobs = []; for (const [p, key] of s.pending || []) blobs.push([p, await bk.getBlob(key)]);
        await applyWork({ texts: s.texts, extra: s.extra, blobs, wipe: s.wipe }); close(); ED.toast("Brought back the work from " + when(s.t) + ". Your work from just before is saved too.", 6000);
      }));
      m.querySelector("[data-savefile]").addEventListener("click", saveDraftsFile);
      m.querySelector("[data-loadfile]").addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; try { await loadDraftsFile(f); close(); } catch (err) { ED.toast(err.message, 6000); } });
    }, { wide: true });
  };
  async function saveDraftsFile() {
    const w = currentWork(), pending = [];
    for (const [p] of w.pending) { const b = PENDING.get(p); pending.push({ path: p, type: b.type, data: await b64(b) }); }
    if (!Object.keys(w.texts).length && !w.extra.length && !pending.length) { ED.toast("There are no unpublished changes to save."); return; }
    const blob = new Blob([JSON.stringify({ format: "ets-drafts", version: 1, scope: SCOPE, saved: new Date().toISOString(), texts: w.texts, extra: w.extra, pending, wipe: w.wipe })], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "drafts-" + (ED.site("PLACE") || "map").replace(/[^\w-]+/g, "-").toLowerCase() + "-" + new Date().toISOString().slice(0, 10) + ".json"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); ED.toast("Saved. Keep the file somewhere safe; Load Drafts From a File brings it back.");
  }
  async function loadDraftsFile(file) {
    let d; try { d = JSON.parse(await file.text()); } catch (e) { throw new Error("That file isn't a drafts file."); }
    if (!d || d.format !== "ets-drafts" || typeof d.texts !== "object") throw new Error("That file isn't a drafts file from this editor.");
    const okName = n => FILES.includes(n), texts = {}; Object.keys(d.texts).forEach(n => { if (okName(n) && typeof d.texts[n] === "string") texts[n] = d.texts[n]; });
    const blobs = (d.pending || []).filter(x => x && typeof x.path === "string" && typeof x.data === "string" && !/(^|\/)\.\.(\/|$)/.test(x.path)).map(x => [x.path, new Blob([Uint8Array.from(atob(x.data), c => c.charCodeAt(0))], { type: x.type || "application/octet-stream" })]);
    await snapshot("Before loading a drafts file", true);
    await applyWork({ texts, extra: (d.extra || []).filter(x => Array.isArray(x) && typeof x[0] === "string" && typeof x[1] === "string"), blobs, wipe: !!d.wipe });
    ED.toast("Loaded the drafts from " + (d.saved ? when(Date.parse(d.saved)) : "the file") + ". Your work from just before is saved in Recover Earlier Work.", 6000);
  }
  // can this browser keep work at all? (some private windows can't)
  function storageCheck() {
    let ok = true; try { localStorage.setItem(KEY("probe"), "1"); localStorage.removeItem(KEY("probe")); } catch (e) { ok = false; }
    if (!ok) { const b = h("div", "ed-storewarn", "<b>This browser can't keep your work.</b> It may be a private window. Changes vanish when the tab closes, so Publish, or use Save My Drafts to a File (Help → Recover Earlier Work), before closing."); document.body.appendChild(b); return; }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { if (e.quota && e.usage / e.quota > 0.85) ED.toast("This browser's storage is almost full. Publish soon, or use Save My Drafts to a File.", 8000); }).catch(() => {});
  }
  setInterval(() => snapshot(), 3 * 60 * 1000);
  addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") snapshot(); });

  ED.openPublish = async function () {
    const close = ED.modal('<h2>Publish</h2><p class="ed-note">Checking the data first…</p>', null, { wide: true });
    const problems = await ED.check();
    const errors = problems.filter(p => p.level === "error"), isA = p => /^Accessibility: /.test(p.where), warns = problems.filter(p => p.level === "warn" && !isA(p)), a11y = problems.filter(p => p.level === "warn" && isA(p)).map(p => Object.assign({}, p, { where: p.where.replace(/^Accessibility: /, "") }));
    const lines = summary();
    const gh = GH.get();
    const target = localStorage.getItem(KEY("target")) || "github";
    const html = "<h2>Publish</h2>" +
      (errors.length ? '<div class="ed-alert bad"><b>' + errors.length + " problem" + (errors.length > 1 ? "s" : "") + " must be fixed first.</b> These would break the map.</div>" + probList(errors) : '<div class="ed-alert good"><b>The data check passed.</b></div>') +
      (problems.length ? '<div class="ed-btnrow"><button type="button" class="ed-btn ed-small" data-copy="1">Copy Report</button></div>' : "") +
      (warns.length ? "<details class=\"ed-sec\"><summary>" + warns.length + " thing" + (warns.length > 1 ? "s" : "") + " worth a look (they won't stop Publish)</summary>" + probList(warns) + "</details>" : "") +
      (a11y.length ? "<details class=\"ed-sec\"><summary>" + a11y.length + " way" + (a11y.length > 1 ? "s" : "") + " to make it easier for everyone to use (they won't stop Publish)</summary><p class=\"ed-note\">For visitors who use a screen reader, see color differently or can't hear audio.</p>" + probList(a11y) + "</details>" : "") +
      "<h3>What Will Change</h3>" + (lines.length ? plainSummary() + '<details class="ed-files"><summary>Show the files</summary><ul class="ed-changes">' + lines.map(l => "<li><b>" + esc(l[0]) + "</b> " + esc(l[1]) + "</li>").join("") + "</ul></details>" : '<p class="ed-note">Nothing has changed since the last publish.</p>') +
      '<h3>Where to Publish</h3><div class="ed-seg" role="radiogroup"><button type="button" data-t="github"' + (target === "github" ? ' aria-pressed="true"' : "") + '>GitHub</button><button type="button" data-t="zip"' + (target === "zip" ? ' aria-pressed="true"' : "") + ">Download as ZIP</button></div>" +
      '<div class="ed-target" data-for="github"><div class="ed-grid2">' +
      '<label class="ed-field"><span class="ed-label">Owner</span><input class="ed-input" name="owner" value="' + esc(gh.owner || "") + '" placeholder="your-github-name"></label>' +
      '<label class="ed-field"><span class="ed-label">Repository</span><input class="ed-input" name="repo" value="' + esc(gh.repo || "") + '" placeholder="my-map"></label>' +
      '<label class="ed-field"><span class="ed-label">Branch</span><input class="ed-input" name="branch" value="' + esc(gh.branch || "main") + '"></label>' +
      '<label class="ed-field"><span class="ed-label">Folder in the Repository</span><input class="ed-input" name="folder" value="' + esc(gh.folder || "") + '" placeholder="blank if the map is at the top"></label></div>' +
      '<label class="ed-field"><span class="ed-label">Access Token</span><input class="ed-input" name="token" type="password" value="' + esc(gh.token || "") + '" autocomplete="off"><small class="ed-help">A GitHub fine-grained token with Contents: Read and Write for this repository. It never leaves this device except to talk to GitHub.</small></label>' +
      '<label class="ed-toggle"><input type="checkbox" name="remember"' + (gh.remember === false ? "" : " checked") + '><span class="ed-switch"></span><span class="ed-tl"><b>Remember the Token on This Computer</b><small>Turn off on a shared or public computer: it\'s then forgotten when this tab closes.</small></span></label>' +
      '<div class="ed-btnrow"><button type="button" class="ed-btn" data-test="1">Test the Connection</button><button type="button" class="ed-btn" data-restore="1">Restore…</button><button type="button" class="ed-btn" data-update="1">Update the Program…</button><button type="button" class="ed-btn" data-forget="1">Forget the Token</button></div></div>' +
      '<div class="ed-target" data-for="zip"><p class="ed-note">A ZIP works with any web host: upload its files through your host\'s file manager or FTP, keeping the folders.</p>' +
      '<label class="ed-toggle"><input type="checkbox" name="whole"><span class="ed-switch"></span><span class="ed-tl"><b>The Whole Site</b><small>Off: only the changed files. On: every file, for a brand-new host.</small></span></label></div>' +
      '<div class="ed-prog" hidden><ol class="ed-steps"><li data-s="0">Check</li><li data-s="1">Send the changes</li><li data-s="2">GitHub builds the site</li><li data-s="3">Live</li></ol><div class="pp-bar"><span></span></div><small></small><div class="ed-live" hidden></div></div>' +
      '<div class="ed-btnrow end"><button type="button" class="ed-btn ed-danger" data-discard="1"' + (lines.length ? "" : " hidden") + '>Discard All Changes…</button><button type="button" class="ed-btn" data-recover="1">Recover Earlier Work…</button><button type="button" class="ed-btn ed-primary" data-go="1"' + (errors.length || (!lines.length && target === "github") ? " disabled" : "") + ">Publish Now</button></div>";
    close();
    ED.modal(html, (m, closeM) => {
      const cp = m.querySelector("[data-copy]");
      if (cp) cp.addEventListener("click", async () => { const txt = "Data check, " + new Date().toLocaleString() + "\n" + problems.map(p => (p.level === "error" ? "PROBLEM: " : "Worth a look: ") + p.where + ": " + p.msg).join("\n"); try { await navigator.clipboard.writeText(txt); ED.toast("Report copied."); } catch (e) { ED.modal('<h2>Report</h2><textarea class="ed-code" rows="10">' + esc(txt) + "</textarea>"); } });
      m.querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => { closeM(); const it = ED.data.byId.get(b.dataset.goto); if (it) ED.select(it); }));
      const seg = () => m.querySelector('.ed-seg [aria-pressed="true"]').dataset.t;
      const syncT = () => { m.querySelectorAll(".ed-target").forEach(t => { t.hidden = t.dataset.for !== seg(); }); m.querySelector("[data-go]").disabled = !!errors.length || (!lines.length && seg() === "github" ); };
      m.querySelectorAll(".ed-seg button").forEach(b => b.addEventListener("click", () => { m.querySelectorAll(".ed-seg button").forEach(x => x.removeAttribute("aria-pressed")); b.setAttribute("aria-pressed", "true"); localStorage.setItem(KEY("target"), b.dataset.t); syncT(); }));
      syncT();
      const read = () => { const v = {}; ["owner", "repo", "branch", "folder", "token"].forEach(k => { v[k] = m.querySelector('[name="' + k + '"]').value.trim(); }); v.folder = v.folder.replace(/^\/+|\/+$/g, ""); v.remember = m.querySelector('[name="remember"]').checked; GH.set(v); return v; };
      m.querySelector("[data-forget]").addEventListener("click", () => { GH.forget(); m.querySelector('[name="token"]').value = ""; say("The token is forgotten on this computer.", 0); });
      const prog = m.querySelector(".ed-prog"), bar = prog.querySelector("span"), msg = prog.querySelector("small");
      const say = (t, pct) => { prog.hidden = false; msg.textContent = t; if (pct != null) bar.style.width = pct + "%"; stepTo(/^Connecting|^Checking/.test(t) ? 0 : /^Sending|^Listing/.test(t) ? 1 : null); };
      const stepTo = (i, done) => { if (i == null) return; m.querySelectorAll(".ed-steps li").forEach(li => { const k = +li.dataset.s; li.className = k < i || (done && k === i) ? "done" : k === i ? "now" : ""; }); };
      m.querySelector("[data-test]").addEventListener("click", async () => { const v = read(); try { await gh(v, "GET", ""); say("Connected to " + v.owner + "/" + v.repo + ".", 100); } catch (e) { say(e.message, 0); } });
      m.querySelector("[data-restore]").addEventListener("click", () => { const v = read(); closeM(); openRestore(v); });
      m.querySelector("[data-update]").addEventListener("click", () => { const v = read(); if (!v.owner || !v.repo || !v.token) { say("Fill in Owner, Repository and Access Token first: the update goes through the same connection.", 0); return; } closeM(); openUpdate(v); });
      m.querySelector("[data-recover]").addEventListener("click", () => { closeM(); ED.openRecover(); });
      m.querySelector("[data-discard]").addEventListener("click", () => { closeM(); ED.confirm("Discard All Changes?", "Every change since the last publish will be thrown away, including uploaded photos that weren't published.", "Discard Them", ED.discardAll); });
      let force = false;
      m.querySelector("[data-go]").addEventListener("click", async e => {
        e.target.disabled = true;
        await snapshot("Just before publishing", true);
        const wiping = WIPE;
        try {
          if (seg() === "zip") { await publishZip(m.querySelector('[name="whole"]').checked, say); }
          else { const v = read(); if (!v.owner || !v.repo || !v.token) throw new Error("Fill in Owner, Repository and Access Token first."); await publishGitHub(v, say, force); }
          const sent = changedFiles().slice().sort((a, b) => a.text.length - b.text.length)[0], liveCheck = sent ? { path: sent.path, text: sent.text } : null, nPhotos = PENDING.size;
          finishPublish(seg() !== "zip");
          if (seg() === "zip") say(wiping ? "The ZIP is downloading. On your host, delete the media, events and overlays folders, then upload the ZIP's files." : "The ZIP is downloading. Upload its files to your host to finish.", 100);
          else { say("Saved to GitHub" + (nPhotos ? ", with " + nPhotos + " new photo" + (nPhotos === 1 ? "" : "s") : "") + ". GitHub is building the site now; this usually takes a minute or two. You can close this window: the editor keeps watching.", 100); stepTo(2); watchLive(read(), liveCheck, m, stepTo); }
          e.target.textContent = "Published"; e.target.disabled = true;
        } catch (err) {
          if (err.conflicts) { force = true; say("Someone else changed " + err.conflicts.join(", ") + " on GitHub since this editor opened. Publishing now would replace their changes. Reload the editor to get them first, or press Publish Anyway.", 0); e.target.textContent = "Publish Anyway"; }
          else say("Publish didn't finish, and nothing on the live site changed: " + err.message + " Your changes are still here; try again.", 0);
          e.target.disabled = false;
        }
      });
    }, { wide: true });
  };
  // what will change, in plain words: "Places, stories and photo spots: added 2, changed 1" and "3 new photos (1.4 MB)"
  const PLAIN = { "items.csv": "Places, stories and photo spots", "categories.csv": "Categories", "happenings.csv": "Happenings", "website.json": "The website", "site.csv": "Settings and look", "media.csv": "Photo details", "map.json": "The map's outline and inside maps", "routes.geojson": "Tour and trail lines", "icons.json": "Icons", "tags.csv": "Tags", "passport.csv": "Passport", "event.json": "This event's settings" };
  function plainSummary() {
    const rows = []; let photos = 0, bytes = 0;
    summary().forEach(([p, what]) => {
      if (PENDING.has(p)) { photos++; bytes += PENDING.get(p).size; return; }
      const name = p.split("/").pop(); if (/every file in this folder/.test(what)) { rows.push(["Start Over", "deletes the old photos, events and overlays"]); return; }
      rows.push([PLAIN[name] || name, what === "changed" ? "changed" : what]);
    });
    if (photos) rows.push([photos + " new photo" + (photos === 1 ? "" : "s"), (bytes / 1048576 >= 0.1 ? (bytes / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB") + " to upload"]);
    return '<ul class="ed-plain">' + rows.map(r => "<li><b>" + esc(r[0]) + ":</b> " + esc(r[1]) + "</li>").join("") + "</ul>";
  }
  // after a GitHub publish: watch the live site until the new version is there, then say so
  async function watchLive(v, check, m, stepTo) {
    const box = m.querySelector(".ed-live"), pre = v.folder ? v.folder + "/" : "";
    let base = "https://" + v.owner.toLowerCase() + ".github.io/" + (v.repo.toLowerCase() === v.owner.toLowerCase() + ".github.io" ? "" : v.repo + "/");
    try { const pg = await gh(v, "GET", "/pages"); if (pg && pg.html_url) base = pg.html_url.replace(/\/?$/, "/"); } catch (e) { /* the token may not see Pages settings: use the usual address */ }
    const site = base + pre, done = ok => {
      box.hidden = false;
      box.innerHTML = ok ? '<b>✓ Live now.</b> Visitors see the new version. <a href="' + esc(site) + '" target="_blank" rel="noopener">Open the website</a> · <a href="' + esc(site + "map.html") + '" target="_blank" rel="noopener">Open the map</a> <small>(if you still see the old one, refresh with Ctrl+Shift+R)</small>'
        : "<b>GitHub is taking longer than usual.</b> Your changes are saved there and will appear soon; sometimes it takes up to 10 minutes. " + '<a href="' + esc(site) + '" target="_blank" rel="noopener">Open the website</a> to check.';
      if (ok) stepTo(3, true);
      box.scrollIntoView({ block: "nearest", behavior: "smooth" });
      $("edSaved").textContent = ok ? "Live" : "Published";
      ED.toast(ok ? "Your changes are live." : "Published. GitHub is still building the site.", 5000);
    };
    if (!check) { setTimeout(() => done(true), 60000); return; }
    const norm = t => String(t).replace(/\r\n/g, "\n").trim();
    for (let i = 0; i < 48; i++) {                     // about 4 minutes
      await new Promise(r => setTimeout(r, 5000));
      try { const r = await fetch(site + check.path.slice(pre.length) + "?live=" + Date.now(), { cache: "no-store" }); if (r.ok && norm(await r.text()) === norm(check.text)) { done(true); return; } } catch (e) { /* not yet */ }
    }
    done(false);
  }
  function probList(list) { return '<ul class="ed-probs">' + list.map(p => "<li><b>" + esc(p.where) + "</b> " + esc(p.msg) + (p.go ? ' <button type="button" class="ed-btn ed-small" data-goto="' + esc(p.go) + '">Show Me</button>' : "") + "</li>").join("") + "</ul>"; }
  function finishPublish(toGitHub) {            // what was published is now the new starting point
    if (toGitHub) changedFiles().forEach(c => setJust(c.path, c.text));
    FILES.forEach(n => { const f = F[n]; f.orig = f.text; if (toGitHub) f.raw = f.text; setDraft(f.path, null); });
    if (EVENT) { ED.eventOrig = JSON.stringify(eventInfo, null, 2) + "\n"; setDraft(eventDir() + "event.json", null); }
    EXTRA_FILES.forEach((t, p) => setDraft(p, null)); EXTRA_FILES.clear();
    PENDING.forEach((b, p) => idb.del(p)); PENDING.clear();
    UNDO.length = 0; setWipe(false);
    try { localStorage.setItem(KEY("did_publish"), "1"); } catch (e) { /* fine */ }
    $("edSaved").textContent = "Published " + new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }

  // GitHub: every publish is one commit, so Restore can always go back one step
  async function gh(v, method, path, body) {
    const r = await fetch("https://api.github.com/repos/" + encodeURIComponent(v.owner) + "/" + encodeURIComponent(v.repo) + path, { method, headers: { Authorization: "Bearer " + v.token, Accept: "application/vnd.github+json", "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      if (r.status === 401) throw new Error("GitHub didn't accept the access token.");
      if (r.status === 404) throw new Error("GitHub couldn't find that repository or branch, or the token can't see it.");
      if (r.status === 403 || r.status === 422) throw new Error("GitHub refused: " + (t.slice(0, 160) || r.status));
      throw new Error("GitHub said " + r.status);
    }
    return r.status === 204 ? null : r.json();
  }
  const b64 = async blob => { const buf = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return btoa(s); };
  async function gitSha(text) {      // the fingerprint GitHub gives a file's contents (text, or bytes)
    const body = typeof text === "string" ? new TextEncoder().encode(text) : text, head = new TextEncoder().encode("blob " + body.length + "\0"), all = new Uint8Array(head.length + body.length);
    all.set(head); all.set(body, head.length);
    return [...new Uint8Array(await crypto.subtle.digest("SHA-1", all))].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  async function publishGitHub(v, say, force) {
    const pre = v.folder ? v.folder + "/" : "";
    const files = changedFiles(), media = [...PENDING.entries()];
    if (!files.length && !media.length && !WIPE) throw new Error("Nothing has changed.");
    say("Connecting to GitHub…", 5);
    if (!force) {                     // has anyone else changed these files since this editor opened?
      const conflicts = [];
      for (const fl of files) {
        const f = F[fl.name]; if (!f || f.path !== fl.path || f.raw == null) continue;
        try { const cur = await gh(v, "GET", "/contents/" + (pre + fl.path).split("/").map(encodeURIComponent).join("/") + "?ref=" + encodeURIComponent(v.branch || "main")); if (cur && cur.sha && cur.sha !== await gitSha(f.raw)) conflicts.push(fl.path); } catch (e) { /* a new file, or not readable: nothing to compare */ }
      }
      if (conflicts.length) { const er = new Error("conflict"); er.conflicts = conflicts; throw er; }
    }
    const ref = await gh(v, "GET", "/git/ref/heads/" + encodeURIComponent(v.branch || "main"));
    const head = ref.object.sha;
    const commit = await gh(v, "GET", "/git/commits/" + head);
    const tree = []; const total = files.length + media.length; let n = 0;
    for (const f of files) { const b = await gh(v, "POST", "/git/blobs", { content: f.text, encoding: "utf-8" }); tree.push({ path: pre + f.path, mode: "100644", type: "blob", sha: b.sha }); say("Sending " + f.path, 10 + 80 * (++n) / total); }
    for (const [p, blob] of media) { const b = await gh(v, "POST", "/git/blobs", { content: await b64(blob), encoding: "base64" }); tree.push({ path: pre + p, mode: "100644", type: "blob", sha: b.sha }); say("Sending " + p, 10 + 80 * (++n) / total); }
    if (WIPE) {                     // Start Over: delete every published file in the upload folders (new uploads since then stay)
      say("Listing the old files to delete…", 92);
      const all = await gh(v, "GET", "/git/trees/" + commit.tree.sha + "?recursive=1");
      if (all.truncated) throw new Error("This repository is too big for GitHub to list in one go, so the old files can't be deleted from here. Delete the media, events and overlays folders on GitHub (or with GitHub Desktop), then publish again.");
      const keep = new Set(tree.map(x => x.path)), dirs = WIPE_FOLDERS.map(d => pre + d);
      all.tree.forEach(x => { if (x.type === "blob" && dirs.some(d => x.path.startsWith(d)) && !keep.has(x.path)) tree.push({ path: x.path, mode: x.mode, type: "blob", sha: null }); });
      if (!tree.length) throw new Error("Nothing has changed.");
    }
    const t = await gh(v, "POST", "/git/trees", { base_tree: commit.tree.sha, tree });
    const msg = (WIPE ? "Map editor: Start Over. " : "Map editor: ") + summary().filter(l => !WIPE_FOLDERS.includes(l[0])).slice(0, 6).map(l => l[0].split("/").pop() + " " + l[1]).join("; ").slice(0, 300);
    const c = await gh(v, "POST", "/git/commits", { message: msg, tree: t.sha, parents: [head] });
    await gh(v, "PATCH", "/git/refs/heads/" + encodeURIComponent(v.branch || "main"), { sha: c.sha });
    say("Published.", 100);
  }
  /* ---------- Update the Program: a new version's ZIP goes up, but only its program files ----------
     Data, photos and the website file are never sent, whatever is in the ZIP. One commit, so Restore can undo it. */
  const NOT_PROGRAM = /^(data|media|events|overlays|thumbs|photos|uploads)\//i;
  function isProgram(p) {
    if (NOT_PROGRAM.test(p) || /(^|\/)website\.json$/i.test(p) || /(^|\/)\./.test(p)) return false;
    if (/^(app|samples)\//.test(p)) return true;
    return /^[^/]+\.(html|js|css|png|svg|ico|md|webmanifest)$/i.test(p) || p === "manifest.json";
  }
  async function readZip(file) {            // the files in a ZIP: [{ path, data: Uint8Array }]
    const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer), dec = new TextDecoder();
    let eocd = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("That isn't a ZIP file the editor can read.");
    const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const out = [];
    for (let k = 0; k < count; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("That ZIP file looks damaged.");
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), loc = dv.getUint32(p + 42, true);
      const name = dec.decode(buf.subarray(p + 46, p + 46 + nlen)); p += 46 + nlen + xlen + clen;
      if (name.endsWith("/")) continue;
      const start = loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true), raw = buf.subarray(start, start + csize);
      let data;
      if (method === 0) data = raw.slice();
      else if (method === 8 && window.DecompressionStream) data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
      else throw new Error("This browser can't unpack that ZIP. Try it in a current Chrome, Edge, Firefox or Safari.");
      out.push({ path: name.replace(/\\/g, "/"), data });
    }
    return out;
  }
  function openUpdate(v) {
    ED.modal('<h2>Update the Program</h2><p class="ed-note"><b>Running now: version ' + ED.VERSION + '.</b> Pick the update ZIP (like <b>ets-update-no-data.zip</b>). Only the program files in it go to GitHub: your places, photos, happenings, website and settings are never touched, even if the ZIP has data in it. Files that are already the same are skipped. It\'s one publish, so <b>Restore → Undo This Publish</b> can take it back.</p>' +
      '<label class="ed-updrop"><input type="file" accept=".zip,application/zip" hidden><span>Choose the ZIP, or drop it here</span></label><div class="ed-upsum"></div>' +
      '<div class="ed-prog" hidden><div class="pp-bar"><span></span></div><small></small></div><div class="ed-btnrow end"><button type="button" class="ed-btn" data-cancel>Cancel</button><button type="button" class="ed-btn ed-primary" data-up disabled>Update Now</button></div>', (m, close) => {
      const inp = m.querySelector("input"), drop = m.querySelector(".ed-updrop"), sum = m.querySelector(".ed-upsum"), go = m.querySelector("[data-up]");
      const prog = m.querySelector(".ed-prog"), bar = prog.querySelector("span"), msg = prog.querySelector("small"), say = (t, pct) => { prog.hidden = false; msg.textContent = t; if (pct != null) bar.style.width = pct + "%"; };
      let send = [];
      m.querySelector("[data-cancel]").addEventListener("click", close);
      const take = async file => {
        go.disabled = true; sum.innerHTML = ""; send = [];
        try {
          let files = await readZip(file);
          const root = files.find(f => /(^|\/)edit\.html$/.test(f.path) && files.some(g => g.path === f.path.replace(/edit\.html$/, "app/ed-core.js")));
          if (!root) throw new Error("That ZIP doesn't look like a program update: it has no edit.html and app folder.");
          const pre = root.path.replace(/edit\.html$/, "");
          files = files.filter(f => f.path.startsWith(pre)).map(f => ({ path: f.path.slice(pre.length), data: f.data }));
          send = files.filter(f => isProgram(f.path)); const left = files.filter(f => !isProgram(f.path));
          sum.innerHTML = "<p><b>" + send.length + " program files</b> will be checked and sent if they changed.</p>" + (left.length ? '<p class="ed-note">Left out, so your own copies stay as they are: ' + left.length + " file" + (left.length === 1 ? "" : "s") + " (" + esc([...new Set(left.map(f => f.path.split("/")[0]))].slice(0, 6).join(", ")) + ").</p>" : "");
          go.disabled = !send.length;
        } catch (e) { sum.innerHTML = '<p class="ed-note">' + esc(e.message) + "</p>"; }
      };
      inp.addEventListener("change", () => inp.files[0] && take(inp.files[0]));
      drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("on"); });
      drop.addEventListener("dragleave", () => drop.classList.remove("on"));
      drop.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("on"); const f = e.dataTransfer.files[0]; if (f) take(f); });
      go.addEventListener("click", async () => {
        go.disabled = true;
        try {
          const pre = v.folder ? v.folder + "/" : "", br = encodeURIComponent(v.branch || "main");
          say("Connecting to GitHub…", 3);
          const ref = await gh(v, "GET", "/git/ref/heads/" + br), head = ref.object.sha, commit = await gh(v, "GET", "/git/commits/" + head);
          const have = new Map(); try { const all = await gh(v, "GET", "/git/trees/" + commit.tree.sha + "?recursive=1"); (all.tree || []).forEach(x => x.type === "blob" && have.set(x.path, x.sha)); } catch (e) { /* send them all */ }
          const tree = []; let n = 0;
          for (const f of send) {
            n++; const path = pre + f.path;
            if (have.has(path) && window.crypto && crypto.subtle && have.get(path) === await gitSha(f.data)) { say("Already up to date: " + f.path, 5 + 85 * n / send.length); continue; }
            const b = await gh(v, "POST", "/git/blobs", { content: await b64(new Blob([f.data])), encoding: "base64" });
            tree.push({ path, mode: "100644", type: "blob", sha: b.sha }); say("Sending " + f.path, 5 + 85 * n / send.length);
          }
          if (!tree.length) { say("Everything is already up to date. Nothing was changed.", 100); return; }
          const t = await gh(v, "POST", "/git/trees", { base_tree: commit.tree.sha, tree });
          const c = await gh(v, "POST", "/git/commits", { message: "Map editor: program update (" + tree.length + " file" + (tree.length === 1 ? "" : "s") + ")", tree: t.sha, parents: [head] });
          await gh(v, "PATCH", "/git/refs/heads/" + br, { sha: c.sha });
          say("Updated " + tree.length + " program file" + (tree.length === 1 ? "" : "s") + ". In about a minute, reload the editor with Ctrl+Shift+R (Cmd+Shift+R on a Mac). Your unpublished changes are kept.", 100);
          m.querySelector("[data-cancel]").textContent = "Close";
        } catch (e) { say("The update didn't finish: " + e.message + " Nothing was changed.", 0); go.disabled = false; }
      });
    }, { wide: true });
  }
  ED.readZip = readZip; ED.isProgram = isProgram;
  function openRestore(v) {
    ED.modal("<h2>Restore</h2><p class=\"ed-note\">Loading the recent publishes…</p>", async (m, close) => {
      try {
        const list = await gh(v, "GET", "/commits?sha=" + encodeURIComponent(v.branch || "main") + "&per_page=8");
        m.innerHTML = '<button type="button" class="ed-x" aria-label="Close">✕</button><h2>Restore</h2><p class="ed-note">Each publish is one step. Undoing a step puts every file back the way it was before it, as a new publish (so it can be undone too).</p><ul class="ed-changes">' +
          list.map((c, i) => "<li><b>" + esc(new Date(c.commit.author.date).toLocaleString()) + "</b> " + esc(c.commit.message.split("\n")[0]) + (i === 0 && c.parents.length && /^Map editor:/.test(c.commit.message) ? ' <button type="button" class="ed-btn ed-small" data-undo="1">Undo This Publish</button>' : i === 0 ? ' <small class="ed-help">This newest change wasn\'t made by the editor (an upload on GitHub, say), so it can\'t be undone from here.</small>' : "") + "</li>").join("") + "</ul>";
        m.querySelector(".ed-x").addEventListener("click", close);
        const u = m.querySelector("[data-undo]");
        if (u) u.addEventListener("click", async () => {
          u.disabled = true;
          try {
            const head = list[0], parent = await gh(v, "GET", "/git/commits/" + head.parents[0].sha);
            const c = await gh(v, "POST", "/git/commits", { message: "Map editor: restored the version from before \"" + head.commit.message.split("\n")[0].slice(0, 80) + "\"", tree: parent.tree.sha, parents: [head.sha] });
            await gh(v, "PATCH", "/git/refs/heads/" + encodeURIComponent(v.branch || "main"), { sha: c.sha });
            ED.toast("Restored. The website updates in about a minute; reload the editor then.", 6000);
            close();
          } catch (e) { ED.toast(e.message, 6000); u.disabled = false; }
        });
      } catch (e) { m.querySelector(".ed-note").textContent = e.message; }
    });
  }

  // ZIP: a plain (uncompressed) ZIP built right here, which any host's file manager can unpack
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  ED.makeZip = function (entries) {       // [{ path, data: Uint8Array }]
    const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
    const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)), dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate());
    entries.forEach(e => {
      const name = enc.encode(e.path), crc = crc32(e.data), size = e.data.length;
      const loc = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, dt, 2], [12, dd, 2], [14, crc, 4], [18, size, 4], [22, size, 4], [26, name.length, 2], [28, 0, 2]].forEach(([o, v, n]) => n === 4 ? loc.setUint32(o, v, true) : loc.setUint16(o, v, true));
      parts.push(new Uint8Array(loc.buffer), name, e.data);
      const cen = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, dt, 2], [14, dd, 2], [16, crc, 4], [20, size, 4], [24, size, 4], [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, offset, 4]].forEach(([o, v, n]) => n === 4 ? cen.setUint32(o, v, true) : cen.setUint16(o, v, true));
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + size;
    });
    const csize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, entries.length, 2], [10, entries.length, 2], [12, csize, 4], [16, offset, 4], [20, 0, 2]].forEach(([o, v, n]) => n === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true));
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: "application/zip" });
  };
  const APP_FILES = ["index.html", "map.html", "edit.html", "tools.html", "sw.js", "manifest.json", "icon-192.png", "icon-512.png",
    "app/core.js", "app/style.css", "app/happenings.js", "app/tours.js", "app/nearme.js", "app/oldmaps.js", "app/passport.js", "app/interiors.js", "app/welcome.js", "app/welcome-themes.js", "app/offline.js",
    "app/editor.css", "app/ed-core.js", "app/ed-items.js", "app/ed-tags.js", "app/ed-tours.js", "app/ed-haps.js", "app/ed-passport.js", "app/ed-look.js", "app/ed-website.js", "app/hours.js", "app/looks.js", "app/jsdata.js", "app/svgsafe.js", "app/ed-map.js", "app/ed-setup.js", "app/tools.js", "app/tools-import.js", "app/qrcode-lite.js", "app/icon-editor.html", "app/building.html", "GUIDE.md",
    "app/vendor/maplibre-gl.js", "app/vendor/maplibre-gl.css"];
  ED.APP_FILES = APP_FILES;
  ED.backupZip = say => publishZip(true, say || (() => {}));
  async function publishZip(whole, say) {
    const enc = new TextEncoder(), entries = [], have = new Set();
    const add = (path, data) => { if (have.has(path)) return; have.add(path); entries.push({ path: BASE && path.startsWith(BASE) ? path.slice(BASE.length) : path, data }); };
    changedFiles().forEach(f => add(f.path, enc.encode(f.text)));
    for (const [p, blob] of PENDING) add(p, new Uint8Array(await blob.arrayBuffer()));
    if (whole) {
      const want = APP_FILES.map(p => p).concat(FILES.map(n => BASE + "data/" + n));
      const D = ED.data;
      D.media.forEach(m => { if (!/video/i.test(m.KIND || "") && m.FILE && !/^https?:/i.test(m.FILE)) { want.push(ED.mediaDir() + m.FILE); if (m.THUMB) want.push(ED.mediaDir() + m.THUMB); if (m.ANIMATION) want.push(ED.mediaDir() + m.ANIMATION); } });
      ((D.map && D.map.overlays) || []).forEach(o => o.file && want.push(BASE + (o.file.includes("/") ? o.file : "overlays/" + o.file)));
      ["BADGE_LOGO", "WELCOME_GIF"].forEach(k => D.site[k] && want.push(BASE + "media/" + D.site[k]));
      let n = 0;
      for (const p of want) {
        n++; say("Gathering " + p, 5 + 85 * n / want.length);
        if (have.has(p)) continue;
        try { const r = await fetch(p, { cache: "no-cache" }); if (r.ok) add(p, new Uint8Array(await r.arrayBuffer())); } catch (e) { /* skipped */ }
      }
    }
    if (!entries.length) throw new Error("Nothing to put in the ZIP.");
    const blob = ED.makeZip(entries);
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = (slug(ED.site("PLACE")) || "map") + (whole ? "-site" : "-changes") + ".zip";
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    ED.lastZip = { names: entries.map(e => e.path), size: blob.size };
  }

  /* ---------- 8. Start-up ---------- */
  ED.preview = function () {
    try { localStorage.setItem(KEY("did_preview"), "1"); } catch (e) { /* fine */ }
    const site = current === "website";          // on the Website panel, Preview opens the website
    const u = new URL(site ? "index.html" : "map.html", location.href);
    u.searchParams.set("draft", "1"); if (!site) u.searchParams.set("intro", "0");
    if (SAMPLE) u.searchParams.set("sample", SAMPLE);
    if (EVENT) u.searchParams.set("event", EVENT);
    if (!site && ED.selected && ED.selected.ID) u.searchParams.set("place", ED.selected.ID);
    window.open(u.toString(), site ? "ets-preview-site" : "ets-preview");
  };
  function badge() {
    const s = ED.data.site, place = s.PLACE || "Your Map";
    $("edName").textContent = place + (EVENT ? " · " + (eventInfo.title || EVENT) : "");
    document.title = "Editor: " + place;
    const initials = (s.BADGE_TEXT || place.split(/[\s,]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("")).slice(0, 2).toUpperCase();
    $("edBadge").textContent = initials;
    document.documentElement.style.setProperty("--accent", /^#[0-9a-f]{6}$/i.test(s.BAR_COLOR || "") ? s.BAR_COLOR : "#0B7A75");
  }
  ED.onChange(n => { if (n === "site.csv") badge(); });
  ED.start = async function () {
    try { if (localStorage.getItem(KEY("ed_theme")) === "night") document.documentElement.dataset.theme = "night"; } catch (e) { /* fine */ }
    await loadAll();
    (await idb.all()).forEach(([p, b]) => { if (BASE ? p.startsWith(BASE) : !p.startsWith("samples/")) PENDING.set(p, b); });   // the sample's uploads stay in the sample
    ED.data = view();
    badge();
    if (EVENT) {
      const bar = $("edEvent"); bar.hidden = false; document.body.classList.add("ed-designing");
      const kind = eventInfo.kind === "interior" ? "an interior" : "an event";
      bar.innerHTML = "<b>Designing " + kind + ": " + esc(eventInfo.title || EVENT) + "</b><span>Changes go into its own folder, not the live map. Anything you don't change comes from the live map.</span>" +
        '<button type="button" class="ed-btn ed-small" data-link="1">Copy Its Link</button><button type="button" class="ed-btn ed-small" data-live="1">Use the Live Version…</button><button type="button" class="ed-btn ed-small" data-apply="1">Apply to Live Site…</button><a class="ed-btn ed-small" href="' + esc(setParam("event", null)) + '">Back to the Live Map</a>';
      bar.querySelector("[data-apply]").addEventListener("click", applyToLive);
      bar.querySelector("[data-live]").addEventListener("click", useLive);
      bar.querySelector("[data-link]").addEventListener("click", async () => { const u = new URL("map.html", location.href); u.searchParams.set("event", EVENT); if (SAMPLE) u.searchParams.set("sample", SAMPLE); try { await navigator.clipboard.writeText(u.toString()); ED.toast("Link copied: " + u.toString(), 4000); } catch (e) { prompt("The event's link", u.toString()); } });
    }
    const tabs = $("edTabs");
    ORDER.forEach(id => { const b = h("button"); b.type = "button"; b.dataset.p = id; b.textContent = PANELS[id].title; b.addEventListener("click", () => ED.show(id)); tabs.appendChild(b); });
    $("edUndo").addEventListener("click", ED.undo);
    $("edPreview").addEventListener("click", ED.preview);
    $("edPublish").addEventListener("click", ED.openPublish);
    $("edAerial").addEventListener("click", ED.toggleAerial);
    if (PANELS.look) $("edBrand").addEventListener("click", () => ED.show("look"));
    const keep = ["sample", "event"].filter(k => Q.get(k)).map(k => k + "=" + encodeURIComponent(Q.get(k))).join("&");     // links between the editor and Tools keep the sample or event
    document.querySelectorAll('a[href="edit.html"], a[href="tools.html"]').forEach(a => { if (keep) a.href += "?" + keep; });
    // Escape closes the details card (when no window is open) and puts the keyboard back on the list
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape" || !$("edModal").hidden || $("edInsp").hidden || !$("edInsp").contains(document.activeElement)) return;
      e.preventDefault(); const back = INSP_FROM; ED.closeInspector(); ED.rerender();
      requestAnimationFrame(() => { const row = back && $("edSide").querySelector('[data-id="' + CSS.escape(back) + '"]'); (row || $("edSide").querySelector("button, input")).focus(); });
    });
    document.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key === "z" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); ED.undo(); } });
    storageCheck();
    addEventListener("beforeunload", e => { if (changedFiles().length || PENDING.size) { e.preventDefault(); e.returnValue = ""; } });   // unpublished changes are kept here, but say so
    if (window.ETS_LIB) await window.ETS_LIB;
    if (!document.body.classList.contains("ed-tools")) makeMap();
    ED.show(PANELS[Q.get("panel")] ? Q.get("panel") : ORDER[0]);
    updateCount();
    if (ED.restoredDrafts) ED.toast("Your unpublished changes from before are still here. Publish when ready, or throw them away with Discard All Changes in the Publish window.", 6000);
    if (ED.catchingUp) ED.toast("GitHub is still updating the website with your last publish. You're seeing what you published.", 6000);
    if (ED.problems.length) ED.toast(ED.problems[0], 6000);
    applyMode();
    ED.ready = true;
  };
  // Copy an event's changed files over the live map's files (asks first)
  function applyToLive() {
    const files = (eventInfo.overrides || []).filter(n => FILES.includes(n));
    ED.confirm("Apply to Live Site?", "This copies " + (files.length ? files.join(", ") : "nothing") + " from this event's folder onto the live map, replacing what's there. Publish afterwards to make it real.", "Apply", () => {
      files.forEach(n => { const p = BASE + "data/" + n; const text = F[n].text; ED.addExtraFile(p, n === "site.csv" ? mergedSite() : text); });
      ED.toast("Ready. Press Publish to put it on the live site.");
    });
  }
  // Re-save from the live site: a file this event changed goes back to following the live map
  function useLive() {
    const files = (eventInfo.overrides || []).filter(n => FILES.includes(n));
    if (!files.length) { ED.toast("This event doesn't change any files yet, so it already follows the live map."); return; }
    ED.modal("<h2>Use the Live Version</h2><p>Pick a file this event changed. It goes back to following the live map, and this event's copy is dropped when you publish.</p>" + files.map(n => '<button type="button" class="ed-btn" data-f="' + esc(n) + '">' + esc(n) + "</button>").join(" "), (m, close) => {
      m.querySelectorAll("[data-f]").forEach(b => b.addEventListener("click", () => {
        const n = b.dataset.f; eventInfo.overrides = eventInfo.overrides.filter(x => x !== n); saveEventInfo();
        setDraft(F[n].path, null); close(); ED.toast(n + " now follows the live map. Reloading…"); setTimeout(() => location.reload(), 900);
      }));
    });
  }
  function mergedSite() { const f = F["site.csv"], base = Object.assign({}, f.base || {}); f.rows.forEach(r => { base[r.KEY] = r.VALUE; }); return toCSV(["KEY", "VALUE"], Object.keys(base).map(k => ({ KEY: k, VALUE: base[k] }))); }
  ED.discardAll = async function () {
    await snapshot("Before discarding all changes", true);
    FILES.forEach(n => { const f = F[n]; setDraft(f.path, null); const fresh = load1(n, f.orig); Object.assign(f, { cols: fresh.cols, rows: fresh.rows, data: fresh.data }); f.text = serialize(f); });
    PENDING.forEach((b, p) => idb.del(p)); PENDING.clear(); EXTRA_FILES.forEach((t, p) => setDraft(p, null)); EXTRA_FILES.clear(); UNDO.length = 0; setWipe(false);
    afterChange("all"); rerender(); ED.closeInspector(); ED.toast("Changes discarded. Back to the published map. (Help → Recover Earlier Work can bring them back.)", 6000);
  };
})();
