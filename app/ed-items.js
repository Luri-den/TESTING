/* ETS Community Map: ed-items.js. The Items panel: places, photo spots and stories, groups, their photos,
   audio and video, check-in, and the categories they belong to. */
(function () {
  "use strict";
  const ED = window.ETSEditor, { esc, ui, h } = ED;
  const KINDS = [["place", "Place"], ["photospot", "Photo Spot"], ["story", "Story"]];
  const kindName = k => (KINDS.find(x => x[0] === k) || KINDS[0])[1];
  const SHAPES = ["circle", "square", "diamond", "triangle", "shield", "flag1", "cross", "speechbubble", "starburst", "pentagon", "hexagon", "octagon", "star", "trapezoid"];
  const SHAPE_NAMES = { flag1: "Flag", speechbubble: "Speech Bubble" };
  const title = s => SHAPE_NAMES[s] || s.charAt(0).toUpperCase() + s.slice(1);
  const PATTERNS = ["solid", "stripes", "lines", "diagonal", "checks", "dots", "grid", "waves", "zigzag", "crosses"];
  let filter = "all", query = "";

  // who's in which group, worked out once per change instead of once per row (big sites stay quick)
  let memo = null, memoFor = null;
  const groupsMap = () => { if (memoFor !== ED.data.items || !memo || memo.size !== undefined && memo._n !== ED.data.items.length) { memo = new Map(); ED.data.items.forEach(x => { if (x.PART_OF) { if (!memo.has(x.PART_OF)) memo.set(x.PART_OF, []); memo.get(x.PART_OF).push(x); } }); memo._n = ED.data.items.length; memoFor = ED.data.items; } return memo; };
  ED.onChange(() => { memo = null; });
  const isGroup = it => groupsMap().has(it.ID);
  const members = it => groupsMap().get(it.ID) || [];
  const hasPos = it => isFinite(parseFloat(it.LAT)) && isFinite(parseFloat(it.LONG));
  const shapeOptions = (blankText) => [["", blankText]].concat(SHAPES.map(s => [s, title(s)]), Object.keys((ED.data.icons && ED.data.icons.shapes) || {}).map(k => [k, (ED.data.icons.shapes[k].label || k) + " (drawn)"]));
  ED.shapeOptions = shapeOptions;

  /* ---------- the list ---------- */
  function render(side) {
    const D = ED.data;
    ui.head(side, "Items", "Places, Photo Spots and Stories. Tap one to edit it, or drag its marker to move it.");
    ui.buttons(side, [{ text: "+ Add a Place", primary: true, onClick: () => startAdd("place") }, { text: "+ Photo Spot", onClick: () => startAdd("photospot") }, { text: "+ Story", onClick: () => startAdd("story") }, { text: "Place a Row…", onClick: () => placeRow(), title: "Tap the first and last of a row; the places go in evenly spaced" }, { text: "Add Many Photos at Once", onClick: () => addManyPhotos(), title: "Each photo goes to the place its file name matches" }, { text: "Bring In From a Spreadsheet", onClick: importSheet, title: "Paste rows from Excel or Google Sheets, or pick a CSV file" }]);
    const s = h("div", "ed-search"); s.innerHTML = '<input class="ed-input" type="search" placeholder="Find an item" aria-label="Find an item" value="' + esc(query) + '">';
    side.appendChild(s);
    const inp = s.querySelector("input");
    inp.addEventListener("input", () => { query = inp.value; drawList(); });
    const counts = { all: D.items.length, place: D.items.filter(i => (i.KIND || "place") === "place").length, photospot: D.items.filter(i => i.KIND === "photospot").length, story: D.items.filter(i => i.KIND === "story").length, group: D.items.filter(isGroup).length };
    const f = h("div", "ed-filters");
    f.innerHTML = [["all", "All"], ["place", "Places"], ["photospot", "Photo Spots"], ["story", "Stories"], ["group", "Groups"]].map(([k, t]) => '<button type="button" data-f="' + k + '" aria-pressed="' + (filter === k) + '">' + t + " " + counts[k] + "</button>").join("");
    f.querySelectorAll("button").forEach(b => b.addEventListener("click", () => { filter = b.dataset.f; ED.rerender(); }));
    side.appendChild(f);
    const listBox = h("div"); side.appendChild(listBox);
    function drawList() {
      listBox.innerHTML = "";
      const q = query.trim().toLowerCase();
      const match = it => (!q || [it.NAME, it.OTHER_NAMES, it.ID, it.ADDRESS, ED.tags ? ED.tags.searchText(it) : ""].join(" ").toLowerCase().includes(q)) &&
        (filter === "all" || (filter === "group" ? isGroup(it) : (it.KIND || "place") === filter));
      // groups first with their members under them, then everything else
      const rows = [];
      const row = (it, member) => {
        const cat = D.cats.get(it.CATEGORY), key = it.ICON || (cat && cat.ICON);
        const sub = [isGroup(it) ? "Group · " + members(it).length + " places" : kindName(it.KIND), cat ? cat.LABEL || cat.CODE : "", hasPos(it) ? "" : (it.KIND === "story" ? "Tour only" : "No location")].filter(Boolean).join(" · ");
        rows.push({ id: it.ID, title: (member ? "↳ " : "") + (it.NAME || it.ID), sub, color: ED.colorFor(it), icon: key ? ED.iconUrl(key, 40) : "", on: ED.selected === it, bad: !hasPos(it) && it.KIND !== "story" });
      };
      D.items.filter(i => !i.PART_OF).forEach(it => {
        const ms = members(it).filter(match);
        if (match(it) || ms.length) row(it, false);
        if (!q && filter === "all" || ms.length) ms.forEach(m => row(m, true));
      });
      if (filter !== "all" || q) D.items.filter(i => i.PART_OF && match(i) && !rows.some(r => r.id === i.ID)).forEach(i => row(i, true));
      ui.list(listBox, rows, { empty: D.items.length ? "Nothing matches." : "No items yet. Press Add a Place, then tap the map where it goes.", teach: D.items.length ? "" : "items", onPick: id => selectItem(D.byId.get(id), true) });
    }
    drawList();
    if (!D.items.length && !ED.SAMPLE) { ui.note(side, "New to this? Look around a made-up sample town first. Nothing you do there touches your map."); ui.buttons(side, [{ text: "Look at the Sample", onClick: () => { location.href = "edit.html?sample=demo"; } }]); }
    if (ED.SAMPLE) ui.note(side, "This is the sample town. Changes here never touch your own map.", "warn");

    const cs = ui.section(side, "Categories", { open: false, badge: String(D.cats.size) });
    ui.note(cs, "Each place can belong to one category. A category sets the marker's color, icon and shape, and gets its own chip on the map.");
    ui.list(cs, [...D.cats.values()].map(c => ({ id: c.CODE, title: c.LABEL || c.CODE, sub: D.items.filter(i => i.CATEGORY === c.CODE).length + " items" + (ED.yes(c.START_OFF) ? " · Starts off" : "") + (ED.yes(c.RANKED) ? " · Ranked" : ""), color: c.COLOR, icon: c.ICON ? ED.iconUrl(c.ICON, 40) : "" })), { empty: "No categories yet.", teach: "categories", onPick: code => editCategory(code) });
    ui.buttons(cs, [{ text: "+ New Category", onClick: () => newCategory() }]);
    if (ED.tags) ED.tags.listSection(side);
  }

  /* ---------- bringing in places from a spreadsheet ---------- */
  const FIELDS = [["NAME", "Name", /^(name|title|place|site)$/i], ["LAT", "Latitude", /^(lat|latitude|y)$/i], ["LONG", "Longitude", /^(lon|long|lng|longitude|x)$/i], ["ADDRESS", "Address", /address|street|location/i],
    ["CATEGORY", "Category", /categ|type|kind of/i], ["TEXT", "Description", /desc|details|text|about|notes?$/i], ["WEBSITE", "Website", /web|url|link/i], ["PHONE", "Phone", /phone|tel/i], ["HOURS", "Hours", /hours|open/i],
    ["YEAR_START", "Year Opened", /year|built|est/i], ["OTHER_NAMES", "Other Names", /other|aka|also/i], ["ORG", "Organization", /org|owner|run by/i],
    ["TAGS", "Tags", /tag|keyword|selling|for sale/i],
    // indoors: the row, booth, stall, shelf or room it's in (a group, matched by name or made new), its floor, and its photo's file name
    ["PART_OF", "Inside (Group, Booth, Row…)", /^(group|booth|stall|row|aisle|shelf|section|zone|room|vendor|dealer|inside|part of|in)$/i], ["FLOOR", "Floor", /^(floor|level|storey|story)$/i],
    ["BLURB", "Short Preview", /preview|short|summary|blurb|tagline|price/i], ["PHOTO", "Photo File Name", /^(photo|image|picture|pic|file|marquee)( ?(file|name|file ?name))?$/i]];
  // photo file names from the last spreadsheet, so Add Many Photos can match "turbo-lane.jpg" to the right row
  const PHOTO_HINTS = new Map();
  function readRows(text) {
    text = String(text || "").replace(/^\uFEFF/, "").trim();
    if (!text) return [];
    const first = text.split(/\r?\n/)[0];
    if (first.includes("\t")) return text.split(/\r?\n/).map(l => l.split("\t").map(c => c.replace(/^"(.*)"$/, "$1").replace(/""/g, '"').trim()));      // pasted from a spreadsheet
    const p = ED.parseCSV(text);                     // a CSV file (quotes and commas inside cells are fine)
    return [p.cols].concat(p.rows.map(r => p.cols.map(c => r[c])));
  }
  function importSheet() {
    let rows = [], head = [], map = {}, catAll = "", geocode = true;
    const guess = () => { map = {}; FIELDS.forEach(([k, , re]) => { const i = head.findIndex(h => re.test(String(h).trim())); if (i >= 0 && !Object.values(map).includes(i)) map[k] = i; }); };
    const body = () => {
      const data = rows.slice(1).filter(r => r.some(c => String(c || "").trim()));
      return "<h2>Bring In From a Spreadsheet</h2><p>Copy the rows in Excel or Google Sheets (with the heading row) and paste them here, or pick a CSV file.</p>" +
        '<textarea class="ed-input" rows="5" data-paste placeholder="Name&#9;Address&#9;Category&#10;Main Street Market&#9;100 Main St&#9;Food"></textarea><div class="ed-btnrow"><label class="ed-btn">Pick a CSV File<input type="file" accept=".csv,.tsv,.txt,text/csv" data-file hidden></label><button type="button" class="ed-btn" data-read="1">Read It</button></div>' +
        (head.length ? "<h3>Which Column Is Which</h3><div class=\"ed-grid2\">" + FIELDS.map(([k, label]) => '<label class="ed-field"><span class="ed-label">' + label + (k === "NAME" ? " (Needed)" : "") + '</span><select class="ed-input" data-map="' + k + '"><option value="">Not in the Sheet</option>' + head.map((h, i) => '<option value="' + i + '"' + (map[k] === i ? " selected" : "") + ">" + esc(h || "Column " + (i + 1)) + "</option>").join("") + "</select></label>").join("") + "</div>" +
          (map.CATEGORY == null ? '<label class="ed-field"><span class="ed-label">Category for Every Row</span><select class="ed-input" data-catall><option value="">None</option>' + [...ED.data.cats.values()].map(c => '<option value="' + esc(c.CODE) + '"' + (catAll === c.CODE ? " selected" : "") + ">" + esc(c.LABEL || c.CODE) + "</option>").join("") + "</select></label>" : '<p class="ed-note">Category names that don\'t exist yet become new categories.</p>') +
          (map.ADDRESS != null ? '<label class="ed-toggle"><input type="checkbox" data-geo' + (geocode ? " checked" : "") + '><span class="ed-switch"></span><span class="ed-tl"><b>Find Locations From the Addresses</b><small>For rows without a latitude and longitude. About one per second, using OpenStreetMap.</small></span></label>' : "") +
          "<h3>First Rows</h3><table class=\"ed-table\"><tr>" + FIELDS.filter(([k]) => map[k] != null).map(([, l]) => "<th>" + l + "</th>").join("") + "</tr>" + data.slice(0, 5).map(r => "<tr>" + FIELDS.filter(([k]) => map[k] != null).map(([k]) => "<td>" + esc(r[map[k]] || "") + "</td>").join("") + "</tr>").join("") + "</table>" +
          '<p class="ed-note">' + data.length + " rows.</p>" : "") +
        '<div class="ed-prog" hidden><div class="pp-bar"><span></span></div><small></small></div><div class="ed-btnrow end"><button type="button" class="ed-btn ed-primary" data-go="1"' + (head.length && map.NAME != null ? "" : " disabled") + ">Add These Places</button></div>";
    };
    const show = () => ED.modal(body(), (m, close) => {
      const q = sel => m.querySelector(sel);
      const take = text => { rows = readRows(text); head = rows[0] || []; guess(); close(); show(); };
      q("[data-read]").addEventListener("click", () => take(q("[data-paste]").value));
      q("[data-file]").addEventListener("change", e => { const f = e.target.files[0]; if (f) f.text().then(take); });
      m.querySelectorAll("[data-map]").forEach(s => s.addEventListener("change", () => { if (s.value === "") delete map[s.dataset.map]; else map[s.dataset.map] = +s.value; close(); show(); }));
      const ca = q("[data-catall]"); if (ca) ca.addEventListener("change", () => { catAll = ca.value; });
      const geo = q("[data-geo]"); if (geo) geo.addEventListener("change", () => { geocode = geo.checked; });
      q("[data-go]").addEventListener("click", async e => {
        e.target.disabled = true;
        const prog = q(".ed-prog"), bar = prog.querySelector("span"), msg = prog.querySelector("small"); prog.hidden = false;
        const data = rows.slice(1).filter(r => String(r[map.NAME] || "").trim());
        const cell = (r, k) => map[k] == null ? "" : String(r[map[k]] == null ? "" : r[map[k]]).trim();
        // categories by name: an existing one, or a new one
        const catFor = new Map(); const newCats = [];
        if (map.CATEGORY != null) data.forEach(r => {
          const v = cell(r, "CATEGORY"); if (!v || catFor.has(v.toLowerCase())) return;
          const hit = [...ED.data.cats.values()].find(c => c.CODE.toLowerCase() === v.toLowerCase() || String(c.LABEL || "").toLowerCase() === v.toLowerCase());
          if (hit) catFor.set(v.toLowerCase(), hit.CODE);
          else { let code = v.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6) || "CAT"; while (ED.data.cats.has(code) || newCats.some(c => c.CODE === code)) code = code.slice(0, 5) + Math.floor(Math.random() * 9); newCats.push({ CODE: code, LABEL: v }); catFor.set(v.toLowerCase(), code); }
        });
        const out = [];
        for (let i = 0; i < data.length; i++) {
          const r = data[i], row = { KIND: "place", NAME: cell(r, "NAME") };
          FIELDS.forEach(([k]) => { if (!["NAME", "CATEGORY", "LAT", "LONG", "PART_OF", "FLOOR", "PHOTO"].includes(k)) row[k] = cell(r, k); });
          row._in = cell(r, "PART_OF"); row._photo = cell(r, "PHOTO"); row.FLOOR = floorFor(cell(r, "FLOOR"));
          row.CATEGORY = map.CATEGORY != null ? (catFor.get(cell(r, "CATEGORY").toLowerCase()) || "") : catAll;
          let lat = parseFloat(cell(r, "LAT")), lng = parseFloat(cell(r, "LONG"));
          if ((!isFinite(lat) || !isFinite(lng)) && geocode && row.ADDRESS) {
            msg.textContent = "Finding " + row.NAME + " (" + (i + 1) + " of " + data.length + ")…"; bar.style.width = Math.round(100 * i / data.length) + "%";
            try { const res = await (await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(row.ADDRESS))).json(); if (res[0]) { lat = +res[0].lat; lng = +res[0].lon; } } catch (err) { /* left without a location */ }
            await new Promise(res => setTimeout(res, 1100));        // OpenStreetMap asks for no more than one search a second
          }
          if (isFinite(lat) && isFinite(lng)) { row.LAT = lat.toFixed(6); row.LONG = lng.toFixed(6); }
          out.push(row);
        }
        // tags: "Furniture, Tools; Antiques" become tag codes, and any new ones join the tag list
        if (map.TAGS != null && ED.tags) {
          const newTags = [];
          out.forEach(row => { const t = ED.tags.fromText(row.TAGS); row.TAGS = t.codes.join("|"); newTags.push(...t.rows); });
          ED.tags.ensure(newTags);
        }
        // groups by name: an existing one, or a new group with no spot yet (one marker for the booth, row or shelf; place it later)
        const groupFor = new Map(), newGroups = [];
        out.forEach(row => {
          const v = row._in; delete row._in; if (!v) return;
          const key = v.toLowerCase();
          if (!groupFor.has(key)) {
            const hit = ED.data.items.find(x => !x.PART_OF && (String(x.NAME || "").toLowerCase() === key || String(x.ID).toLowerCase() === key));
            if (hit) groupFor.set(key, hit.ID);
            else { const g = { ID: "", KIND: "place", NAME: v, FLOOR: row.FLOOR || "" }; newGroups.push(g); groupFor.set(key, g); }
          }
          row._group = groupFor.get(key);
        });
        const palette = ["#1D4ED8", "#C2410C", "#7C3AED", "#15803D", "#B45309", "#BE185D", "#0E7490", "#4D7C0F"];
        if (newCats.length) ED.change("categories.csv", f => newCats.forEach((c, k) => f.rows.push(Object.assign(Object.fromEntries(f.cols.map(x => [x, ""])), c, { COLOR: palette[(f.rows.length + k) % palette.length], SHAPE: "circle" }))), "new categories");
        const blankRow = f => Object.fromEntries(f.cols.map(c => [c, ""]));
        ED.change("items.csv", f => {
          newGroups.forEach(g => { g.ID = ED.newId("GR"); f.rows.push(Object.assign(blankRow(f), g)); });      // an ID each, once the one before is in the list
          out.forEach(row => { const g = row._group; delete row._group; if (g) row.PART_OF = typeof g === "string" ? g : g.ID; row.ID = ED.newId("PL"); const ph = row._photo; delete row._photo; if (ph) PHOTO_HINTS.set(norm(ph.replace(/\.[a-z0-9]+$/i, "")), row.ID); f.rows.push(Object.assign(blankRow(f), row)); });
        }, "brought in " + out.length + " places");
        const noLoc = out.filter(r => !r.LAT && !r.PART_OF).length, hints = out.length && PHOTO_HINTS.size;
        close(); ED.rerender(); ED.fitAll(true);
        ED.toast("Added " + out.length + " places" + (newCats.length ? ", " + newCats.length + " categories" : "") + (newGroups.length ? " and " + newGroups.length + " groups (" + newGroups.slice(0, 3).map(g => g.NAME).join(", ") + (newGroups.length > 3 ? "…" : "") + ")" : "") + "." +
          (newGroups.length ? " Place each group on the map; what's inside is found through it." : "") + (noLoc ? " " + noLoc + " have no location yet: open each and use Place It on the Map." : ""), 9000);
        if (hints) setTimeout(() => ED.confirm("Add their photos now?", PHOTO_HINTS.size + " rows named a photo file. Pick those files (all at once is fine) and each goes to its row.", "Add the Photos", () => addManyPhotos()), 600);
      });
    }, { wide: true });
    show();
  }

  // a floor typed in a spreadsheet ("Upstairs", "2", "floor2") matched to the plan's floors; otherwise kept as typed
  function floorFor(v) {
    v = String(v || "").trim(); if (!v) return "";
    const fl = ((ED.data.map || {}).backdrop || {}).floors || [], k = v.toLowerCase();
    const hit = fl.find(f => String(f.id).toLowerCase() === k || String(f.name).toLowerCase() === k) || (/^\d+$/.test(k) ? fl[+k - 1] : null);
    return hit ? hit.id : v;
  }
  const norm = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");

  /* ---------- many photos at once: each file goes to the place its name matches ---------- */
  // "turbo-lane.jpg", "Turbo Lane 2.png" and "TURBO_LANE.webp" all match Turbo Lane; a number at the end is a second photo
  function matchFile(file, items) {
    const base = file.name.replace(/\.[a-z0-9]+$/i, ""), n = norm(base), bare = norm(base.replace(/[\s_-]*\(?\d{1,2}\)?$/, ""));
    for (const key of [n, bare]) {
      if (PHOTO_HINTS.has(key) && ED.data.byId.get(PHOTO_HINTS.get(key))) return PHOTO_HINTS.get(key);
      const hit = items.find(i => norm(i.ID) === key || norm(i.NAME) === key || String(i.OTHER_NAMES || "").split(/[,;|]/).some(o => norm(o) === key));
      if (hit) return hit.ID;
    }
    return "";
  }
  function addManyPhotos(preset) {
    let files = preset || [];
    const items = () => ED.data.items.filter(i => i.NAME).slice().sort((a, b) => a.NAME.localeCompare(b.NAME));
    let pick = new Map();
    const body = () => {
      const l = items(), matched = files.filter(f => pick.get(f)).length;
      return "<h2>Add Many Photos at Once</h2><p>Pick or drop a batch of photos. Each one goes to the place whose name matches its file name: <b>turbo-lane.jpg</b> goes to Turbo Lane, and <b>turbo-lane-2.jpg</b> becomes its second photo. Check the matches, fix any by hand, then add them.</p>" +
        '<label class="ed-manydrop"><input type="file" accept="image/*" multiple data-files><b>Choose Photos</b><small>or drop them here</small></label>' +
        (files.length ? '<p class="ed-note">' + matched + " of " + files.length + " matched." + (files.length - matched ? " The rest are skipped unless you pick a place for them." : "") + '</p><div class="ed-manylist">' + files.map((f, i) => {
          const id = pick.get(f) || "";
          return '<div class="ed-manyrow' + (id ? "" : " none") + '"><span class="nm">' + esc(f.name) + '</span><select class="ed-input" data-i="' + i + '" aria-label="Place for ' + esc(f.name) + '"><option value="">Skip this photo</option>' +
            l.map(it => '<option value="' + esc(it.ID) + '"' + (it.ID === id ? " selected" : "") + ">" + esc(it.NAME) + (it.PART_OF && ED.data.byId.get(it.PART_OF) ? " (" + esc(ED.data.byId.get(it.PART_OF).NAME) + ")" : "") + "</option>").join("") + "</select></div>";
        }).join("") + "</div>" : "") +
        '<div class="ed-prog" hidden><div class="pp-bar"><span></span></div><small></small></div>' +
        '<div class="ed-btnrow end"><button type="button" class="ed-btn ed-primary" data-go' + (matched ? "" : " disabled") + ">Add " + matched + " Photo" + (matched === 1 ? "" : "s") + "</button></div>";
    };
    const show = () => ED.modal(body(), (m, close) => {
      const take = list => { files = files.concat([...list].filter(f => /^image\//.test(f.type))); files.forEach(f => { if (!pick.has(f)) pick.set(f, matchFile(f, ED.data.items)); }); close(); show(); };
      m.querySelector("[data-files]").addEventListener("change", e => take(e.target.files));
      const dz = m.querySelector(".ed-manydrop");
      dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("over"); });
      dz.addEventListener("dragleave", () => dz.classList.remove("over"));
      dz.addEventListener("drop", e => { e.preventDefault(); take(e.dataTransfer.files); });
      m.querySelectorAll("[data-i]").forEach(sel => sel.addEventListener("change", () => { pick.set(files[+sel.dataset.i], sel.value); const go = m.querySelector("[data-go]"), n = files.filter(f => pick.get(f)).length; go.disabled = !n; go.textContent = "Add " + n + " Photo" + (n === 1 ? "" : "s"); sel.closest(".ed-manyrow").classList.toggle("none", !sel.value); }));
      m.querySelector("[data-go]").addEventListener("click", async e => {
        e.target.disabled = true;
        const todo = files.filter(f => pick.get(f)), prog = m.querySelector(".ed-prog"), bar = prog.querySelector("span"), msg = prog.querySelector("small"); prog.hidden = false;
        let done = 0; const rows = [];
        for (const f of todo) {
          const it = ED.data.byId.get(pick.get(f)); if (!it) continue;
          msg.textContent = "Shrinking " + f.name + " (" + (done + 1) + " of " + todo.length + ")…"; bar.style.width = Math.round(100 * done / todo.length) + "%";
          try {
            const r = await ED.shrinkPhoto(f, 1600, 400), name = ED.fileName((it.NAME || it.ID) + "", r.ext);
            ED.addPending(ED.mediaDir() + name, r.main); ED.addPending(ED.mediaDir() + "thumbs/" + name, r.thumb);
            rows.push([it, { KIND: "photo", FILE: name, THUMB: "thumbs/" + name, CAPTION: "" }]); done++;
          } catch (err) { ED.toast(f.name + ": " + err.message); }
        }
        // one change for the whole batch, so a single Undo takes it all back
        if (rows.length) ED.change("media.csv", f => rows.forEach(([it, row]) => { const n = f.rows.filter(x => x.ITEM_ID === it.ID).length; f.rows.push(Object.assign(Object.fromEntries(f.cols.map(c => [c, ""])), { ITEM_ID: it.ID, ORDER: String(n + 1) }, row)); }), "added " + rows.length + " photos");
        close(); ED.rerender(); ED.rerenderInspector();
        ED.toast("Added " + done + " photo" + (done === 1 ? "" : "s") + ". Each still needs a caption: open a place to add one.", 7000);
      });
    }, { wide: true });
    show();
  }
  ED.addManyPhotos = addManyPhotos;

  /* ---------- Place a Row ---------- */
  // For rows of machines, booths, stalls or shelves: tap the first and the last (where people stand), say how many, and the
  // places without a spot (a group's, in their list order) or new places go in, evenly spaced. One Undo takes it all back.
  const hasSpot = it => isFinite(parseFloat(it.LAT)) && isFinite(parseFloat(it.LONG));
  function placeRow(groupId) {
    ED.closeInspector();
    const D = ED.data, SRC = "ed-rowprev";
    let a = null, b = null, n = 0, fill = "", name = "Machine", stepping = false;
    const counts = new Map(); D.items.forEach(x => { if (x.PART_OF) counts.set(x.PART_OF, (counts.get(x.PART_OF) || 0) + 1); });
    const isGroup = it => counts.has(it.ID);
    const waiting = g => D.items.filter(i => !hasSpot(i) && i.KIND !== "story" && !isGroup(i) && (g === "any" || i.PART_OF === g));
    const groups = D.items.filter(i => isGroup(i) && waiting(i.ID).length);
    fill = groupId && waiting(groupId).length ? groupId : groups.length ? groups[0].ID : waiting("any").length ? "any" : "new";
    const source = () => fill === "new" ? [] : waiting(fill);
    n = fill === "new" ? 10 : source().length;
    const spots = () => !a || !b ? (a ? [a] : []) : n === 1 ? [a] : Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * i / (n - 1), a[1] + (b[1] - a[1]) * i / (n - 1)]);
    const clear = () => { const m = ED.map; if (!m || !m.getLayer) return; if (m.getLayer(SRC)) m.removeLayer(SRC); if (m.getSource(SRC)) m.removeSource(SRC); };
    const draw = () => {
      const m = ED.map; if (!m || !ED.styleReady()) return;
      const data = { type: "FeatureCollection", features: spots().map((p, i) => ({ type: "Feature", properties: { n: i + 1 }, geometry: { type: "Point", coordinates: p } })) };
      const src = m.getSource(SRC); if (src && src.setData) { src.setData(data); return; }
      m.addSource(SRC, { type: "geojson", data }); m.addLayer({ id: SRC, type: "circle", source: SRC, paint: { "circle-radius": 6, "circle-color": "#0B7A75", "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 2 } });
    };
    const go = mode => { stepping = true; ED.setMode(Object.assign(mode, { onEnd: () => { if (!stepping) clear(); } })); stepping = false; };
    const tapped = f => ({ onMapClick: ll => f(ll), onMarkerClick: it => f([parseFloat(it.LONG), parseFloat(it.LAT)]) });
    const note = () => {
      if (fill === "new") return n + " new places, named " + name + " 1 to " + name + " " + n + ". Drag any one afterwards to fine-tune.";
      const have = source().length, who = fill === "any" ? "places without a spot" : "places in " + (D.byId.get(fill).NAME || fill) + " without a spot";
      return Math.min(have, n) + " " + who + " go in, in list order" + (have > n ? " (" + (have - n) + " more wait for the next row)" : n > have ? " (" + (n - have) + " spots stay empty)" : "") + ". The first one goes where you tapped first.";
    };
    const options = () => groups.map(g => [g.ID, (g.NAME || g.ID) + " (" + waiting(g.ID).length + " without a spot)"]).concat(waiting("any").length ? [["any", "Any Place Without a Spot (" + waiting("any").length + ")"]] : [], [["new", "New Places"]]);
    const setup = () => go({
      title: "Place a Row", text: note(), doneText: "Place Them",
      extra: '<label class="em-ctl">How Many <input type="number" min="1" max="300" value="' + n + '" data-rn></label>' +
        '<label class="em-ctl">Fill With <select data-rf>' + options().map(([v, t]) => '<option value="' + esc(v) + '"' + (v === fill ? " selected" : "") + ">" + esc(t) + "</option>").join("") + "</select></label>" +
        (fill === "new" ? '<label class="em-ctl">Name Them <input type="text" value="' + esc(name) + '" data-rname></label>' : "") +
        '<button type="button" class="ed-btn" data-rflip>Flip the Order</button><button type="button" class="ed-btn" data-rcancel>Cancel</button>',
      wire: box => {
        const txt = () => { const sm = box.querySelector(".em-text small"); if (sm) sm.textContent = note(); };
        box.querySelector("[data-rn]").addEventListener("input", e => { const v = Math.round(+e.target.value); if (v >= 1 && v <= 300) { n = v; draw(); txt(); } });
        box.querySelector("[data-rf]").addEventListener("change", e => { fill = e.target.value; n = fill === "new" ? n || 10 : source().length || n; setup(); draw(); });
        const nm = box.querySelector("[data-rname]"); if (nm) nm.addEventListener("input", e => { name = e.target.value.trim() || "Machine"; txt(); });
        box.querySelector("[data-rflip]").addEventListener("click", () => { [a, b] = [b, a]; draw(); ED.toast("Flipped: the first one now goes at the other end."); });
        box.querySelector("[data-rcancel]").addEventListener("click", () => ED.setMode(null));
      },
      onDone: () => commit()
    });
    function commit() {
      const pts = spots(), list = source().slice(0, pts.length); let made = 0;
      if (!pts.length) return;
      ED.change("items.csv", f => {
        const blank = () => Object.fromEntries(f.cols.map(c => [c, ""]));
        if (fill === "new") pts.forEach((p, i) => { f.rows.push(Object.assign(blank(), { ID: ED.newId("PL"), KIND: "place", NAME: name + " " + (i + 1), CATEGORY: D.cats.size === 1 ? [...D.cats.keys()][0] : "", LAT: p[1].toFixed(7), LONG: p[0].toFixed(7) })); made++; });
        else {
          list.forEach((it, i) => { const r = f.rows.find(x => x.ID === it.ID); if (r) { r.LAT = pts[i][1].toFixed(7); r.LONG = pts[i][0].toFixed(7); made++; } });
          const g = fill !== "any" && f.rows.find(x => x.ID === fill);       // a group with no spot of its own goes in the middle of its row
          if (g && !hasSpot(g)) { const mid = [(pts[0][0] + pts[pts.length - 1][0]) / 2, (pts[0][1] + pts[pts.length - 1][1]) / 2]; g.LAT = mid[1].toFixed(7); g.LONG = mid[0].toFixed(7); }
        }
      }, "placed a row");
      ED.rerender(); ED.refreshMarkers();
      ED.toast(made + (fill === "new" ? " new places" : " places") + " placed in a row. Drag any one to fine-tune; Undo takes the whole row back.");
    }
    go(Object.assign({ title: "Place a Row: tap the first one", text: "Tap where people stand in front of the first machine, booth or shelf in the row.", doneText: "Cancel" }, tapped(ll => {
      a = ll; draw();
      go(Object.assign({ title: "Now tap the last one in the row", text: "The rest go evenly in between.", doneText: "Cancel" }, tapped(ll2 => { b = ll2; draw(); setup(); })));
    })));
  }
  ED.placeRow = placeRow;

  /* ---------- adding ---------- */
  function startAdd(kind, partOf) {
    ED.closeInspector();
    const t = kind === "story" ? "Story" : kind === "photospot" ? "Photo Spot" : "Place";
    ED.setMode({
      title: "Tap the map where the new " + t + " goes.", text: partOf ? "It will be part of " + (ED.data.byId.get(partOf).NAME || partOf) + "." : "You can drag it later to fine-tune.",
      doneText: "Cancel",
      extra: kind === "story" ? '<button type="button" class="ed-btn" data-noloc="1">No Location (Tour Only)</button>' : "",
      wire: box => { const b = box.querySelector("[data-noloc]"); if (b) b.addEventListener("click", () => { ED.setMode(null); create(kind, null, partOf); }); },
      onMapClick: ll => { ED.setMode(null); create(kind, ll, partOf); }
    });
  }
  function create(kind, ll, partOf) {
    const id = ED.newId(kind === "story" ? "ST" : kind === "photospot" ? "SPOT" : "PL");
    const g = partOf && ED.data.byId.get(partOf);
    const row = { ID: id, KIND: kind, NAME: kind === "story" ? "New Story" : kind === "photospot" ? "New Photo Spot" : "New Place", PART_OF: partOf || "", CATEGORY: g ? g.CATEGORY : (kind === "place" && ED.data.cats.size === 1 ? [...ED.data.cats.keys()][0] : "") };
    if (ll) { row.LAT = ll[1].toFixed(6); row.LONG = ll[0].toFixed(6); }
    ED.change("items.csv", f => f.rows.push(Object.assign(Object.fromEntries(f.cols.map(c => [c, ""])), row)), "added " + row.NAME);
    ED.rerender();
    selectItem(ED.data.byId.get(id));
    setTimeout(() => { const n = document.querySelector('#edInsp input[data-k="NAME"]'); if (n) { n.focus(); n.select(); } }, 50);
  }

  /* ---------- the inspector for one item ---------- */
  function selectItem(it, fly) {
    if (!it) return;
    ED.selected = it;
    if (fly) ED.flyTo(it);
    const id = it.ID;
    ED.inspect(box => { const cur = ED.data.byId.get(id); if (cur) ED.selected = cur; inspector(box, cur || it); });      // looked up again each time, so Undo can't leave it stale
    ED.refreshMarkers();
    ED.rerender();
  }
  const set = (it, k, v, label) => { ED.change("items.csv", () => { it[k] = v; }, label || (it.NAME || it.ID)); };
  function inspector(box, it) {
    const D = ED.data;
    if (!D.items.includes(it)) { ED.closeInspector(); return; }
    const grp = isGroup(it);
    const top = h("div", "ed-insp-top", '<span class="ed-kind">' + esc(grp ? "Group" : kindName(it.KIND)) + '</span><button type="button" class="ed-x" aria-label="Close">✕</button>');
    top.querySelector(".ed-x").addEventListener("click", () => { ED.closeInspector(); ED.rerender(); });
    box.appendChild(top);
    const name = ui.text(box, "Name", it.NAME, v => { set(it, "NAME", v); ED.rerender(); });
    name.dataset.k = "NAME";
    ui.select(box, "Kind", it.KIND || "place", KINDS, v => { set(it, "KIND", v); ED.rerenderInspector(); ED.rerender(); }, "Places are the main markers. Photo Spots show a camera; Stories show a sparkle.");
    const catOpts = [["", "None"]].concat([...D.cats.values()].map(c => [c.CODE, c.LABEL || c.CODE]), [["__new", "+ New Category…"]]);
    ui.select(box, "Category", it.CATEGORY, catOpts, v => { if (v === "__new") { newCategory(it); return; } set(it, "CATEGORY", v); ED.rerender(); });
    if (!grp) {
      const groups = D.items.filter(x => x !== it && !x.PART_OF && (x.KIND || "place") === "place").map(x => [x.ID, x.NAME || x.ID, isGroup(x) ? "Group" : "Place"]);
      ui.picker(box, "Inside a Group (Hidden Until Opened)", it.PART_OF, groups, v => { set(it, "PART_OF", v, (it.NAME || it.ID) + " group"); ED.rerender(); ED.rerenderInspector(); }, "For things that crowd one spot, like the buildings of a fairground: they fold into the group's marker and show when it's opened. Pick a group, or any place to make it one. To just say which town something is in, use In Community instead: that hides nothing.", { none: "None (stands alone)" });
    }
    // which community (town) it's in: shown on its card, and on the community's page on the website. Unlike Part Of, it doesn't hide anything.
    const commCats = new Set([...D.cats.values()].filter(c => ED.yes(c.COMMUNITIES)).map(c => c.CODE));
    if (commCats.size && !commCats.has(it.CATEGORY)) {
      const comms = D.items.filter(x => x !== it && commCats.has(x.CATEGORY)).map(x => [x.ID, x.NAME || x.ID, "Community"]);
      if (comms.length) ui.picker(box, "In Community", it.COMMUNITY, comms, v => { set(it, "COMMUNITY", v, (it.NAME || it.ID) + " community"); ED.rerender(); }, "The town it's in or near. It shows on this card and on the town's What's Here. Nothing gets hidden. (Things within a few miles count as nearby anyway; set this for anything farther out, or to settle one between two towns.)", { none: "None" });
    }
    if (commCats.has(it.CATEGORY)) { const n = D.items.filter(x => x.COMMUNITY === it.ID).length; ui.note(box, n ? n + (n === 1 ? " item says" : " items say") + " it's in " + (it.NAME || "this community") + ". Write its history in Text (## headings and **bold** work); Short Preview is the one line on the website's community list." : "A community. Write its history in Text (## headings and **bold** work), and a one-line Short Preview for the website's list. Then set In Community on its places and stories."); }
    // why a marker might not show on the wide view: every reason in one place
    { const why = [], cat = D.cats.get(it.CATEGORY || ""), kind = it.KIND || "place";
      const grp = it.PART_OF && D.byId.get(it.PART_OF);
      if (!(isFinite(parseFloat(it.LAT)) && isFinite(parseFloat(it.LONG || it.LNG)))) why.push(kind === "story" ? "It has no spot on the map, so it shows on the website and in tours only."
        : grp ? "It has no spot of its own, which is fine: visitors find it in " + (grp.NAME || "its group") + "'s list, and search takes them to " + (grp.NAME || "the group") + (isFinite(parseFloat(grp.LAT)) ? "." : ", once that has a spot.") : "It has no spot on the map yet.");
      else {
        if (cat && ED.yes(cat.START_OFF)) why.push("Its category (" + (cat.LABEL || cat.CODE) + ") starts switched off. Visitors turn it on under Also Show.");
        if ((kind === "story" || kind === "photospot") && !it.CATEGORY && !it.ICON && String(ED.site("SPOTS_AT") || "").toLowerCase() !== "always") why.push("Small " + (kind === "story" ? "story" : "photo spot") + " markers wait until the map is zoomed in to " + (String(ED.site("SPOTS_AT")).toLowerCase() === "close" ? "the streets" : "a town") + " (Look → Feature Switches), or until a visitor taps Stories & Photo Spots.");
        if (it.PART_OF) { const g = D.byId.get(it.PART_OF); why.push("It's inside the group " + ((g && g.NAME) || it.PART_OF) + ", so it shows once that group is opened."); }
      }
      if (why.length) box.appendChild(h("div", "ed-why", "<b>Not always on the map:</b> " + why.map(esc).join(" ")));
    }
    if (ED.tags) ED.tags.section(box, it);
    // location
    const loc = h("div", "ed-loc");
    loc.innerHTML = hasPos(it) ? '<p class="ed-note">Drag the marker on the map to move it.</p>' : '<p class="ed-note' + (it.KIND === "story" ? "" : " warn") + '">' + (it.KIND === "story" ? "No location: this story only appears inside a tour." : "No location yet, so it isn't on the map.") + "</p>";
    box.appendChild(loc);
    ui.buttons(box, [hasPos(it) ? { text: "Show on Map", onClick: () => ED.flyTo(it) } : null, { text: hasPos(it) ? "Move by Tapping" : "Place It on the Map", onClick: () => ED.setMode({ title: "Tap where " + (it.NAME || "it") + " goes.", doneText: "Cancel", onMapClick: ll => { ED.setMode(null); ED.change("items.csv", () => { it.LAT = ll[1].toFixed(6); it.LONG = ll[0].toFixed(6); }, "moved " + it.NAME); ED.rerenderInspector(); } }) },
      it.KIND === "story" && hasPos(it) ? { text: "Remove Location", onClick: () => { ED.change("items.csv", () => { it.LAT = ""; it.LONG = ""; }, "location"); ED.rerenderInspector(); } } : null]);

    // groups
    if (grp) groupSection(box, it);
    else if ((it.KIND || "place") === "place" && !it.PART_OF) ui.buttons(box, [{ text: "Make This a Group", onClick: () => addMembers(it, true), title: "A group is one marker that opens to show the places in it." }]);

    mediaSection(box, it);
    detailsSection(box, it);

    const end = ui.section(box, "Copy or Remove", { open: false });
    ui.buttons(end, [{ text: "Duplicate", onClick: () => duplicate(it) }, { text: "Delete…", danger: true, onClick: () => remove(it) }]);
    ui.note(end, "ID: " + it.ID + ". Links and QR codes use this, so it never changes.");
  }

  function groupSection(box, g) {
    const D = ED.data, ms = members(g);
    const sec = ui.section(box, "Members (" + ms.length + ")");
    const list = h("div", "ed-list");
    list.innerHTML = ms.map(m => '<div class="ed-row"><span class="ed-dot" style="background:' + esc(ED.colorFor(m)) + '"></span><span class="ed-rt"><b>' + esc(m.NAME || m.ID) + '</b></span><button type="button" class="ed-btn ed-small" data-open="' + esc(m.ID) + '">Edit</button><button type="button" class="ed-x" data-out="' + esc(m.ID) + '" aria-label="Take ' + esc(m.NAME) + ' out of the group">✕</button></div>').join("");
    list.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => selectItem(D.byId.get(b.dataset.open), true)));
    list.querySelectorAll("[data-out]").forEach(b => b.addEventListener("click", () => { const m = D.byId.get(b.dataset.out); set(m, "PART_OF", "", "took " + m.NAME + " out of " + g.NAME); ED.rerenderInspector(); ED.rerender(); }));
    sec.appendChild(list);
    ui.buttons(sec, [{ text: "Add Places", primary: true, onClick: () => addMembers(g) }, { text: "+ New Place in This Group", onClick: () => startAdd("place", g.ID) }]);
    if (ms.length > 1) ui.buttons(sec, [{ text: "Place Its Members in a Row…", onClick: () => placeRow(g.ID), title: "Tap the first and last spot; the members without a spot go in, evenly spaced, in list order" }]);
    ui.select(sec, "Group Shape", g.SHAPE, shapeOptions("Site Default"), v => set(g, "SHAPE", v, "group shape"), "The marker shape for this group. Site Default comes from the Look panel. Hand-drawn shapes are made in Tools.");
    ui.select(sec, "Show Members", g.SHOW_MEMBERS, [["", "Site Default"], ["tap", "When Tapped"], ["always", "Always, When Zoomed In"]], v => set(g, "SHOW_MEMBERS", v, "show members"));
  }
  // "Add Places": tap markers to put them in the group or take them out
  let boxing = false, boxFirst = null;
  function addMembers(g, makeNew) {
    boxing = false; boxFirst = null;
    const picked = new Set(members(g).map(m => m.ID));
    const paint = () => { const m = ED.mode(); if (m) { m.picked = picked; ED.refreshMarkers(); const c = document.querySelector("#edMode .em-count"); if (c) c.textContent = picked.size + " in the group"; } };
    ED.setMode({
      title: "Adding places to " + (g.NAME || g.ID) + ".", text: "Tap markers to add or remove them. Tap the map to add a new place to the group.",
      extra: '<span class="ed-pill em-count">' + picked.size + ' in the group</span><button type="button" class="ed-btn" data-box="1">Draw a Box</button>', picked,
      wire: box => box.querySelector("[data-box]").addEventListener("click", () => { boxFirst = null; boxing = true; ED.toast("Tap one corner of the box, then the opposite corner. Every place inside joins the group."); }),
      dim: x => x !== g && !x.PART_OF || x.PART_OF === g.ID || x === g,
      onMarkerClick: m => {
        if (m === g) return;
        if (isGroup(m)) { ED.toast(m.NAME + " is a group itself. Groups only go one level deep."); return; }
        if (m.PART_OF && m.PART_OF !== g.ID) { ED.toast(m.NAME + " is in another group. It moves here."); }
        const inIt = m.PART_OF === g.ID;
        ED.change("items.csv", () => { m.PART_OF = inIt ? "" : g.ID; }, (inIt ? "removed " : "added ") + m.NAME);
        inIt ? picked.delete(m.ID) : picked.add(m.ID);
        paint(); ED.rerender();
      },
      onMapClick: ll => {
        if (boxing) {
          if (!boxFirst) { boxFirst = ll; ED.toast("Now tap the opposite corner."); return; }
          const w = Math.min(boxFirst[0], ll[0]), e = Math.max(boxFirst[0], ll[0]), s = Math.min(boxFirst[1], ll[1]), n = Math.max(boxFirst[1], ll[1]);
          boxing = false; boxFirst = null;
          const inside = ED.data.items.filter(x => x !== g && !isGroup(x) && x.PART_OF !== g.ID && hasPos(x) && +x.LONG >= w && +x.LONG <= e && +x.LAT >= s && +x.LAT <= n);
          if (!inside.length) { ED.toast("No places inside that box."); return; }
          ED.change("items.csv", () => inside.forEach(x => { x.PART_OF = g.ID; }), "added " + inside.length + " places to " + g.NAME);
          inside.forEach(x => picked.add(x.ID)); paint(); ED.rerender(); ED.toast("Added " + inside.length + " places.");
          return;
        }
        ED.setMode(null); create("place", ll, g.ID);
      },
      onDone: () => { selectItem(g); if (makeNew && !members(g).length) ED.toast("A group needs at least one place. Add some with Add Places."); }
    });
    paint();
  }

  /* ---------- photos, audio and video ---------- */
  function mediaSection(box, it) {
    const D = ED.data;
    const rows = D.media.filter(m => m.ITEM_ID === it.ID).sort((a, b) => (+a.ORDER || 999) - (+b.ORDER || 999));
    const photos = rows.filter(m => (m.KIND || "photo").toLowerCase() === "photo"), other = rows.filter(m => (m.KIND || "photo").toLowerCase() !== "photo");
    const sec = ui.section(box, "Photos" + (photos.length ? " (" + photos.length + ")" : ""));
    if (photos.length) ui.note(sec, "The first photo is the cover" + ((it.KIND || "place") === "place" ? " and the marker" : "") + ". Use ↑ to change the order.");
    photos.forEach((m, i) => sec.appendChild(mediaRow(it, m, i, photos)));
    ui.file(sec, "Drop Photos Here", "image/*", files => addPhotos(it, files), "or tap to choose. They're shrunk on this device before uploading.", true);
    const sec2 = ui.section(box, "Audio and Video" + (other.length ? " (" + other.length + ")" : ""), { open: other.length > 0 });
    other.forEach((m, i) => sec2.appendChild(mediaRow(it, m, i, other)));
    ui.file(sec2, "Drop an Audio Clip Here", "audio/*", files => addAudio(it, files), "MP3 or M4A. Nothing plays or downloads until a visitor presses play.");
    const yt = h("div", "ed-pick-row"); yt.innerHTML = '<input class="ed-input" placeholder="Paste a YouTube link" aria-label="YouTube link"><button type="button" class="ed-btn">Add Video</button>';
    yt.querySelector("button").addEventListener("click", () => {
      const v = yt.querySelector("input").value.trim();
      if (!/(youtu\.be\/|youtube\.com\/)/.test(v) && !/^[\w-]{11}$/.test(v)) { ED.toast("That doesn't look like a YouTube link."); return; }
      addMedia(it, { KIND: "video", FILE: v, CAPTION: "" }); ED.rerenderInspector();
    });
    sec2.appendChild(yt);
  }
  function mediaRow(it, m, i, list) {
    const isPhoto = (m.KIND || "photo").toLowerCase() === "photo";
    const row = h("div", "ed-media");
    const thumb = isPhoto ? '<img src="' + esc(ED.mediaSrc(m.THUMB || m.FILE)) + '" alt="">' : '<span class="ed-mtype">' + (/video/i.test(m.KIND) ? "VIDEO" : "AUDIO") + "</span>";
    row.innerHTML = thumb + '<div class="mi"><input data-k="CAPTION" placeholder="Caption" value="' + esc(m.CAPTION) + '"><input data-k="CREDIT" placeholder="Credit (who took it, or where it\'s from)" value="' + esc(m.CREDIT) + '">' +
      (isPhoto ? "" : '<input data-k="TRANSCRIPT" placeholder="Transcript (shown under the player)" value="' + esc(m.TRANSCRIPT) + '">') +
      "<small>" + esc(m.FILE) + (m.ANIMATION ? " · animated" : "") + "</small></div>" +
      (i ? '<button type="button" class="ed-btn" data-up="1" aria-label="Move up">↑</button>' : "") + '<button type="button" class="ed-btn" data-more="1" aria-label="More">⋯</button><button type="button" class="ed-btn ed-danger" data-x="1" aria-label="Remove">✕</button>';
    row.querySelectorAll("input[data-k]").forEach(inp => inp.addEventListener("change", () => ED.change("media.csv", () => { m[inp.dataset.k] = inp.value; }, "caption")));
    const up = row.querySelector("[data-up]");
    if (up) up.addEventListener("click", () => { ED.change("media.csv", () => { const prev = list[i - 1]; list.forEach((x, k) => { x.ORDER = String(k + 1); }); prev.ORDER = String(i + 1); m.ORDER = String(i); }, "order"); ED.rerenderInspector(); });
    row.querySelector("[data-x]").addEventListener("click", () => { ED.change("media.csv", f => { f.rows.splice(f.rows.indexOf(m), 1); }, "removed " + m.FILE); ED.rerenderInspector(); ED.toast("Removed from this item. The file itself stays on the website, in case it's used elsewhere."); });
    row.querySelector("[data-more]").addEventListener("click", () => mediaMore(it, m, isPhoto));
    return row;
  }
  function mediaMore(it, m, isPhoto) {
    ED.modal("<h2>" + esc(m.CAPTION || m.FILE) + "</h2>" +
      (isPhoto ? '<p class="ed-note">An animation (a short MP4 or WebM clip) plays once when the card opens, then rests on the photo.</p><div data-anim></div>' : "") +
      '<label class="ed-field"><span class="ed-label">File</span><input class="ed-input" data-file value="' + esc(m.FILE) + '"><small class="ed-help">A photo path can be typed to reuse a photo that\'s already on the site.</small></label>' +
      (!isPhoto ? '<label class="ed-field"><span class="ed-label">Length in Seconds</span><input class="ed-input" type="number" data-sec value="' + esc(m.SECONDS) + '"></label>' : "") +
      '<div class="ed-btnrow end"><button type="button" class="ed-btn ed-primary" data-ok="1">Done</button></div>', (box, close) => {
      if (isPhoto) {
        const a = box.querySelector("[data-anim]");
        ui.file(a, m.ANIMATION ? "Replace the Animation" : "Add an Animation", "video/mp4,video/webm", files => {
          const f = files[0], name = ED.fileName((m.FILE || "clip").replace(/\.[^.]+$/, "") + "-anim", (f.name.split(".").pop() || "mp4").toLowerCase());
          ED.addPending(ED.mediaDir() + name, f); ED.change("media.csv", () => { m.ANIMATION = name; }, "animation"); close(); ED.rerenderInspector();
        }, m.ANIMATION ? "Now: " + m.ANIMATION : "Keep it short and small (under 2 MB).");
        if (m.ANIMATION) ui.buttons(a, [{ text: "Remove the Animation", onClick: () => { ED.change("media.csv", () => { m.ANIMATION = ""; }, "animation"); close(); ED.rerenderInspector(); } }]);
      }
      box.querySelector("[data-ok]").addEventListener("click", () => {
        const file = box.querySelector("[data-file]").value.trim(), sec = box.querySelector("[data-sec]");
        ED.change("media.csv", () => { m.FILE = file; if (sec) m.SECONDS = sec.value; }, "media"); close(); ED.rerenderInspector();
      });
    });
  }
  function addMedia(it, row) {
    ED.change("media.csv", f => {
      const n = f.rows.filter(m => m.ITEM_ID === it.ID).length;
      f.rows.push(Object.assign(Object.fromEntries(f.cols.map(c => [c, ""])), { ITEM_ID: it.ID, ORDER: String(n + 1) }, row));
    }, "added media to " + it.NAME);
  }
  async function addPhotos(it, files) {
    for (const file of files) {
      if (!/^image\//.test(file.type)) { ED.toast(file.name + " isn't a picture."); continue; }
      try {
        ED.toast("Shrinking " + file.name + "…");
        const r = await ED.shrinkPhoto(file, 1600, 200);
        const name = ED.fileName((it.NAME || it.ID) + "", r.ext);
        ED.addPending(ED.mediaDir() + name, r.main);
        ED.addPending(ED.mediaDir() + "thumbs/" + name, r.thumb);
        addMedia(it, { KIND: "photo", FILE: name, THUMB: "thumbs/" + name, CAPTION: "" });
        ED.toast("Added " + name + " (" + Math.round(r.main.size / 1024) + " KB).");
      } catch (e) { ED.toast(e.message); }
    }
    ED.rerenderInspector();
  }
  function addAudio(it, files) {
    const f = files[0]; if (!f) return;
    if (f.size > 15 * 1024 * 1024) { ED.toast("That clip is over 15 MB. Shorten it or save it at a lower quality first."); return; }
    const name = ED.fileName((it.NAME || it.ID) + "-audio", (f.name.split(".").pop() || "mp3").toLowerCase());
    ED.addPending(ED.mediaDir() + name, f);
    const a = new Audio(); a.src = URL.createObjectURL(f);
    a.addEventListener("loadedmetadata", () => { const row = ED.data.media.find(m => m.FILE === name); if (row && isFinite(a.duration)) ED.change("media.csv", () => { row.SECONDS = String(Math.round(a.duration)); }, "audio length"); });
    addMedia(it, { KIND: "audio", FILE: name, CAPTION: "" });
    ED.rerenderInspector();
  }

  /* ---------- a place's hours: typed, or set day by day; the website reads them for Open Now ---------- */
  function hoursField(sec, it) {
    const H = window.ETSHours;
    const check = h("div", "ed-hcheck");
    const show = v => {
      const w = H && H.parse(v);
      if (!String(v || "").trim()) { check.className = "ed-hcheck"; check.textContent = "Blank: no hours shown."; return; }
      if (!w) { check.className = "ed-hcheck bad"; check.textContent = "The website shows these words as they are, but can't tell if it's open now. Use Set Day by Day, or write it like: Mon–Fri 11 AM – 9 PM; Sat 8 AM – 2 PM; Sun Closed"; return; }
      const st = H.status(w, H.wallNow(ED.site("TIME_ZONE") || undefined));
      check.className = "ed-hcheck ok"; check.textContent = "✓ Reads as: " + H.format(w) + ". Right now: " + st.text + ".";
    };
    const f = ED.ui.text(sec, "Hours", it.HOURS, v => { set(it, "HOURS", v, "hours"); show(v); }, "", { placeholder: "Mon–Fri 11 AM – 9 PM; Sat 8 AM – 2 PM; Sun Closed", live: show });
    f.appendChild(check); show(it.HOURS);
    const btn = h("button", "ed-btn ed-small", "Set Day by Day"); btn.type = "button"; f.appendChild(btn);
    btn.addEventListener("click", () => {
      const now = (H && H.parse(it.HOURS)) || H.NAMES.map(() => [[540, 1020]]);
      const hm = m => { m = m % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
      const rows = H.NAMES.map((d, i) => { const s = now[i][0], s2 = now[i][1]; return '<div class="ed-hrow' + (now[i].length ? "" : " shut") + '" data-d="' + i + '"><b>' + d + '</b><input type="time" class="ed-input" data-a value="' + (s ? hm(s[0]) : "09:00") + '"><span>to</span><input type="time" class="ed-input" data-b value="' + (s ? hm(s[1]) : "17:00") + '"><label><input type="checkbox" data-x' + (now[i].length ? "" : " checked") + '> Closed</label>' +
        '<label><input type="checkbox" data-two' + (s2 ? " checked" : "") + '> 2nd</label><span class="ed-h2"' + (s2 ? "" : " hidden") + '><input type="time" class="ed-input" data-c value="' + (s2 ? hm(s2[0]) : "17:00") + '"><span>to</span><input type="time" class="ed-input" data-e value="' + (s2 ? hm(s2[1]) : "21:00") + '"></span></div>'; }).join("");
      ED.modal("<h2>Hours for " + esc(it.NAME || "this place") + '</h2><p class="ed-note">A closing time earlier than the opening time means it closes after midnight. Tick 2nd for a second shift, like lunch and dinner.</p><div class="ed-hours ed-hours-wide">' + rows + '</div><div class="ed-btnrow"><button type="button" class="ed-btn" data-copy>Copy Monday to Tue–Fri</button><button type="button" class="ed-btn" data-clear>No Hours</button><span class="ed-grow"></span><button type="button" class="ed-btn ed-primary" data-ok>Use These Hours</button></div>', (m, close) => {
        m.querySelectorAll(".ed-hrow").forEach(r => {
          const sync = () => { const x = r.querySelector("[data-x]").checked; r.classList.toggle("shut", x); r.querySelectorAll("input[type=time]").forEach(t => t.disabled = x); r.querySelector(".ed-h2").hidden = !r.querySelector("[data-two]").checked; };
          r.addEventListener("change", sync); sync();
        });
        m.querySelector("[data-copy]").addEventListener("click", () => { const src = m.querySelector('[data-d="0"]'); for (let i = 1; i <= 4; i++) { const r = m.querySelector('[data-d="' + i + '"]'); ["x", "two"].forEach(k => { r.querySelector("[data-" + k + "]").checked = src.querySelector("[data-" + k + "]").checked; }); ["a", "b", "c", "e"].forEach(k => { r.querySelector("[data-" + k + "]").value = src.querySelector("[data-" + k + "]").value; }); r.dispatchEvent(new Event("change")); } });
        const done = v => { set(it, "HOURS", v, "hours"); close(); ED.rerenderInspector(); };
        m.querySelector("[data-clear]").addEventListener("click", () => done(""));
        m.querySelector("[data-ok]").addEventListener("click", () => {
          const toM = v => { const [a, b] = String(v || "0:0").split(":").map(Number); return a * 60 + (b || 0); };
          const sh = (a, b) => { a = toM(a); b = toM(b); if (b <= a) b += 1440; return [a, b]; };
          const week = [...m.querySelectorAll(".ed-hrow")].map(r => r.querySelector("[data-x]").checked ? [] : [sh(r.querySelector("[data-a]").value, r.querySelector("[data-b]").value)].concat(r.querySelector("[data-two]").checked ? [sh(r.querySelector("[data-c]").value, r.querySelector("[data-e]").value)] : []));
          done(H.format(week));
        });
      }, { wide: true });
    });
  }

  /* ---------- everything else about an item ---------- */
  function detailsSection(box, it) {
    const kind = it.KIND || "place";
    const sec = ui.section(box, /story/i.test(kind) ? "The Story, Website and Check-In" : "More Details: Text, Website, Hours, Check-In", { open: /story/i.test(kind) });
    const t = (label, k, help, opts) => ui.text(sec, label, it[k], v => set(it, k, v, label.toLowerCase()), help, opts);
    const story = /story/i.test(it.KIND || "");
    t(story ? "The Story" : "Text", "TEXT", story ? "Write it like an article: leave a blank line between paragraphs, start a line with ## for a heading, and put **two stars** around words to make them bold. On the website it gets its own page." : "The main description on the card. Leave a blank line between paragraphs. ## starts a heading and **two stars** make words bold.", { multi: true, rows: story ? 16 : 6 });
    t("Short Preview", "BLURB", "One or two sentences used in the welcome showcase and tour stops. Blank = the first sentence of the text.", { multi: true, rows: 2 });
    t("Other Names", "OTHER_NAMES", "Shown as Also Known As, and found by search.");
    if (kind === "place") { t("Address", "ADDRESS"); t("Website", "WEBSITE", "", { placeholder: "example.org" }); t("Phone", "PHONE"); hoursField(sec, it); t("Organization", "ORG", "Who runs it, if that helps visitors."); }
    const yr = h("div", "ed-grid2"); sec.appendChild(yr);
    ui.text(yr, "Year Opened", it.YEAR_START, v => set(it, "YEAR_START", v, "year"), "", { placeholder: "1888" });
    ui.text(yr, "Year Closed", it.YEAR_END, v => set(it, "YEAR_END", v, "year"), "", { placeholder: "blank if still here" });
    t("Source", "SOURCE", "Where the information comes from.");
    if (kind === "story") { const sr = h("div", "ed-grid2"); sec.appendChild(sr); ui.text(sr, "Series", it.SERIES, v => set(it, "SERIES", v, "series"), "Stories with the same series name link to each other."); ui.number(sr, "Order in the Series", it.ORDER, v => set(it, "ORDER", v, "order")); }
    if (kind !== "place") ui.select(sec, "Marker Effect", it.EFFECT, [["", "None"], ["twinkle", "Twinkle"], ["ripple", "Ripple"], ["flash", "Flash"], ["bob", "Bob"]], v => set(it, "EFFECT", v, "effect"), "A gentle animation to draw the eye. It stops when a visitor has Reduce Motion on.");
    iconPicker(sec, "Icon", it.ICON, v => { set(it, "ICON", v, "icon"); }, "Blank = the category's icon.");
    ui.color(sec, "Marker Color", it.ICON_COLOR, v => set(it, "ICON_COLOR", v, "color"), "Blank = the category's color.");
    // passport and check-in
    const ps = ui.section(box, "Passport and Check-In", { open: false });
    ui.toggle(ps, "A Place to Find", ED.yes(it.MAJOR), on => set(it, "MAJOR", on ? "yes" : "", "passport"), "Shows in the passport's Places to Find. If no place is marked, every main place counts.");
    ui.select(ps, "How the Stamp Is Collected", it.CHECKIN, [["", "Opening Its Card"], ["scan", "Scanning Its QR Sign"], ["near", "Being Near It"], ["none", "No Stamp"]], v => { set(it, "CHECKIN", v, "check-in"); ED.rerenderInspector(); });
    ui.number(ps, "Near Means Within (Meters)", it.RADIUS, v => set(it, "RADIUS", v, "radius"), "Also makes Near Me say \"You're at…\" when a visitor walks this close. Blank = 75 meters for check-in, and no alert.");
    // inside a building
    const ins = ui.section(box, "Inside This Place", { open: !!it.INSIDE || !!it.FLOOR });
    const folders = ED.interiorFolders();
    ui.select(ins, "Step Inside Opens", it.INSIDE, [["", "Nothing"]].concat(folders.map(f => [f, f])).concat([["__new", "+ Make an Interior…"]]), v => { if (v === "__new") makeInterior(it); else set(it, "INSIDE", v, "step inside"); }, "An interior is its own little map with a floor plan, made in its own folder.");
    if (it.INSIDE) ui.buttons(ins, [{ text: "Design the Interior", onClick: () => { location.href = "edit.html?" + new URLSearchParams(Object.assign(ED.SAMPLE ? { sample: ED.SAMPLE } : {}, { event: it.INSIDE, panel: "map" })).toString(); } }]);
    const bd = ED.data.map && ED.data.map.backdrop;
    if (bd && (bd.floors || []).length > 1) ui.select(ins, "Floor", it.FLOOR, [["", "Every Floor"]].concat(bd.floors.map(f => [f.id, f.name])), v => set(it, "FLOOR", v, "floor"));
    const more = ui.section(box, "Notes", { open: !!it.STAFF_NOTE });
    ui.text(more, "Staff Note", it.STAFF_NOTE, v => set(it, "STAFF_NOTE", v, "staff note"), "Only curators see this. Visitors never do.", { multi: true, rows: 3 });
    ui.text(more, "Share a Memory Link", it.MEMORY_LINK, v => set(it, "MEMORY_LINK", v, "memory link"), "Blank = the site's link from the Look panel. Type no to hide it on this card.");
  }
  ED.interiorFolders = () => [...new Set(ED.data.items.map(i => i.INSIDE).concat(ED.data.happenings.filter(r => String(r.KIND).toLowerCase() === "interior").map(r => r.FOLDER)).filter(Boolean).map(s => s.toLowerCase()))];
  function makeInterior(it) {
    const name = ED.slug(it.NAME || it.ID) || ED.slug(it.ID);
    ED.newFolder(name, it.NAME || name, "interior");
    set(it, "INSIDE", name, "step inside");
    ED.rerenderInspector();
    ED.toast("Made the interior folder " + name + ". Use Design the Interior to add its floor plan and rooms.", 5000);
  }
  // A new event or interior folder: only event.json and the files that differ
  ED.newFolder = function (name, title, kind) {
    const dir = ED.BASE + "events/" + name + "/";
    const enc = (cols, rows) => ED.toCSV(cols, rows);
    const files = kind === "interior" ? ["items.csv", "categories.csv", "media.csv", "map.json", "site.csv"] : ["site.csv"];
    ED.addExtraFile(dir + "event.json", JSON.stringify({ title, kind, overrides: files }, null, 2) + "\n");
    if (kind === "interior") {
      ED.addExtraFile(dir + "data/items.csv", enc(["ID", "KIND", "PART_OF", "NAME", "LAT", "LONG", "CATEGORY", "TEXT", "FLOOR"], []));
      ED.addExtraFile(dir + "data/categories.csv", enc(["CODE", "LABEL", "COLOR", "ICON", "SHAPE", "FILL", "FILL_COLOR", "FILL_COLOR2", "RANKED"], [{ CODE: "ROOM", LABEL: "Rooms", COLOR: "#1D4ED8", ICON: "generic", SHAPE: "square" }]));
      ED.addExtraFile(dir + "data/media.csv", enc(["ITEM_ID", "ORDER", "KIND", "FILE", "THUMB", "CAPTION", "CREDIT", "TRANSCRIPT", "SECONDS", "ANIMATION"], []));
      ED.addExtraFile(dir + "data/map.json", JSON.stringify({ outline: null, overlays: [], backdrop: null }, null, 2) + "\n");
      ED.addExtraFile(dir + "data/site.csv", enc(["KEY", "VALUE"], [["PLACE", title], ["WELCOME", "no"], ["PASSPORT", "no"], ["FIT_TO_MARKERS", "no"], ["CENTER_LAT", ""], ["CENTER_LNG", ""], ["BOUNDS_WEST", ""], ["BOUNDS_SOUTH", ""], ["BOUNDS_EAST", ""], ["BOUNDS_NORTH", ""], ["MIN_ZOOM", ""], ["MAX_ZOOM", ""]].map(([k, v]) => ({ KEY: k, VALUE: v }))));
    } else ED.addExtraFile(dir + "data/site.csv", enc(["KEY", "VALUE"], [{ KEY: "EVENT_TITLE", VALUE: title }]));
  };

  function iconPicker(parent, label, value, onChange, help) {
    const icons = (ED.data.icons && ED.data.icons.icons) || {};
    const w = h("div", "ed-iconpick");
    w.innerHTML = '<button type="button" class="ed-ic' + (!value ? " on" : "") + '" data-ic="" title="None">—</button>' + Object.keys(icons).map(k => '<button type="button" class="ed-ic' + (value === k ? " on" : "") + '" data-ic="' + esc(k) + '" title="' + esc(icons[k].label || k) + '"><img src="' + ED.iconUrl(k, 36) + '" alt="' + esc(icons[k].label || k) + '"></button>').join("");
    w.querySelectorAll("[data-ic]").forEach(b => b.addEventListener("click", () => { w.querySelectorAll(".ed-ic").forEach(x => x.classList.toggle("on", x === b)); onChange(b.dataset.ic); }));
    ui.field(parent, label, w, (help || "") + " Add your own icons in Tools.");
  }
  ED.iconPicker = iconPicker;

  /* ---------- copy and delete ---------- */
  function duplicate(it) {
    const id = ED.newId(it.KIND === "story" ? "ST" : it.KIND === "photospot" ? "SPOT" : "PL");
    ED.change("items.csv", f => {
      const copy = Object.assign({}, it, { ID: id, NAME: (it.NAME || "") + " (Copy)" });
      if (hasPos(it)) { copy.LAT = (parseFloat(it.LAT) + 0.0002).toFixed(6); copy.LONG = (parseFloat(it.LONG) + 0.0002).toFixed(6); }
      f.rows.splice(f.rows.indexOf(it) + 1, 0, copy);
    }, "duplicated " + it.NAME);
    selectItem(ED.data.byId.get(id));
  }
  function uses(id) {
    const D = ED.data, out = [];
    ((D.routes && D.routes.features) || []).forEach(f => { if ((f.properties.STOPS || []).some(s => s.ITEM === id)) out.push("tour " + (f.properties.TITLE || f.properties.ID)); });
    D.happenings.forEach(r => { if (String(r.FEATURES || "").split("|").includes(id)) out.push("happening " + r.NAME); });
    D.passport.forEach(r => { if (r.TARGET === id || String(r.NEEDS || "").split("|").includes(id)) out.push("passport " + (r.TITLE || r.ID)); });
    return out;
  }
  function remove(it) {
    const used = uses(it.ID), ms = members(it);
    const warnTxt = used.length ? " It's used by " + used.join(", ") + ", which will be updated." : "";
    const doDelete = alsoMembers => {
      ED.change("items.csv", f => {
        const gone = new Set([it.ID].concat(alsoMembers ? ms.map(m => m.ID) : []));
        f.rows = f.rows.filter(r => !gone.has(r.ID));
        f.rows.forEach(r => { if (gone.has(r.PART_OF)) r.PART_OF = ""; });
      }, "deleted " + it.NAME);
      const gone = new Set([it.ID].concat(alsoMembers ? ms.map(m => m.ID) : []));
      if (ED.data.media.some(m => gone.has(m.ITEM_ID))) ED.change("media.csv", f => { f.rows = f.rows.filter(m => !gone.has(m.ITEM_ID)); }, "media of " + it.NAME);
      if (((ED.data.routes && ED.data.routes.features) || []).some(f => (f.properties.STOPS || []).some(s => gone.has(s.ITEM)))) ED.change("routes.geojson", f => { f.data.features.forEach(r => { r.properties.STOPS = (r.properties.STOPS || []).filter(s => !gone.has(s.ITEM)); }); }, "tour stops");
      if (ED.data.happenings.some(r => String(r.FEATURES || "").split("|").some(x => gone.has(x)))) ED.change("happenings.csv", f => { f.rows.forEach(r => { r.FEATURES = String(r.FEATURES || "").split("|").filter(x => x && !gone.has(x)).join("|"); }); }, "happenings");
      if (ED.data.passport.some(r => String(r.NEEDS || "").split("|").some(x => gone.has(x)) || gone.has(r.TARGET))) ED.change("passport.csv", f => { f.rows.forEach(r => { r.NEEDS = String(r.NEEDS || "").split("|").filter(x => x && !gone.has(x)).join("|"); if (gone.has(r.TARGET)) r.TARGET = ""; }); }, "passport");
      ED.closeInspector(); ED.rerender(); ED.toast("Deleted. Undo brings it back.");
    };
    if (ms.length) ED.modal("<h2>Delete the group " + esc(it.NAME) + "?</h2><p>It has " + ms.length + " places in it." + esc(warnTxt) + '</p><div class="ed-btnrow"><button type="button" class="ed-btn ed-primary" data-keep="1">Keep Its Places as Standalone Places</button><button type="button" class="ed-btn ed-danger" data-all="1">Delete Its Places Too</button></div>',
      (m, close) => { m.querySelector("[data-keep]").addEventListener("click", () => { close(); doDelete(false); }); m.querySelector("[data-all]").addEventListener("click", () => { close(); doDelete(true); }); });
    else ED.confirm("Delete " + (it.NAME || it.ID) + "?", "This takes it off the map." + warnTxt, "Delete", () => doDelete(false));
  }

  /* ---------- categories ---------- */
  function newCategory(forItem) {
    ED.modal('<h2>New Category</h2><label class="ed-field"><span class="ed-label">Name</span><input class="ed-input" data-n placeholder="Food and Drink"></label><div class="ed-btnrow end"><button type="button" class="ed-btn ed-primary" data-ok="1">Make It</button></div>', (m, close) => {
      const inp = m.querySelector("[data-n]"); inp.focus();
      const go = () => {
        const label = inp.value.trim(); if (!label) return;
        let code = label.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6) || "CAT";
        while (ED.data.cats.has(code)) code = code.slice(0, 5) + Math.floor(Math.random() * 9);
        const palette = ["#1D4ED8", "#C2410C", "#7C3AED", "#15803D", "#B45309", "#BE185D", "#0E7490", "#4D7C0F"];
        ED.change("categories.csv", f => f.rows.push(Object.assign(Object.fromEntries(f.cols.map(c => [c, ""])), { CODE: code, LABEL: label, COLOR: palette[f.rows.length % palette.length], SHAPE: "circle" })), "new category " + label);
        if (forItem) set(forItem, "CATEGORY", code, "category");
        close(); ED.rerender(); if (forItem) ED.rerenderInspector(); else editCategory(code);
      };
      m.querySelector("[data-ok]").addEventListener("click", go); inp.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
    });
  }
  function editCategory(code) {
    ED.selected = null;
    ED.inspect(box => {
      const c = ED.data.cats.get(code); if (!c) { ED.closeInspector(); return; }
      const setc = (k, v) => { ED.change("categories.csv", () => { c[k] = v; }, "category " + (c.LABEL || c.CODE)); ED.rerender(); };
      const top = h("div", "ed-insp-top", '<span class="ed-kind">Category</span><button type="button" class="ed-x" aria-label="Close">✕</button>');
      top.querySelector(".ed-x").addEventListener("click", ED.closeInspector); box.appendChild(top);
      ui.text(box, "Name", c.LABEL, v => setc("LABEL", v), "Shown on its chip and in the legend. Code: " + c.CODE + ".");
      ui.color(box, "Color", c.COLOR, v => setc("COLOR", v));
      iconPicker(box, "Icon", c.ICON, v => setc("ICON", v));
      ui.select(box, "Marker Shape", c.SHAPE, shapeOptions("Circle"), v => setc("SHAPE", v), "Draw your own shape in Tools.");
      ui.select(box, "Fill (When a Place Has No Photo)", c.FILL, [["", "Icon on the Color"]].concat(PATTERNS.map(p => [p, title(p)])), v => { setc("FILL", v); ED.rerenderInspector(); }, "A color or pattern instead of the icon.");
      if (c.FILL) { const g = h("div", "ed-grid2"); box.appendChild(g); ui.color(g, "Fill Color", c.FILL_COLOR, v => setc("FILL_COLOR", v)); ui.color(g, "Pattern Color", c.FILL_COLOR2, v => setc("FILL_COLOR2", v)); }
      ui.toggle(box, "These Are Communities", ED.yes(c.COMMUNITIES), on => {
        ED.change("categories.csv", () => { c.COMMUNITIES = on ? "yes" : ""; if (on && (!c.SHAPE || c.SHAPE === "circle")) c.SHAPE = "star"; }, "category " + (c.LABEL || c.CODE)); ED.rerender(); ED.rerenderInspector();
      }, "Towns, villages and settlements. Each gets its own page on the website, and places, stories and photo spots can say which community they're in (In Community). Turning this on gives them the star shape if they had none.");
      if (ED.yes(c.COMMUNITIES) && c.SHAPE) { const same = [...ED.data.cats.values()].filter(x => x !== c && String(x.SHAPE || "circle") === c.SHAPE); if (same.length) ui.note(box, "Heads up: " + same.map(x => x.LABEL || x.CODE).join(", ") + (same.length === 1 ? " uses" : " use") + " the same shape, so communities won't stand out. Pick a shape nothing else uses."); }
      ui.toggle(box, "Hidden on the Map Until Turned On", ED.yes(c.START_OFF), on => setc("START_OFF", on ? "yes" : ""), "For things like Food or Lodging: they start switched off so the map stays uncrowded. Visitors can turn them on, and opening one of these places shows its category. They still show in the website's Plan Your Visit block.");
      if (/^shrink/i.test(ED.site("MARKER_SIZE") || "")) ui.toggle(box, "Keep Full Size", ED.yes(c.FULL_SIZE), on => { setc("FULL_SIZE", on ? "yes" : ""); ED.refreshMarkers(); }, "Marker Size is Shrink to Fit. Turn this on for things visitors look for from across the room, like Restrooms, Exits or the Prize Counter: they stay full size while the rest shrink.");
      ui.toggle(box, "Ranked", ED.yes(c.RANKED), on => setc("RANKED", on ? "yes" : ""), "Passport ranks only count categories marked Ranked (when any are).");
      const n = ED.data.items.filter(i => i.CATEGORY === code).length;
      ui.buttons(box, [{ text: "Delete…", danger: true, onClick: () => {
        const others = [...ED.data.cats.values()].filter(x => x.CODE !== code);
        ED.modal("<h2>Delete " + esc(c.LABEL || code) + "?</h2><p>" + (n ? n + " items use it. Move them to:" : "Nothing uses it.") + "</p>" + (n ? '<select class="ed-input" data-to><option value="">No Category</option>' + others.map(o => '<option value="' + esc(o.CODE) + '">' + esc(o.LABEL || o.CODE) + "</option>").join("") + "</select>" : "") + '<div class="ed-btnrow end"><button type="button" class="ed-btn ed-danger" data-ok="1">Delete</button></div>', (m, close) => {
          m.querySelector("[data-ok]").addEventListener("click", () => {
            const to = m.querySelector("[data-to]") ? m.querySelector("[data-to]").value : "";
            if (n) ED.change("items.csv", f => f.rows.forEach(r => { if (r.CATEGORY === code) r.CATEGORY = to; }), "moved items");
            ED.change("categories.csv", f => { f.rows = f.rows.filter(r => r.CODE !== code); }, "deleted category");
            close(); ED.closeInspector(); ED.rerender();
          });
        });
      } }]);
    });
  }
  ED.editCategory = editCategory;

  ED.panel("items", { title: "Items", render, selectItem, onClose: () => ED.rerender() });
})();
