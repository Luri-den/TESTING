/* ETS Community Map: ed-setup.js. The tutorial: a guided walk-through that sets up a new map step by step
   (name, area, outline, visitor area, theme color, first place, its category and look), then explains everything
   else the editor can make, with Show Me buttons that point at the right button. It opens by itself whenever the map
   is completely empty, and the Help button reopens it (or any part of it) at any time. */
(function () {
  "use strict";
  const ED = window.ETSEditor, { esc } = ED;
  const COLORS = ["#0B7A75", "#1D4ED8", "#7C3AED", "#BE185D", "#C2410C", "#B45309", "#15803D", "#334155"];
  const S = k => ED.site(k);
  const store = { get: (k, d) => { try { const v = localStorage.getItem(ED.key(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { if (v == null) localStorage.removeItem(ED.key(k)); else localStorage.setItem(ED.key(k), JSON.stringify(v)); } catch (e) { /* fine */ } } };

  /* ---------- the visitor's marker, drawn here so every choice can be previewed ---------- */
  const SHAPES = {
    circle: "", square: "inset(3% round 18%)",
    diamond: "50 0;100 50;50 100;0 50", triangle: "50 3;100 92;0 92", shield: "50 0;100 10;100 60;50 100;0 60;0 10",
    flag1: "0 0;100 0;75 50;100 100;0 100", cross: "35 0;65 0;65 35;100 35;100 65;65 65;65 100;35 100;35 65;0 65;0 35;35 35",
    speechbubble: "10 10;90 10;100 20;100 60;90 70;60 70;50 100;40 70;10 70;0 60;0 20",
    starburst: "50 0;60 25;90 10;75 40;100 50;75 60;90 90;60 75;50 100;40 75;10 90;25 60;0 50;25 40;10 10;40 25",
    pentagon: "50 0;98 35;79 90;21 90;2 35", hexagon: "50 0;93 25;93 75;50 100;7 75;7 25",
    octagon: "29 0;71 0;100 29;100 71;71 100;29 100;0 71;0 29", star: "50 0;63 38;100 38;69 62;81 100;50 77;19 100;31 62;0 38;37 38",
    trapezoid: "20 0;80 0;100 100;0 100"
  };
  const SHAPE_NAMES = { flag1: "Flag", speechbubble: "Speech Bubble" };
  const shapeName = s => SHAPE_NAMES[s] || (ED.data.icons.shapes && ED.data.icons.shapes[s] && ED.data.icons.shapes[s].label) || s.charAt(0).toUpperCase() + s.slice(1);
  const PATTERNS = ["solid", "stripes", "lines", "diagonal", "checks", "dots", "grid", "waves", "zigzag", "crosses"];
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  function clip(code) {
    code = String(code || "circle").toLowerCase();
    if (code === "circle") return "circle(50%)";
    if (code === "square") return SHAPES.square;
    const pts = SHAPES[code] || (ED.data.icons.shapes && ED.data.icons.shapes[code] && ED.data.icons.shapes[code].points);
    return pts ? "polygon(" + String(pts).split(";").map(p => p.trim().split(/\s+/).map(n => n + "%").join(" ")).join(",") + ")" : "circle(50%)";
  }
  const hex = c => /^#[0-9a-f]{6}$/i.test(String(c || "")) ? c : "#0B7A75";
  const mixWhite = (c, k) => { c = hex(c); const n = [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16)); return "#" + n.map(x => Math.round(x + (255 - x) * k).toString(16).padStart(2, "0")).join(""); };
  function patternUrl(p, c1, c2) {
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
    }[p];
    const def = body ? '<defs><pattern id="p" width="' + t + '" height="' + t + '" patternUnits="userSpaceOnUse"' + (p === "diagonal" ? ' patternTransform="rotate(45)"' : "") + ">" + body + "</pattern></defs>" : "";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">' + def + '<rect width="100" height="100" fill="' + c1 + '"/>' + (body ? '<rect width="100" height="100" fill="url(#p)"/>' : "") + "</svg>");
  }
  // a marker as visitors see it: { color, shape, icon, fill, fill1, fill2 }, size in px
  function markerHtml(o, size) {
    size = size || 56;
    const color = hex(o.color), fill = PATTERNS.includes(o.fill) ? o.fill : "";
    let inner = "";
    if (fill) inner = '<span class="tm-fill" style="background-image:url(&quot;' + patternUrl(fill, hex(o.fill1 || mixWhite(color, 0.78)), hex(o.fill2 || color)) + '&quot;)"></span>';
    else if (o.icon && ED.iconUrl(o.icon)) inner = '<img src="' + ED.iconUrl(o.icon, 64) + '" alt="">';
    return '<span class="tut-mk" style="--c:' + color + ";width:" + size + "px;height:" + size + "px;clip-path:" + clip(o.shape) + '">' + inner + "</span>";
  }
  ED.markerPreview = markerHtml;

  /* ---------- tutorial state ---------- */
  let at = 0, open_ = false, picked = null, area = null, placeId = null, catCode = null, saved = null, lookTab = null;
  const cat = () => catCode && ED.data.cats.get(catCode);
  const place = () => placeId && ED.data.byId.get(placeId);
  const short = f => f.properties.display_name.split(",").slice(0, 3).join(",");
  const editMap = (fn, label) => ED.change("map.json", f => { f.data = f.data || {}; fn(f.data); }, label);
  const ownMap = () => !!(ED.data.map && ED.data.map.backdrop && (ED.data.map.backdrop.floors || []).length);
  // a Shop or Venue on its own floor plan starts with Shrink to Fit markers (Look → More Options changes it)
  const fitOwn = () => setTimeout(() => { if (ED.fitPlan) ED.fitPlan(true); if (store.get("tut_purpose", "") === "venue" && !ED.site("MARKER_SIZE")) ED.setSite("MARKER_SIZE", "shrink", "marker size"); }, 300);
  const outlineFeature = () => { const o = ED.data.map && ED.data.map.outline; return o ? (o.type === "FeatureCollection" ? o.features[0] : o) : null; };
  const putSite = (pairs, label) => ED.change("site.csv", f => { Object.entries(pairs).forEach(([k, v]) => { const r = f.rows.find(x => x.KEY === k); if (r) r.VALUE = v; else f.rows.push({ KEY: k, VALUE: v }); }); }, label);
  const boundsNow = () => { const b = ["BOUNDS_WEST", "BOUNDS_SOUTH", "BOUNDS_EAST", "BOUNDS_NORTH"].map(k => parseFloat(S(k))); return b.every(isFinite) ? [[b[0], b[1]], [b[2], b[3]]] : null; };

  /* ---------- the red box on the map while the tutorial is open ---------- */
  ED.onStyle(map => {
    if (map.getSource("tut-bounds")) return;
    map.addSource("tut-bounds", { type: "geojson", data: boxData() });
    map.addLayer({ id: "tut-bounds", type: "line", source: "tut-bounds", paint: { "line-color": "#B91C1C", "line-width": 2.5, "line-opacity": 0.8, "line-dasharray": [2, 1] } });
  });
  function boxData() {
    const b = boundsNow();
    if (!open_ || !b || STEPS[at].box !== true) return { type: "FeatureCollection", features: [] };
    return { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[b[0][0], b[0][1]], [b[1][0], b[0][1]], [b[1][0], b[1][1]], [b[0][0], b[1][1]], [b[0][0], b[0][1]]] } };
  }
  const showBox = () => { const s = ED.map && ED.map.getSource && ED.map.getSource("tut-bounds"); if (s) s.setData(boxData()); };
  ED.onChange(() => { if (open_) showBox(); });

  /* ---------- moving the map ---------- */
  function fit(b, animate) {
    if (!b || !ED.map) return;
    const mapEl = document.getElementById("edMap"), md = document.querySelector(".ed-modal");
    const mr = mapEl.getBoundingClientRect(), pad = { top: 40, bottom: 40, left: 40, right: 40 };
    if (md) {
      const r = md.getBoundingClientRect();
      if (mr.width > 700) pad.right = Math.min(mr.width - 160, Math.max(40, mr.right - r.left + 24));
      else pad.bottom = Math.min(mr.height - 120, Math.max(40, mr.bottom - r.top + 24));
    }
    try { ED.map.fitBounds(b, { padding: pad, duration: animate && !matchMedia("(prefers-reduced-motion: reduce)").matches ? 900 : 0 }); } catch (e) { /* not ready */ }
  }
  const fitBox = animate => { const b = boundsNow(); fit(b && area ? [[Math.min(b[0][0], area[0][0]), Math.min(b[0][1], area[0][1])], [Math.max(b[1][0], area[1][0]), Math.max(b[1][1], area[1][1])]] : b || area, animate); };

  /* ---------- the area: outline, start view, visitor area ---------- */
  const SIZES = { snug: 0.1, roomy: 0.25, wide: 0.6 };
  function setArea(size) {
    if (!area) return;
    const k = SIZES[size], dx = (area[1][0] - area[0][0]) * k, dy = (area[1][1] - area[0][1]) * k;
    putSite({ BOUNDS_WEST: (area[0][0] - dx).toFixed(5), BOUNDS_SOUTH: (area[0][1] - dy).toFixed(5), BOUNDS_EAST: (area[1][0] + dx).toFixed(5), BOUNDS_NORTH: (area[1][1] + dy).toFixed(5), TUT_AREA: size }, "visitor area");
  }
  ED.useArea = f => useArea(f);     // the Website panel finds places this way too
  function useArea(f) {
    if (ED.useOutline) ED.useOutline(f, true);
    const rings = f.geometry.type === "Polygon" ? f.geometry.coordinates : f.geometry.coordinates.flat(1), pts = rings.flat(1);
    if (!pts.length) return;
    area = ED.bounds(pts); saved = null;
    let z = null; try { const cam = ED.map && ED.map.cameraForBounds && ED.map.cameraForBounds(area, { padding: 30 }); if (cam && isFinite(cam.zoom)) z = cam.zoom; } catch (e) { /* fine */ }
    const pairs = { CENTER_LAT: ((area[0][1] + area[1][1]) / 2).toFixed(6), CENTER_LNG: ((area[0][0] + area[1][0]) / 2).toFixed(6), TUT_AREA_BOUNDS: area.flat().map(n => n.toFixed(5)).join(",") };
    if (z != null) pairs.ZOOM = Math.max(3, z).toFixed(1);
    putSite(pairs, "start view");
    setArea("roomy");
  }
  function restoreArea() {       // after a reload, the picked area is remembered in site.csv
    if (area) return;
    const a = String(S("TUT_AREA_BOUNDS") || "").split(",").map(Number);
    if (a.length === 4 && a.every(isFinite)) area = [[a[0], a[1]], [a[2], a[3]]];
  }
  function styleOutline(k, v) { editMap(d => { const f = d.outline.type === "FeatureCollection" ? d.outline.features[0] : d.outline; f.properties = f.properties || {}; f.properties[k] = v; }, "outline style"); }

  /* ---------- small building blocks for the steps ---------- */
  const swatches = (cur, attr) => '<div class="su-colors">' + COLORS.map(c => '<button type="button" ' + attr + '="' + c + '" style="background:' + c + '" aria-label="' + c + '"' + (String(cur || "").toUpperCase() === c ? ' aria-pressed="true"' : "") + "></button>").join("") +
    '<label class="su-own">Your Own <input type="color" ' + attr + '-own value="' + hex(cur) + '"></label></div>';
  const seg = (attr, cur, opts) => '<div class="ed-seg tut-seg">' + opts.map(([v, t]) => '<button type="button" ' + attr + '="' + v + '"' + (String(cur) === v ? ' aria-pressed="true"' : "") + ">" + esc(t) + "</button>").join("") + "</div>";
  const tip = t => '<p class="tut-tip-line">' + t + "</p>";
  const wireColors = (m, attr, fn) => {
    m.querySelectorAll("[" + attr + "]").forEach(b => b.addEventListener("click", () => fn(b.getAttribute(attr))));
    const own = m.querySelector("[" + attr + "-own]"); if (own) own.addEventListener("change", e => fn(e.target.value.toUpperCase()));
  };
  const lookOf = () => { const c = cat() || {}; return { color: c.COLOR || S("BAR_COLOR"), shape: c.SHAPE || "circle", icon: c.ICON, fill: c.FILL, fill1: c.FILL_COLOR, fill2: c.FILL_COLOR2 }; };
  const preview = () => '<div class="tut-preview"><div class="tut-prev-map">' + markerHtml(lookOf(), 60) + '</div><small>What visitors see' + (cat() ? " for every place in <b>" + esc(cat().LABEL) + "</b>" : "") + "</small></div>";
  const setCat = (k, v, label) => { const c = cat(); if (!c) return; ED.change("categories.csv", () => { c[k] = v; }, label || "category look"); };

  /* ---------- the topics: what each thing is, and where its button is (also the Help list) ---------- */
  const T = {
    place: { title: "Place", text: "A spot on the map: a building, a grave, a business, a marker. It has a name, words, photos, audio and links.", panel: "items", btn: /^\+ Add a Place/ },
    group: { title: "Group", text: "One marker that holds other places, like Downtown, a cemetery or a campus. Visitors see one marker until they tap it, then the places inside spread out. In the place's panel, press Make This a Group, then tap places or Draw a Box around them.", panel: "items", group: true },
    story: { title: "Story", text: "A piece of history with or without a single spot: a flood, a fire, a family. Stories can be told in order as a series, and can be tour stops.", panel: "items", btn: /^\+ Story/ },
    photospot: { title: "Photo Spot", text: "A place to stand and take a picture, or a then-and-now view. It gets a camera marker.", panel: "items", btn: /^\+ Photo Spot/ },
    tour: { title: "Tour", text: "A walk or drive with stops in order. Visitors press Start and go stop to stop, with directions, audio and You've Arrived alerts. Draw the line, then add stops.", panel: "tours", btn: /^\+ New Tour/ },
    trail: { title: "Trail", text: "A path visitors can follow on their own, like a nature trail or a heritage loop. It can show all the time, with no stops needed.", panel: "tours", btn: /^\+ Trail/ },
    line: { title: "Line", text: "A plain line: an old railroad, a road that's gone, a boundary. It just shows on the map.", panel: "tours", btn: /^\+ Line/ },
    happening: { title: "Happening", text: "An event with dates and times: a festival, a walk, open hours. It shows a Now or Soon chip, a calendar, and can light up its places. It can even get its own map.", panel: "happenings", btn: /^\+ New Happening/ },
    oldmap: { title: "Old Map", text: "A scanned old map or plat laid over today's map, pinned by its four corners. Visitors slide between then and now.", panel: "map", sec: /^Old Maps/ },
    interior: { title: "Interior", text: "A floor plan inside a building, with rooms you can tap. Made from a place's panel under Inside This Place, and drawn in Tools → Building Designer.", panel: "items", interior: true },
    category: { title: "Categories", text: "Kinds of places, shown as filter chips and in the legend. A category holds the look: color, shape, icon or pattern. Every place in it matches.", panel: "items", sec: /^Categories/ },
    icons: { title: "Your Own Icons", text: "Draw icons with circles, rounded rectangles, lines and more, or bring in an SVG file. Open Tools, then the Icons tab.", tools: true },
    shapes: { title: "Your Own Marker Shapes", text: "Tap the corners of any outline to make a new marker shape. Open Tools, then the Marker Shapes tab.", tools: true },
    passport: { title: "Passport", text: "A game for visitors: stamps for finding places, stars for tasks, ranks and prizes. Set it up or switch it off in the Passport panel.", panel: "passport", tab: true },
    look: { title: "Look and Buttons", text: "Name, colors, fonts, welcome screen, which buttons show and where, and every word on the map.", panel: "look", tab: true },
    area: { title: "Visitor Area", text: "The box visitors can't scroll out of. Near Me (their own dot, distances and arrival alerts) only works inside it.", panel: "map", sec: /^Allowed Area/ },
    outline: { title: "Area Outline", text: "The line around your town or county. Change its style, color and width, or find a different place.", panel: "map", sec: /^Area Outline/ },
    preview: { title: "Preview", text: "Opens the map the way visitors will see it, with your unpublished changes.", el: "edPreview" },
    undo: { title: "Undo", text: "Takes back the last change. It goes back up to 60 steps.", el: "edUndo" },
    name: { title: "The Map's Name", text: "Shown in the search bar, the browser tab and the welcome screen.", panel: "look", sec: /^Name, Badge/ },
    about: { title: "About This Map", text: "Say who made the map, why, and how to send a memory or a correction. Visitors open it from the About button.", panel: "look", sec: /^About This Map/ },
    photo: { title: "Photos", text: "Open a place, then add a photo under Photos. The first photo is the cover on its card.", panel: "items", photo: true },
    publish: { title: "Publish", text: "Nothing you do here is on the website until you press Publish. It checks the data first, then sends it to GitHub or makes a ZIP.", el: "edPublish" }
  };
  const MAKE = ["place", "group", "story", "photospot", "tour", "trail", "line", "happening", "oldmap", "interior"];

  /* ---------- Show Me: switch to the right panel and point at the button ---------- */
  function findIn(root, sel, re) { return [...(root || document).querySelectorAll(sel)].find(b => re.test(b.textContent.trim())); }
  function showMe(key) {
    const t = T[key]; let el = null;
    closeTutorial(true);
    if (t.el) el = document.getElementById(t.el);
    else if (t.tools) el = document.querySelector('a[href="tools.html"]');
    else {
      ED.show(t.panel);
      if (t.tab) el = document.querySelector('#edTabs [data-p="' + t.panel + '"]');
      if (t.btn) el = findIn(document.getElementById("edSide"), "button", t.btn);
      if (t.sec) { const s = findIn(document.getElementById("edSide"), "summary", t.sec); if (s) { s.parentElement.open = true; el = s; } }
      if (t.photo) {
        const it = ED.data.items.find(i => i.LAT && (i.KIND || "place") !== "story");
        if (!it) { ED.toast("Add a place first, then give it a photo.", 6000); el = findIn(document.getElementById("edSide"), "button", /^\+ Add a Place/); }
        else { ED.select(it); const s = findIn(document.getElementById("edInsp"), "summary", /^Photos/); if (s) { s.parentElement.open = true; el = s; } }
      }
      if (t.group || t.interior) {
        const it = ED.data.items.find(i => (i.KIND || "place") === "place" && !i.PART_OF && i.LAT);
        if (!it) { ED.toast("Add a place first. " + (t.group ? "Any place can become a group." : "Any place can have an interior."), 6000); el = findIn(document.getElementById("edSide"), "button", /^\+ Add a Place/); }
        else {
          ED.select(it);
          const insp = document.getElementById("edInsp");
          if (t.group) el = findIn(insp, "button", /^Make This a Group/);
          else { const s = findIn(insp, "summary", /^Inside This Place/); if (s) { s.parentElement.open = true; el = s; } }
        }
      }
    }
    coach(el, t.title, t.text + (t.tools ? "" : ""));
  }
  ED.showMe = showMe;
  function coach(el, title, text) {
    document.querySelectorAll(".tut-ring,.tut-bubble").forEach(x => x.remove());
    if (!el) { ED.toast(text, 7000); return; }
    el.scrollIntoView({ block: "center", behavior: "instant" });
    const r = el.getBoundingClientRect(), ring = document.createElement("div"), bub = document.createElement("div");
    ring.className = "tut-ring"; Object.assign(ring.style, { left: r.left - 6 + "px", top: r.top - 6 + "px", width: r.width + 12 + "px", height: r.height + 12 + "px" });
    bub.className = "tut-bubble"; bub.setAttribute("role", "dialog");
    bub.innerHTML = "<b>" + esc(title) + "</b><p>" + esc(text) + '</p><div class="ed-btnrow end"><button type="button" class="ed-btn ed-small" data-back>Back to the Tutorial</button><button type="button" class="ed-btn ed-small ed-primary" data-ok>Got It</button></div>';
    document.body.append(ring, bub);
    const bw = Math.min(320, innerWidth - 24), below = r.bottom + 14 + 170 < innerHeight;
    Object.assign(bub.style, { width: bw + "px", left: Math.max(12, Math.min(innerWidth - bw - 12, r.left + r.width / 2 - bw / 2)) + "px", top: (below ? r.bottom + 14 : Math.max(12, r.top - 14 - bub.offsetHeight)) + "px" });
    const done = () => { ring.remove(); bub.remove(); document.removeEventListener("pointerdown", away, true); };
    const away = e => { if (!bub.contains(e.target)) done(); };
    setTimeout(() => document.addEventListener("pointerdown", away, true), 0);
    bub.querySelector("[data-ok]").addEventListener("click", done);
    bub.querySelector("[data-back]").addEventListener("click", () => { done(); openTutorial(store.get("tut_at", 0)); });
  }

  /* ---------- starter templates: categories (with their looks) and a color to begin from ---------- */
  const TEMPLATES = {
    cemetery: { title: "Cemetery", text: "Graves, veterans, founders", color: "#334155", cats: [
      ["Notable Graves", "#334155", "shield", "grave"], ["Veterans", "#1D4ED8", "flag1", "monument"], ["Founders and Pioneers", "#B45309", "circle", "grave"],
      ["Chapels and Gates", "#7C3AED", "square", "church"], ["Unmarked and Lost", "#5B6670", "circle", "", "diagonal"]] },
    downtown: { title: "Downtown Walking Tour", text: "History, food, shops, churches", color: "#0B7A75", cats: [
      ["History", "#1D4ED8", "circle", "courthouse"], ["Food and Drink", "#C2410C", "circle", "store"], ["Shops", "#7C3AED", "square", "store"],
      ["Churches", "#15803D", "circle", "church"], ["Public Buildings", "#334155", "shield", "courthouse"]] },
    museum: { title: "Museum or Library", text: "Exhibits, sites, partners, programs", color: "#BE185D", cats: [
      ["Exhibits", "#BE185D", "circle", "monument"], ["Historic Sites", "#1D4ED8", "circle", "house"], ["Partner Places", "#15803D", "square", "store"],
      ["Little Free Libraries", "#B45309", "diamond", "school"], ["Programs", "#7C3AED", "star", "generic"]] },
    county: { title: "County History", text: "Towns, schools, churches, mills, rails", color: "#B45309", cats: [
      ["Towns", "#0B7A75", "circle", "house"], ["Schools", "#1D4ED8", "square", "school"], ["Churches", "#7C3AED", "circle", "church"], ["Cemeteries", "#334155", "shield", "grave"],
      ["Mills and Industry", "#C2410C", "hexagon", "mill"], ["Railroads and Roads", "#B45309", "circle", "train"], ["Lost Places", "#5B6670", "circle", "", "stripes"]] }
  };
  Object.assign(TEMPLATES, {
    tourism: { title: "Things to See and Do", text: "Attractions, outdoors, history, food, lodging", color: "#1d5c4d", cats: [
      ["Attractions", "#1D4ED8", "star", "monument"], ["Outdoors", "#15803D", "circle", "barn"], ["History", "#B45309", "circle", "courthouse"],
      ["Shopping", "#7C3AED", "square", "store"], ["Food", "#C2410C", "circle", "store", "", true], ["Lodging", "#0B7A75", "square", "hotel", "", true]] },
    town: { title: "Town Services", text: "Offices, parks, schools, churches, businesses", color: "#213a63", cats: [
      ["Public Offices", "#334155", "shield", "courthouse"], ["Parks", "#15803D", "circle", "barn"], ["Schools", "#1D4ED8", "square", "school"],
      ["Churches", "#7C3AED", "circle", "church"], ["Businesses", "#C2410C", "square", "store"], ["Services", "#0B7A75", "circle", "hospital", "", true]] },
    outdoors: { title: "Parks and Trails", text: "Trailheads, water access, camping, viewpoints", color: "#24402f", cats: [
      ["Trailheads", "#15803D", "triangle", "walk"], ["Water Access", "#1D4ED8", "circle", "boat"], ["Campgrounds", "#B45309", "square", "barn"],
      ["Viewpoints", "#7C3AED", "star", "monument"], ["Parking and Restrooms", "#334155", "square", "car", "", true]] },
    festival: { title: "Festival Grounds", text: "Stages, food, vendors, restrooms, parking", color: "#5b2a86", cats: [
      ["Stages", "#7C3AED", "star", "generic"], ["Food", "#C2410C", "circle", "store"], ["Vendors", "#B45309", "square", "store"],
      ["Restrooms", "#1D4ED8", "circle", "generic"], ["Parking", "#334155", "square", "car"], ["First Aid", "#BE185D", "cross", "hospital"]] }
  });
  // which starting templates fit each kind of site, best first
  const SUGGEST = { destination: ["tourism", "county", "downtown"], heritage: ["county", "museum", "cemetery", "downtown"], community: ["town", "downtown"], outdoors: ["outdoors", "tourism"], event: ["festival", "downtown"], venue: ["downtown"] };
  function templatePicker() {
    const D = ED.data, mine = S("TUT_TEMPLATE");
    if (D.items.length || (D.cats.size && !mine)) return "";
    const pref = SUGGEST[store.get("tut_purpose", "")] || [], order = pref.concat(Object.keys(TEMPLATES).filter(k => !pref.includes(k)));
    return '<span class="ed-label">What Kind of Map? (Optional)</span><p class="ed-note">A starting point: it makes fitting categories, each with its own color, shape and icon. Change any of it later.</p><div class="tut-tpls">' +
      order.map(k => [k, TEMPLATES[k]]).map(([k, t], i) => '<button type="button" data-tpl="' + k + '"' + (mine === k ? ' aria-pressed="true"' : "") + '><span class="tut-tpl-mks">' + t.cats.slice(0, 3).map(x => markerHtml({ color: x[1], shape: x[2], icon: x[3], fill: x[4] }, 26)).join("") + "</span><b>" + esc(t.title) + (i === 0 && pref.length ? ' <em class="tut-sug">Suggested</em>' : "") + "</b><small>" + esc(t.text) + "</small></button>").join("") +
      '<button type="button" data-tpl=""' + (mine ? "" : ' aria-pressed="true"') + '><span class="tut-tpl-mks"></span><b>Start Blank</b><small>Make your own categories</small></button></div>';
  }
  function useTemplate(key) {
    const t = TEMPLATES[key], icons = (ED.data.icons && ED.data.icons.icons) || {};
    ED.change("categories.csv", f => {
      f.rows = !t ? [] : t.cats.map(([label, color, shape, icon, fill, startOff], i) => Object.assign(Object.fromEntries(f.cols.map(x => [x, ""])), {
        CODE: label.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6) + (i < 10 ? "" : i), LABEL: label, COLOR: color, SHAPE: shape, ICON: icons[icon] ? icon : (icons.generic ? "generic" : ""), FILL: fill || "", START_OFF: startOff ? "yes" : "" }));
    }, t ? "template " + t.title : "start blank");
    putSite({ TUT_TEMPLATE: key || "" }, "template");
    if (t) ED.setSite("BAR_COLOR", t.color, "theme color");
    catCode = null; store.set("tut_cat", null);
  }
  ED.TEMPLATES = TEMPLATES;

  /* ---------- the steps ---------- */
  const MAKING = { map: ["A Map", "Places, stories, tours and events on a map people can explore."], web: ["A Website", "A website with your hours, events, news and how to reach you. A map can come later."], both: ["Both", "A map, and a website that opens it with Explore buttons."] };
  const making = () => store.get("tut_make", "") || "map";
  const pickCards = (attr, list, cur) => '<div class="tut-pick">' + list.map(([k, title, text]) => '<button type="button" ' + attr + '="' + k + '" aria-pressed="' + (k === cur) + '"><b>' + esc(title) + "</b><small>" + esc(text) + "</small></button>").join("") + "</div>";
  const STEPS = [
    { part: "Getting Started", title: "What Are You Making?", box: false,
      body: () => "<p>This builds it with you, one choice at a time. Everything can be changed later, and the <b>Help</b> button at the top brings this back any time.</p>" +
        pickCards("data-make", Object.entries(MAKING).map(([k, v]) => [k, v[0], v[1]]), store.get("tut_make", "")),
      wire: (m, redraw) => m.querySelectorAll("[data-make]").forEach(b => b.addEventListener("click", () => { store.set("tut_make", b.dataset.make); redraw(); })),
      next: () => { if (!store.get("tut_make", "")) { ED.toast("Pick one first: a map, a website or both."); return false; } } },
    { part: "Getting Started", title: "What Kind of Place or Group?", box: false,
      body: () => "<p>This picks the starting " + (making() === "map" ? "categories" : making() === "web" ? "blocks and style" : "categories, blocks and style") + ". Nothing is locked in.</p>" +
        pickCards("data-purpose", Object.entries(ED.website ? ED.website.PURPOSES : {}).map(([k, P]) => [k, P.name, P.text]), store.get("tut_purpose", "")),
      wire: (m, redraw) => m.querySelectorAll("[data-purpose]").forEach(b => b.addEventListener("click", () => { store.set("tut_purpose", b.dataset.purpose); store.set("tut_pack", null); redraw(); })),
      next: () => { if (!store.get("tut_purpose", "")) { ED.toast("Pick the one closest to yours."); return false; } } },
    { part: "Your Area", title: "What's It Called?", box: false,
      body: () => '<label class="ed-field"><span class="ed-label">What\'s It Called?</span><input class="ed-input" data-name value="' + esc(S("PLACE")) + '" placeholder="Union County, or Liberty Public Library"><small class="ed-help">A town, county or organization. It shows in the search bar and on the welcome screen.</small></label>' + (making() === "web" ? "" : templatePicker()),
      wire: (m, redraw) => {
        setTimeout(() => m.querySelector("[data-name]").focus(), 30);
        m.querySelectorAll("[data-tpl]").forEach(b => b.addEventListener("click", () => { const nm = m.querySelector("[data-name]").value; useTemplate(b.dataset.tpl); redraw(); const n = document.querySelector(".ed-modal [data-name]"); if (n) n.value = nm; }));
      },
      next: m => { const v = m.querySelector("[data-name]").value.trim(); if (!v) { ED.toast("Type a name first."); return false; } if (v !== S("PLACE")) ED.setSite("PLACE", v, "name"); if (!S("TIME_ZONE")) ED.setSite("TIME_ZONE", Intl.DateTimeFormat().resolvedOptions().timeZone, "time zone"); } },

    { part: "Your Area", title: "Where Is It?",
      body: () => {
        // every kind of site can use its own map instead of streets: a floor plan, a drawing, a park or festival map
        const own = ownMap();
        const ownBox = '<div class="su-ownmap"><b>' + (own ? "Your Own Map Is in Place" : "Or Use Your Own Map") + "</b>" +
          (own ? "<p>Places go on it instead of on streets. To change it or add an upstairs floor later: the Map panel, Your Own Map Instead of Streets.</p>" + '<div class="ed-btnrow"><button type="button" class="ed-btn ed-small" data-ownoff>Use Streets Instead</button></div>'
            : "<p>A floor plan, a drawing, or a park, campus or festival map. It becomes the map instead of streets.</p>" +
              '<div class="ed-btnrow"><label class="ed-btn">Upload a Picture<input type="file" accept="image/*,.svg" data-own hidden></label><button type="button" class="ed-btn" data-create>Create Your Own</button></div>') + "</div>";
        if (own) return ownBox;
        const search = "<p>Search for your county, town or city. The map zooms to it and draws its outline.</p>" +
        '<div class="ed-pick-row"><input class="ed-input" data-q placeholder="Union County, Indiana" value="' + esc(picked ? "" : S("PLACE")) + '"><button type="button" class="ed-btn" data-find>Find</button></div><div class="ed-list su-res"></div>' +
        (picked || area ? '<p class="ed-alert good"><b>Got it' + (picked ? ": " + esc(short(picked)) : "") + ".</b> It's outlined on the map. Not the right one? Search again.</p>" : '<p class="ed-note">Can\'t find it? Skip this step and draw the outline later in the Map panel.</p>');
        return store.get("tut_purpose", "") === "venue" ? ownBox + search : search + ownBox;
      },
      wire: (m, redraw) => {
        const up = m.querySelector("[data-own]");
        if (up) up.addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; try { await ED.useOwnMap(f, ""); } catch (err) { ED.toast(err.message); return; } redraw(); fitOwn(); });
        const cr = m.querySelector("[data-create]");
        if (cr && ED.openDesigner) cr.addEventListener("click", () => ED.openDesigner(() => { openTutorial(at); setTimeout(fitOwn, 300); }, () => openTutorial(at)));
        const off = m.querySelector("[data-ownoff]");
        if (off) off.addEventListener("click", () => ED.confirm("Use streets instead?", "Your picture comes off the map (it stays in your files). Then search for your town or area.", "Use Streets", () => { ED.change("map.json", f => { f.data.backdrop = null; }, "streets again"); openTutorial(at); }));
        if (!m.querySelector("[data-find]")) return;
        const go = async () => {
          const res = m.querySelector(".su-res"); res.innerHTML = '<div class="ed-empty">Looking…</div>';
          try {
            const r = await fetch("https://nominatim.openstreetmap.org/search?format=geojson&polygon_geojson=1&limit=6&q=" + encodeURIComponent(m.querySelector("[data-q]").value.trim()));
            const hits = ((await r.json()).features || []).filter(f => /Polygon/.test(f.geometry.type));
            res.innerHTML = hits.length ? "" : '<div class="ed-empty">Nothing found. Try adding the state, like "Union County, Indiana".</div>';
            hits.forEach(f => { const b = ED.h("button", "ed-row", '<span class="ed-rt"><b>' + esc(short(f)) + "</b><small>" + esc(f.properties.type || "") + "</small></span>"); b.type = "button"; b.addEventListener("click", () => { picked = f; useArea(f); redraw(); fitBox(true); }); res.appendChild(b); });
          } catch (e) { res.innerHTML = '<div class="ed-empty">The search service couldn\'t be reached. Skip this for now and draw the outline later in the Map panel.</div>'; }
        };
        m.querySelector("[data-find]").addEventListener("click", go); m.querySelector("[data-q]").addEventListener("keydown", e => { if (e.key === "Enter") go(); });
      } },

    { only: "map", part: "Your Area", title: "Style the Outline", skip: () => ownMap() || (!outlineFeature() && !saved),
      body: () => {
        const f = outlineFeature(), p = (f && f.properties) || (saved && saved.properties) || {};
        const style = f ? (p["stroke-dasharray"] || "solid") : "none", w = +p["stroke-width"] || 4;
        return "<p>This line shows visitors where your area is. Pick how it looks.</p>" +
          '<span class="ed-label">Line Style</span>' + seg("data-ls", style, [["dotted", "Dotted"], ["dashed", "Dashed"], ["solid", "Solid"], ["none", "No Line"]]) +
          (f ? '<span class="ed-label">Line Color</span>' + swatches(p.stroke, "data-lc") + '<span class="ed-label">Line Width</span>' + seg("data-lw", w <= 2 ? "2" : w >= 6 ? "6" : "4", [["2", "Thin"], ["4", "Medium"], ["6", "Thick"]]) : "") +
          tip("Change it later in the Map panel, under Area Outline. You can also drag its points to fix it.");
      },
      wire: (m, redraw) => {
        m.querySelectorAll("[data-ls]").forEach(b => b.addEventListener("click", () => {
          const v = b.dataset.ls;
          if (v === "none") { const f = outlineFeature(); if (f) { saved = JSON.parse(JSON.stringify(f)); editMap(d => { d.outline = null; }, "no outline"); } }
          else { if (!outlineFeature() && saved) { const keep = saved; editMap(d => { d.outline = { type: "FeatureCollection", features: [keep] }; }, "outline back"); } if (outlineFeature()) styleOutline("stroke-dasharray", v === "solid" ? "" : v); }
          redraw();
        }));
        wireColors(m, "data-lc", c => { styleOutline("stroke", c); redraw(); });
        m.querySelectorAll("[data-lw]").forEach(b => b.addEventListener("click", () => { styleOutline("stroke-width", +b.dataset.lw); redraw(); }));
      } },

    { only: "map", part: "Your Area", title: "Where Visitors Can Go", box: true, fitTo: "box", skip: () => ownMap(),
      body: () => {
        const b = boundsNow(), size = S("TUT_AREA") || (b ? "own" : "none");
        return "<p>The <b style=\"color:#B91C1C\">red box</b> is the visitor area. It does two things:</p>" +
          '<ul class="tut-list"><li><b>Scrolling stops at the box</b>, so visitors can\'t wander off to another state.</li><li><b>Near Me only works inside it.</b> The visitor\'s own dot, distances to places, and tour You\'ve Arrived alerts. Outside, they see "You\'re outside the map area."</li></ul>' +
          (area ? '<span class="ed-label">How Much Room Around Your Area</span>' + seg("data-sz", size, [["snug", "Snug"], ["roomy", "Roomy"], ["wide", "Wide"]]) : "") +
          '<div class="ed-btnrow"><button type="button" class="ed-btn" data-own>' + (size === "own" ? "Draw It Again" : "Draw My Own Box") + '</button><button type="button" class="ed-btn" data-screen>Use What\'s on Screen</button><button type="button" class="ed-btn" data-none' + (b ? "" : ' aria-pressed="true"') + ">No Limit</button></div>" +
          tip("Change it later in the Map panel, under Allowed Area.");
      },
      wire: (m, redraw) => {
        m.querySelectorAll("[data-sz]").forEach(b => b.addEventListener("click", () => { setArea(b.dataset.sz); redraw(); fitBox(true); }));
        m.querySelector("[data-none]").addEventListener("click", () => { putSite({ BOUNDS_WEST: "", BOUNDS_SOUTH: "", BOUNDS_EAST: "", BOUNDS_NORTH: "", TUT_AREA: "" }, "no visitor limit"); redraw(); });
        m.querySelector("[data-screen]").addEventListener("click", () => { const bb = ED.map.getBounds(); putSite({ BOUNDS_WEST: bb.getWest().toFixed(5), BOUNDS_SOUTH: bb.getSouth().toFixed(5), BOUNDS_EAST: bb.getEast().toFixed(5), BOUNDS_NORTH: bb.getNorth().toFixed(5), TUT_AREA: "own" }, "visitor area"); redraw(); });
        m.querySelector("[data-own]").addEventListener("click", () => {
          let first = null; hideCard(true);
          ED.setMode({ title: "Tap one corner of the visitor area, then the opposite corner.", doneText: "Cancel", onDone: () => hideCard(false),
            onMapClick: ll => { if (!first) { first = ll; ED.toast("Now tap the opposite corner."); return; } ED.setMode(null); hideCard(false);
              putSite({ BOUNDS_WEST: Math.min(first[0], ll[0]).toFixed(5), BOUNDS_SOUTH: Math.min(first[1], ll[1]).toFixed(5), BOUNDS_EAST: Math.max(first[0], ll[0]).toFixed(5), BOUNDS_NORTH: Math.max(first[1], ll[1]).toFixed(5), TUT_AREA: "own" }, "visitor area"); redraw(); } });
        });
      } },

    { only: "site", part: "Your Area", title: "Pick a Style", box: false, wide: true,
      body: () => "<p>A style sets the website's colors, lettering, header and corners together" + (making() === "both" ? ", and the map takes its main color" : "") + ". Pick one now; any part of it can be changed later in the Website panel, under Look and Colors.</p>" + '<div class="tut-styles"></div>',
      wire: (m, redraw) => {
        const W2 = ED.website; if (!W2) return;
        const purpose = W2.purposeOf(store.get("tut_purpose", "")), pk = store.get("tut_pack", null) || W2.PURPOSES[purpose].pack;
        W2.stylePicker(m.querySelector(".tut-styles"), pk, k => { store.set("tut_pack", k); redraw(); }, purpose);
      },
      next: () => {
        const W2 = ED.website; if (!W2) return;
        const purpose = W2.purposeOf(store.get("tut_purpose", "")), pk = store.get("tut_pack", null) || W2.PURPOSES[purpose].pack;
        if (!W2.has()) W2.start(purpose, pk);
        const P = W2.PACKS[pk], sc = window.ETSLooks.SCHEMES[P[1]];
        if (making() === "both" && sc) ED.setSite("BAR_COLOR", sc[1].toUpperCase(), "theme color");
      } },

    { only: "maponly", part: "Your Area", title: "Pick a Theme Color", box: false,
      body: () => "<p>One color ties the map together. It's used for:</p>" +
        '<ul class="tut-list"><li>The <b>buttons</b>, and the <b>filter chips</b> when they\'re picked</li><li>The <b>small words above the search box</b> and the badge</li><li><b>Links and highlights</b> on place cards</li><li><b>Tour buttons</b>, the <b>passport ring</b> and the welcome screen</li><li>Lines and outlines that don\'t have their own color</li></ul>' +
        swatches(S("BAR_COLOR"), "data-c") + '<div class="tut-chips" style="--a:' + hex(S("BAR_COLOR")) + '"><span class="on">All</span><span>History</span><span class="btn">Start Tour</span></div>' +
        tip("Night Mode gets a lighter version automatically. Your categories keep their own colors.") +
        (outlineFeature() && (outlineFeature().properties || {}).stroke !== S("BAR_COLOR") ? '<div class="ed-btnrow"><button type="button" class="ed-btn" data-match>Make the Outline Match</button></div>' : ""),
      wire: (m, redraw) => {
        wireColors(m, "data-c", c => { ED.setSite("BAR_COLOR", c, "theme color"); redraw(); });
        const mt = m.querySelector("[data-match]"); if (mt) mt.addEventListener("click", () => { styleOutline("stroke", S("BAR_COLOR")); redraw(); });
      } },

    { only: "map", part: "Your First Place", title: "Add Your First Place",
      body: () => {
        const p = place();
        return "<p>A <b>place</b> is anything with a spot on the map: " + (ownMap() ? "a booth, a room, a machine, a display, a stage." : "a building, a grave, a business, a historical marker.") + " Visitors tap it and a card slides up with its words, photos and audio.</p>" +
          (p ? '<label class="ed-field"><span class="ed-label">Its Name</span><input class="ed-input" data-pname value="' + esc(p.NAME === "New Place" ? "" : p.NAME) + '" placeholder="Old Courthouse"></label>' +
            '<label class="ed-field"><span class="ed-label">A Few Words (Optional)</span><textarea class="ed-input" rows="3" data-ptext placeholder="Built in 1890…">' + esc(p.TEXT || "") + '</textarea><small class="ed-help">Photos, audio, links and more go in its panel later.</small></label>' +
            '<div class="ed-btnrow"><button type="button" class="ed-btn" data-tap>Move It</button></div>'
            : '<div class="ed-btnrow"><button type="button" class="ed-btn ed-primary" data-tap>Tap the Map Where It Is</button></div>' + (ED.data.items.length ? '<p class="ed-note">You already have places, so you can also skip this.</p>' : ""));
      },
      wire: (m, redraw) => {
        m.querySelector("[data-tap]").addEventListener("click", () => {
          hideCard(true); if (ownMap() && ED.fitPlan) ED.fitPlan(false); else if (area) fit(area, false);
          ED.setMode({ title: "Tap the map where your place is.", text: "Zoom in first if you want to be exact.", doneText: "Cancel", onDone: () => hideCard(false),
            onMapClick: ll => {
              ED.setMode(null); hideCard(false);
              const p = place();
              if (p) ED.change("items.csv", () => { p.LAT = ll[1].toFixed(6); p.LONG = ll[0].toFixed(6); }, "moved " + p.NAME);
              else {
                const id = ED.newId("PL"); placeId = id; store.set("tut_place", id);
                ED.change("items.csv", f => f.rows.push(Object.assign(Object.fromEntries(f.cols.map(c => [c, ""])), { ID: id, KIND: "place", NAME: "New Place", LAT: ll[1].toFixed(6), LONG: ll[0].toFixed(6), CATEGORY: catCode || "" })), "added the first place");
              }
              redraw(); setTimeout(() => { const n = document.querySelector(".ed-modal [data-pname]"); if (n) n.focus(); }, 40);
            } });
        });
      },
      next: m => {
        const p = place();
        if (!p) { if (ED.data.items.length) return; ED.toast("Tap the map to add a place first, or skip it."); return false; }
        const n = m.querySelector("[data-pname]").value.trim() || "New Place", t = m.querySelector("[data-ptext]").value.trim();
        if (n !== p.NAME || t !== (p.TEXT || "")) ED.change("items.csv", () => { p.NAME = n; p.TEXT = t; }, "named " + n);
      }, skippable: true },

    { only: "map", part: "Your First Place", title: "Give It a Category", box: false,
      body: () => {
        const c = cat(), others = [...ED.data.cats.values()].filter(x => x !== c);
        return "<p>A <b>category</b> is a kind of place: Churches, Cemeteries, Food, Schools. Visitors see each one as a <b>filter chip</b> at the top and in the <b>legend</b>.</p>" +
          '<div class="ed-alert good"><b>The look belongs to the category.</b> Its color, shape, icon or pattern go on every place in it, so set it once and every new church looks like a church. Want one place to stand out? Each place can have its own icon, color and shape in its panel, which beats the category\'s.</div>' +
          '<label class="ed-field"><span class="ed-label">Category Name</span><input class="ed-input" data-cname value="' + esc(c ? c.LABEL : "") + '" placeholder="History"></label>' +
          '<div class="tut-sugg">' + ["History", "Churches", "Cemeteries", "Schools", "Food", "Shops", "Parks"].map(s => '<button type="button" class="ed-btn ed-small" data-sugg="' + s + '">' + s + "</button>").join("") + "</div>" +
          (others.length ? '<span class="ed-label">Or Use One You Have</span><div class="tut-sugg">' + others.map(x => '<button type="button" class="ed-btn ed-small" data-use="' + esc(x.CODE) + '"><span class="tut-dot" style="background:' + hex(x.COLOR) + '"></span>' + esc(x.LABEL) + "</button>").join("") + "</div>" : "") +
          '<span class="ed-label">Its Color</span>' + swatches(c ? c.COLOR : "", "data-cc") + (c ? preview() : "");
      },
      wire: (m, redraw) => {
        const ensure = () => {
          const label = m.querySelector("[data-cname]").value.trim(); if (!label) return null;
          let c = cat();
          if (c) { if (c.LABEL !== label) setCat("LABEL", label, "category name"); return c; }
          let code = label.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6) || "CAT";
          while (ED.data.cats.has(code)) code = code.slice(0, 5) + Math.floor(Math.random() * 9);
          ED.change("categories.csv", f => f.rows.push(Object.assign(Object.fromEntries(f.cols.map(x => [x, ""])), { CODE: code, LABEL: label, COLOR: COLORS[(f.rows.length + 1) % COLORS.length], SHAPE: "circle", ICON: "generic" })), "new category " + label);
          catCode = code; store.set("tut_cat", code); assign(); return cat();
        };
        m.querySelectorAll("[data-sugg]").forEach(b => b.addEventListener("click", () => { m.querySelector("[data-cname]").value = b.dataset.sugg; ensure(); redraw(); }));
        m.querySelectorAll("[data-use]").forEach(b => b.addEventListener("click", () => { catCode = b.dataset.use; store.set("tut_cat", catCode); assign(); redraw(); }));
        m.querySelector("[data-cname]").addEventListener("change", () => { ensure(); redraw(); });
        wireColors(m, "data-cc", col => { if (!ensure()) { ED.toast("Name the category first."); return; } setCat("COLOR", col, "category color"); redraw(); });
        m._ensure = ensure;
      },
      next: m => { const c = m._ensure(); if (!c) { ED.toast("Name a category, or pick a suggestion."); return false; } assign(); } },

    { only: "map", part: "Your First Place", title: "Pick a Marker Shape", box: false, skip: () => !cat(),
      body: () => {
        const c = cat(), drawn = Object.keys((ED.data.icons && ED.data.icons.shapes) || {});
        return "<p>The <b>shape</b> is the outline of the marker. It belongs to the category too, so every <b>" + esc(c.LABEL) + "</b> place gets it.</p>" +
          '<div class="tut-shapes">' + Object.keys(SHAPES).concat(drawn).map(s => '<button type="button" data-sh="' + esc(s) + '"' + ((c.SHAPE || "circle") === s ? ' aria-pressed="true"' : "") + ' title="' + esc(shapeName(s)) + '">' + markerHtml({ color: c.COLOR, shape: s }, 34) + "<small>" + esc(shapeName(s)) + "</small></button>").join("") + "</div>" +
          tip("Want a shape that isn't here? Draw your own in <b>Tools → Marker Shapes</b> by tapping its corners.") + preview();
      },
      wire: (m, redraw) => m.querySelectorAll("[data-sh]").forEach(b => b.addEventListener("click", () => { setCat("SHAPE", b.dataset.sh, "category shape"); redraw(); })) },

    { only: "map", part: "Your First Place", title: "Icon, Pattern or Plain Color", box: false, skip: () => !cat(),
      body: () => {
        const c = cat(), icons = Object.keys((ED.data.icons && ED.data.icons.icons) || {});
        const tab = lookTab || (PATTERNS.includes(c.FILL) ? (c.FILL === "solid" ? "plain" : "pattern") : "icon");
        let pane = "";
        if (tab === "icon") pane = icons.length ? '<div class="ed-iconpick">' + icons.map(k => '<button type="button" class="ed-ic' + (c.ICON === k && !c.FILL ? " on" : "") + '" data-icon="' + esc(k) + '" title="' + esc(ED.data.icons.icons[k].label || k) + '"><img src="' + ED.iconUrl(k, 36) + '" alt=""></button>').join("") + "</div>" : '<p class="ed-note">There are no icons yet. Make some in Tools → Icons.</p>';
        if (tab === "pattern") pane = '<div class="tut-shapes">' + PATTERNS.filter(p => p !== "solid").map(p => '<button type="button" data-pat="' + p + '"' + (c.FILL === p ? ' aria-pressed="true"' : "") + ">" + markerHtml({ color: c.COLOR, shape: c.SHAPE, fill: p, fill1: c.FILL_COLOR, fill2: c.FILL_COLOR2 }, 34) + "<small>" + cap(p) + "</small></button>").join("") + "</div>" +
          '<div class="ed-grid2"><label class="ed-field"><span class="ed-label">Background</span><input type="color" data-f1 value="' + hex(c.FILL_COLOR || mixWhite(c.COLOR, 0.78)) + '"></label><label class="ed-field"><span class="ed-label">Pattern</span><input type="color" data-f2 value="' + hex(c.FILL_COLOR2 || c.COLOR) + '"></label></div>';
        if (tab === "plain") pane = '<div class="ed-btnrow"><button type="button" class="ed-btn' + (c.FILL === "solid" ? " ed-primary" : "") + '" data-plain>Use the Plain Color</button></div>';
        return "<p>What goes <b>inside</b> the marker. Pick a picture icon, a pattern, or just the color. This belongs to the category as well.</p>" +
          seg("data-tab", tab, [["icon", "Icon"], ["pattern", "Pattern"], ["plain", "Plain Color"]]) + pane +
          tip("<b>Your own icons:</b> draw them in <b>Tools → Icons</b> with circles, rounded rectangles and lines, or bring in an SVG file. <b>Photos:</b> when a place has a photo, the photo can be its marker instead (Look → Feature Switches → Photos as Markers).") + preview();
      },
      wire: (m, redraw) => {
        m.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => { lookTab = b.dataset.tab; redraw(); }));
        m.querySelectorAll("[data-icon]").forEach(b => b.addEventListener("click", () => { ED.change("categories.csv", () => { const c = cat(); c.ICON = b.dataset.icon; c.FILL = ""; }, "category icon"); redraw(); }));
        m.querySelectorAll("[data-pat]").forEach(b => b.addEventListener("click", () => { setCat("FILL", b.dataset.pat, "category pattern"); redraw(); }));
        const f1 = m.querySelector("[data-f1]"), f2 = m.querySelector("[data-f2]"), pl = m.querySelector("[data-plain]");
        if (f1) f1.addEventListener("change", e => { setCat("FILL_COLOR", e.target.value.toUpperCase(), "pattern colors"); redraw(); });
        if (f2) f2.addEventListener("change", e => { setCat("FILL_COLOR2", e.target.value.toUpperCase(), "pattern colors"); redraw(); });
        if (pl) pl.addEventListener("click", () => { ED.change("categories.csv", () => { const c = cat(); c.FILL = "solid"; c.FILL_COLOR = c.COLOR; }, "plain color"); redraw(); });
      } },

    { only: "map", part: "Your First Place", title: "Groups: Places Inside Places", box: false,
      body: () => "<p>A <b>group</b> is one marker that holds other places. Good for:</p>" +
        '<ul class="tut-list"><li><b>Downtown</b>, with its shops and buildings inside</li><li>A <b>cemetery</b>, with notable graves inside</li><li>A <b>campus, park or fairground</b>, with its buildings and spots</li></ul>' +
        "<p>Visitors see one marker until they tap it. Then the places inside spread out, joined by thin lines, and the card lists them all.</p>" +
        "<p><b>To make one:</b> open a place, press <b>Make This a Group</b>, then tap the places that belong in it, or <b>Draw a Box</b> around them all at once.</p>" +
        '<div class="ed-btnrow"><button type="button" class="ed-btn" data-show="group">Show Me How</button></div>',
      wire: m => m.querySelectorAll("[data-show]").forEach(b => b.addEventListener("click", () => showMe(b.dataset.show))) },

    { only: "map", part: "Everything Else", title: "What Else You Can Add", box: false, wide: true,
      body: () => "<p>Here's everything else the map can hold. Press <b>Show Me</b> and it points at the button. You can come back here with <b>Help</b>.</p>" +
        '<div class="tut-cards">' + MAKE.map(k => '<div class="tut-card"><b>' + esc(T[k].title) + "</b><p>" + esc(T[k].text) + '</p><button type="button" class="ed-btn ed-small" data-show="' + k + '">Show Me</button></div>').join("") + "</div>",
      wire: m => m.querySelectorAll("[data-show]").forEach(b => b.addEventListener("click", () => showMe(b.dataset.show))) },

    { only: "map", part: "Passport and Happenings", title: "The Passport Game", box: false,
      body: () => {
        const on = ED.yes(S("PASSPORT"));
        return "<p>The <b>Passport</b> turns the map into a game, mostly for families and school groups. It's <b>off</b> unless you switch it on.</p>" +
          '<ul class="tut-list"><li><b>Stamps:</b> visitors collect a stamp for each place they find. You choose how: opening its card, scanning a QR sign there, or walking up to it with Near Me.</li>' +
          "<li><b>Achievements:</b> tasks that earn stars, like \"Visit three churches\" or \"Finish the Downtown Walk.\"</li>" +
          "<li><b>Ranks:</b> titles visitors earn as stamps and stars add up, like Explorer, then Historian.</li>" +
          "<li><b>Prizes:</b> a reward code appears when a goal is reached. Visitors show it at your desk for a sticker or a pie.</li></ul>" +
          '<label class="ed-toggle"><input type="checkbox" data-pp' + (on ? " checked" : "") + '><span class="ed-switch"></span><span class="ed-tl"><b>Passport Switched On</b><small>Off: no passport button, and visitors don\'t download any of it.</small></span></label>' +
          (on ? '<label class="ed-toggle"><input type="checkbox" data-rk' + (ED.yes(S("PASSPORT_RANKS"), true) ? " checked" : "") + '><span class="ed-switch"></span><span class="ed-tl"><b>Ranks and Stars</b></span></label>' +
            '<label class="ed-toggle"><input type="checkbox" data-pz' + (ED.yes(S("PRIZES"), true) ? " checked" : "") + '><span class="ed-switch"></span><span class="ed-tl"><b>Prizes</b></span></label>' : "") +
          '<div class="ed-btnrow"><button type="button" class="ed-btn" data-show="passport">Show Me the Passport Panel</button></div>';
      },
      wire: (m, redraw) => {
        m.querySelector("[data-pp]").addEventListener("change", e => { ED.setSite("PASSPORT", e.target.checked ? "yes" : "no", "passport"); redraw(); });
        const rk = m.querySelector("[data-rk]"), pz = m.querySelector("[data-pz]");
        if (rk) rk.addEventListener("change", e => ED.setSite("PASSPORT_RANKS", e.target.checked ? "yes" : "no", "ranks"));
        if (pz) pz.addEventListener("change", e => ED.setSite("PRIZES", e.target.checked ? "yes" : "no", "prizes"));
        m.querySelectorAll("[data-show]").forEach(b => b.addEventListener("click", () => showMe(b.dataset.show)));
      } },

    { only: "map", part: "Passport and Happenings", title: "Happenings: Events With Dates", box: false,
      body: () => "<p>A <b>happening</b> is anything with a date: a festival, a ghost walk, a museum's open hours, a cemetery cleanup.</p>" +
        '<ul class="tut-list"><li>While it\'s on, a <b>Now</b> chip appears at the top. A few days before, it says <b>Soon</b>.</li><li>Its places <b>light up</b> on the map, and it can start a tour.</li><li>Visitors get a <b>calendar</b> of what\'s coming.</li><li>A big event can get <b>its own map</b>, with its own places and look, that goes away when it\'s over.</li></ul>' +
        "<p>There's nothing to switch off: with no happenings, visitors never see any of it.</p>" +
        '<div class="ed-btnrow"><button type="button" class="ed-btn" data-show="happening">Show Me How</button></div>',
      wire: m => m.querySelectorAll("[data-show]").forEach(b => b.addEventListener("click", () => showMe(b.dataset.show))) },

    { part: "Finish", title: "You're Set", box: false,
      body: () => (making() === "web" ? "<p>Your website is started, with the usual blocks for " + esc(((ED.website && ED.website.PURPOSES[ED.website.purposeOf(store.get("tut_purpose", ""))]) || { name: "" }).name) + " sites. In the <b>Website</b> panel, click any words in the preview to change them, drag blocks to move them, and add photos.</p>" :
        making() === "both" ? "<p>Your map is started, and so is your website. Open the <b>Website</b> panel any time to change its words, photos and blocks.</p>" : "") +
        "<p>Three buttons at the top matter most:</p>" +
        '<ul class="tut-list"><li><b>Preview</b> shows the map the way visitors will see it.</li><li><b>Undo</b> takes back the last change.</li><li><b>Publish</b> puts it on the website. <b>Until you publish, nothing you did here is live.</b> Your work is kept in this browser in the meantime.</li></ul>' +
        "<p>Stuck later? Press <b>Help</b> at the top. It has every part of this tutorial and a Show Me for every button.</p>" +
        '<div class="ed-btnrow"><button type="button" class="ed-btn" data-pv>Preview My Map</button></div>',
      wire: m => {
        m.querySelector("[data-pv]").addEventListener("click", () => { if (making() === "web") { closeTutorial("done"); ED.show("website"); } else document.getElementById("edPreview").click(); });
        if (making() === "web") m.querySelector("[data-pv]").textContent = "Open the Website Panel";
        else if (making() === "both") { const b = document.createElement("button"); b.type = "button"; b.className = "ed-btn"; b.textContent = "Open the Website Panel"; b.addEventListener("click", () => { closeTutorial("done"); ED.show("website"); }); m.querySelector("[data-pv]").after(b); }
      } }
  ];
  // the steps for what's being made: a website alone skips the map's steps, and only a map alone gets the plain theme color step
  const need = st => !st.only || (st.only === "map" ? making() !== "web" : st.only === "site" ? making() !== "map" : making() === "map");
  const parts = () => [...new Set(STEPS.filter(need).map(st => st.part))];
  const PARTS = [...new Set(STEPS.map(s => s.part))];
  function assign() { const p = place(); if (p && catCode && p.CATEGORY !== catCode) ED.change("items.csv", () => { p.CATEGORY = catCode; }, "category"); }

  /* ---------- the card ---------- */
  let closeCard = null;
  function hideCard(on) { const b = document.getElementById("edModal"); if (b) b.classList.toggle("tut-hidden", !!on); }
  function draw(animateFit) {
    const s = STEPS[at], P2 = parts(), partNo = P2.indexOf(s.part), inPart = STEPS.filter(x => x.part === s.part && need(x)), k = inPart.indexOf(s), ok = STEPS.filter(need), pos = ok.indexOf(s);
    const head = '<div class="tut-head"><span class="tut-part">Part ' + (partNo + 1) + " of " + P2.length + " · " + esc(s.part) + '</span><div class="tut-bar"><span style="width:' + Math.round((pos + 1) / ok.length * 100) + '%"></span></div></div>';
    const foot = '<div class="ed-btnrow end tut-foot"><button type="button" class="ed-btn tut-later" data-later>' + (at === STEPS.length - 1 ? "Close" : "Not Now") + "</button><span class=\"ed-grow\"></span>" +
      (at ? '<button type="button" class="ed-btn" data-back>Back</button>' : "") + (s.skippable || s.title === "Where Is It?" ? '<button type="button" class="ed-btn" data-skip>Skip This</button>' : "") +
      '<button type="button" class="ed-btn ed-primary" data-next>' + (at === STEPS.length - 1 ? "Finish" : "Next") + "</button></div>";
    if (closeCard) closeCard();
    if (ED.rerender) ED.rerender();           // keep the panel behind (places, categories) up to date
    closeCard = ED.modal(head + "<h2>" + esc(s.title) + "</h2>" + '<small class="tut-count">Step ' + (k + 1) + " of " + inPart.length + "</small>" + s.body() + foot, (m, close) => {
      m.classList.add("tut-card-box"); if (s.wide) m.classList.add("tut-wide");
      const redraw = () => draw(false);
      s.wire && s.wire(m, redraw);
      m.querySelector(".ed-x").addEventListener("click", () => closeTutorial(false), { once: true });
      m.querySelector("[data-later]").addEventListener("click", () => closeTutorial(at === STEPS.length - 1 ? "done" : false));
      const back = m.querySelector("[data-back]"); if (back) back.addEventListener("click", () => go(-1));
      const skip = m.querySelector("[data-skip]"); if (skip) skip.addEventListener("click", () => go(1));
      m.querySelector("[data-next]").addEventListener("click", () => {
        if (s.next && s.next(m) === false) return;
        if (at === STEPS.length - 1) { closeTutorial("done"); ED.toast("All set. Press Help at the top any time.", 5000); return; }
        go(1);
      });
    });
    const back = document.getElementById("edModal");
    back.classList.add("su-peek", "tut-on"); document.body.classList.add("tut-running");
    showBox();
    if (ownMap() && ED.fitPlan) ED.fitPlan(animateFit); else if (s.fitTo === "box") fitBox(animateFit); else if (area) fit(area, animateFit);
  }
  function go(d) {
    let n = at + d;
    while (n > 0 && n < STEPS.length - 1 && (!need(STEPS[n]) || (STEPS[n].skip && STEPS[n].skip()))) n += d;
    at = Math.max(0, Math.min(STEPS.length - 1, n)); store.set("tut_at", at);
    draw(true);
  }
  function openTutorial(step) {
    restoreArea();
    placeId = store.get("tut_place", null); if (placeId && !ED.data.byId.get(placeId)) placeId = null;
    catCode = store.get("tut_cat", null); if (catCode && !ED.data.cats.get(catCode)) catCode = null;
    if (!catCode && place() && place().CATEGORY && ED.data.cats.get(place().CATEGORY)) catCode = place().CATEGORY;
    if (!placeId && !ED.data.items.length) placeId = null;
    lookTab = null; open_ = true;
    ED.closeInspector && ED.closeInspector();
    at = Math.max(0, Math.min(STEPS.length - 1, step || 0));
    while (at > 0 && (!need(STEPS[at]) || (STEPS[at].skip && STEPS[at].skip()))) at--;
    store.set("tut_at", at);
    draw(true);
  }
  function closeTutorial(how) {
    open_ = false; showBox();
    if (closeCard) { closeCard(); closeCard = null; }
    const b = document.getElementById("edModal"); b.classList.remove("su-peek", "tut-on", "tut-hidden"); document.body.classList.remove("tut-running");
    if (how === "done") { store.set("setup_done", 1); ["tut_at", "tut_place", "tut_cat", "tut_make", "tut_purpose", "tut_pack"].forEach(k => store.set(k, null)); }
    else if (how === false) { try { sessionStorage.setItem(ED.key("tut_later"), "1"); } catch (e) { /* fine */ } }
    ED.rerender && ED.rerender();
  }
  ED.runSetup = () => openTutorial(0);
  ED.tutorial = { open: openTutorial, close: closeTutorial, steps: STEPS, parts: PARTS, at: () => at, isOpen: () => open_ };

  /* ---------- Help: the tutorial's parts, and Show Me for everything ---------- */
  function openHelp() {
    const partBtns = PARTS.map((p, i) => '<button type="button" class="ed-btn" data-part="' + i + '">' + (i + 1) + ". " + esc(p) + "</button>").join("");
    const keys = ["place", "category", "group", "story", "photospot", "tour", "trail", "line", "happening", "oldmap", "interior", "icons", "shapes", "passport", "look", "area", "outline", "preview", "undo", "publish"];
    ED.modal("<h2>Help</h2><p>Take the tutorial again, jump to one part of it, or pick a topic and press Show Me.</p>" +
      '<div class="ed-btnrow"><button type="button" class="ed-btn ed-primary" data-start>Start the Tutorial From the Beginning</button></div><div class="ed-btnrow tut-parts">' + partBtns + "</div>" +
      '<input class="ed-input" data-hq placeholder="Search the topics: tour, photo, passport…"><div class="tut-cards help">' + keys.map(k => '<div class="tut-card" data-k="' + k + '"><b>' + esc(T[k].title) + "</b><p>" + esc(T[k].text) + '</p><button type="button" class="ed-btn ed-small" data-show="' + k + '">Show Me</button></div>').join("") + "</div>" +
      "<h3>Words Used Here</h3><dl class=\"tut-gloss\">" + GLOSSARY.map(([w, d]) => "<dt>" + esc(w) + "</dt><dd>" + esc(d) + "</dd>").join("") + "</dl>" +
      '<p class="ed-note ed-version">Program version ' + ED.VERSION + '. After Update the Program, reload with Ctrl+Shift+R; this number changes when the update took.</p>' +
      '<h3>Your Unpublished Work</h3><p class="ed-note">It\'s saved in this browser as you go, with a backup every few minutes.</p><div class="ed-btnrow"><button type="button" class="ed-btn" data-recover>Recover Earlier Work…</button></div>' +
      '<h3>Settings</h3><label class="ed-toggle"><input type="checkbox" data-adv' + (ED.advanced() ? " checked" : "") + '><span class="ed-switch"></span><span class="ed-tl"><b>Advanced Settings</b><small>Off (Basic): fonts, wording, button layout, embed code and other less-used settings are tucked away. Anything a place already uses still shows.</small></span></label>' +
      '<label class="ed-toggle"><input type="checkbox" data-gs' + (store.get("gs_hidden", 0) ? "" : " checked") + '><span class="ed-switch"></span><span class="ed-tl"><b>Getting Started List</b><small>The checklist in the corner of the map.</small></span></label>' +
      '<p class="ed-note">The full guide is GUIDE.md in the site\'s files.</p>', (m, close) => {
      m.querySelector("[data-adv]").addEventListener("change", e => ED.setAdvanced(e.target.checked));
      m.querySelector("[data-recover]").addEventListener("click", () => { close(); ED.openRecover(); });
      m.querySelector("[data-gs]").addEventListener("change", e => { store.set("gs_hidden", e.target.checked ? null : 1); store.set("gs_collapsed", null); checklist(); });
      m.querySelector("[data-start]").addEventListener("click", () => { close(); openTutorial(0); });
      m.querySelectorAll("[data-part]").forEach(b => b.addEventListener("click", () => { close(); openTutorial(STEPS.findIndex(s => s.part === PARTS[+b.dataset.part])); }));
      m.querySelectorAll("[data-show]").forEach(b => b.addEventListener("click", () => { close(); showMe(b.dataset.show); }));
      m.querySelector("[data-hq]").addEventListener("input", e => { const q = e.target.value.trim().toLowerCase(); m.querySelectorAll(".tut-card").forEach(c => { c.hidden = !!q && !c.textContent.toLowerCase().includes(q); }); });
    }, { wide: true });
  }
  ED.openHelp = openHelp;
  const GLOSSARY = [
    ["Place", "Anything with a spot on the map: a building, a grave, a business, a marker."],
    ["Category", "A kind of place, like Churches. A filter chip for visitors, and it holds the marker's look."],
    ["Group", "One marker that holds other places, like Downtown or a cemetery. It opens when tapped."],
    ["Story", "A piece of history, with or without one spot. Stories can be told in order as a series."],
    ["Photo Spot", "A place to stand and take a picture, or a then-and-now view."],
    ["Tour", "Stops in order that visitors go through one by one, with directions and arrival alerts."],
    ["Trail", "A path visitors can follow on their own. No stops needed."],
    ["Line", "Just a line on the map, like an old railroad or a vanished road."],
    ["Happening", "Anything with a date: a festival, a walk, open hours."],
    ["Interior", "A floor plan inside a building, opened with Step Inside."],
    ["Old Map", "A scanned map laid over today's map, with a then-and-now slider."],
    ["Passport", "The optional game: stamps for places, stars for tasks, ranks and prizes."],
    ["Visitor Area", "The red box visitors can't scroll out of. Near Me only works inside it."],
    ["Outline", "The line around your town or county."],
    ["Publish", "Puts your changes on the website. Until then they're only in this browser."]
  ];

  /* ---------- Getting Started: a checklist in the corner of the map that stays until it's done ---------- */
  const GS = [
    ["name", "Name Your Map", () => !!S("PLACE")],
    ["outline", "Outline Your Area", () => !!(ED.data.map && ED.data.map.outline) || !!boundsNow()],
    ["place", "Add 5 Places", () => placesOnMap() >= 5, () => Math.min(5, placesOnMap()) + " of 5"],
    ["photo", "Add a Photo", () => ED.data.media.some(x => !/audio|video/i.test(x.KIND || ""))],
    ["about", "Write the About Text", () => /\S/.test(S("EVENT_TEXT")) && !/^Tap a place\. Its card slides up/.test(S("EVENT_TEXT"))],
    ["preview", "Preview It", () => !!store.get("did_preview", 0)],
    ["publish", "Publish", () => !!store.get("did_publish", 0)]
  ];
  const placesOnMap = () => ED.data.items.filter(i => isFinite(parseFloat(i.LAT)) && isFinite(parseFloat(i.LONG))).length;
  function checklist() {
    let box = document.getElementById("edGS");
    const off = ED.SAMPLE || ED.EVENT || store.get("gs_hidden", 0);
    if (off) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement("div"); box.id = "edGS"; box.className = "ed-gs"; document.querySelector(".ed-mapwrap").appendChild(box); }
    const done = GS.filter(g => g[2]()).length, collapsed = !!store.get("gs_collapsed", 0), all = done === GS.length;
    const key = done + "|" + collapsed + "|" + GS.map(g => g[3] ? g[3]() : "").join();
    if (box.dataset.k === key) return; box.dataset.k = key;
    box.classList.toggle("collapsed", collapsed);
    box.innerHTML = '<button type="button" class="ed-gs-head" aria-expanded="' + !collapsed + '"><b>' + (all ? "All Done" : "Getting Started") + '</b><span class="ed-gs-n">' + done + " of " + GS.length + '</span><span class="ed-gs-ch">' + (collapsed ? "▸" : "▾") + "</span></button>" +
      '<div class="ed-gs-bar"><span style="width:' + Math.round(done / GS.length * 100) + '%"></span></div>' +
      (collapsed ? "" : '<ul class="ed-gs-list">' + GS.map(([k, label, ok, sub]) => { const d = ok(); return '<li class="' + (d ? "done" : "") + '"><span class="ed-gs-tick" aria-hidden="true">' + (d ? "✓" : "") + "</span><span>" + esc(label) + (sub && !d ? " <small>(" + esc(sub()) + ")</small>" : "") + "</span>" + (d ? "" : '<button type="button" class="ed-btn ed-small" data-gs="' + k + '">Show Me</button>') + "</li>"; }).join("") + "</ul>" +
        (all ? '<p class="ed-gs-done">Your map is ready to share.</p>' : "") + '<button type="button" class="ed-gs-hide">Hide This List</button>');
    box.querySelector(".ed-gs-head").addEventListener("click", () => { store.set("gs_collapsed", collapsed ? null : 1); checklist(); });
    box.querySelectorAll("[data-gs]").forEach(b => b.addEventListener("click", () => showMe(b.dataset.gs)));
    const hide = box.querySelector(".ed-gs-hide"); if (hide) hide.addEventListener("click", () => { store.set("gs_hidden", 1); checklist(); ED.toast("Hidden. Bring it back from Help.", 4000); });
  }
  ED.checklist = checklist;

  /* ---------- start-up: the Help button, and the tutorial on a completely empty map ---------- */
  const wait = setInterval(() => {
    if (!ED.ready) return; clearInterval(wait);
    const hb = document.getElementById("edHelp"); if (hb) hb.addEventListener("click", openHelp);
    checklist(); ED.onChange(checklist); addEventListener("focus", checklist); setInterval(checklist, 3000);
    if (ED.SAMPLE || ED.EVENT) return;
    const D = ED.data;
    const empty = !D.items.length && !D.cats.size && !((D.routes && D.routes.features) || []).length && !D.happenings.length && !(D.map && D.map.outline);
    if ((ED.Q && ED.Q.get("panel") === "website") || (D.website && D.website.text)) return;     // working on the website: the map can wait
    const midway = store.get("tut_at", null) != null && !store.get("setup_done", 0);
    let later = false; try { later = !!sessionStorage.getItem(ED.key("tut_later")); } catch (e) { /* fine */ }
    if (later) return;
    // completely empty: always offer the tutorial again (picking up where it was left, if it was started)
    if (empty) { store.set("setup_done", null); openTutorial(midway ? store.get("tut_at", 0) : 0); }
  }, 200);
})();
