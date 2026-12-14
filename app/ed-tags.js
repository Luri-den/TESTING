/* ETS Community Map: ed-tags.js. Search Tags: labels that help visitors find things, like Tools, Furniture or
   Underground Railroad. A place has one category but as many tags as it needs.

   Where they live:
     items.csv  TAGS column: the tag codes, separated by |      (furniture|tools|antiques)
     tags.csv   one row per tag: CODE, LABEL, GROUP              (the names visitors see, and the heading each sits under)
   The starter suggestions below are built into the editor, not the data. A suggestion joins tags.csv the first
   time it's used, so a blank map stays blank and Start Over never loses them. */
(function () {
  "use strict";
  const ED = window.ETSEditor, { esc, ui, h } = ED;

  /* ---------- the starter suggestions ---------- */
  const STARTER = [
    { id: "yardsale", name: "Yard Sale", groups: [
      ["Clothing and Shoes", ["Infant Clothing", "Children's Clothing", "Adult Clothing", "Adult Plus Size Clothing", "Shoes"]],
      ["Kids and Baby", ["Toys and Puzzles", "Baby Gear"]],
      ["Games and Media", ["Video Games and Consoles", "Board Games", "Books", "Music (Vinyl, Tape, CD)", "Movies (VHS, DVD)"]],
      ["Home", ["Furniture", "Appliances", "Kitchen and Housewares", "Home Decor", "Seasonal and Holiday"]],
      ["Outdoors and Garage", ["Tools and Equipment", "Sports Equipment", "Hunting and Fishing", "Lawn and Garden", "Automotive"]],
      ["Other Finds", ["Antiques and Collectibles", "Crafts and Craft Supplies", "Electronics", "Jewelry", "Bake Sale", "Multi-Family Sale"]]
    ] },
    { id: "history", name: "History", groups: [
      ["Place Type", ["House", "Church", "School", "Cemetery", "Courthouse", "Government Building", "Store", "Factory or Mill", "Bank", "Hotel, Inn or Tavern", "Depot or Railroad", "Bridge", "Canal", "Farm or Barn", "Lodge or Fraternal Hall", "Post Office", "Hospital", "Theater", "Park", "Monument", "Ghost Town"]],
      ["Era", ["Pioneer Era (Before 1840)", "Canal Era", "Civil War Era", "Late 1800s", "Early 1900s", "Mid-Century", "Recent History"]],
      ["Theme", ["Black History", "Underground Railroad", "Native American History", "Women's History", "Military and Veterans", "Agriculture", "Industry and Manufacturing", "Automotive History", "Transportation", "Religion", "Education", "Disasters", "Crime and Law", "Music and Arts", "Sports History", "Notable Person", "Immigrant History"]],
      ["Status", ["Still Standing", "Demolished", "Ruins", "Relocated", "Restored", "Threatened", "National Register", "State Historical Marker", "Open to the Public", "Private Property (View From the Road)"]],
      ["Item Type", ["Photograph", "Postcard", "Newspaper Article", "Obituary", "Map", "Letter or Document", "Oral History", "Artifact", "Yearbook"]]
    ] },
    { id: "events", name: "Events", groups: [
      ["Event Type", ["Festival", "Fair", "Parade", "Farmers Market", "Flea Market", "Craft Show or Bazaar", "Live Music", "Car Show", "Dinner or Fundraiser", "Tour", "Reenactment", "Trick-or-Treat", "Holiday Lights", "Auction", "Church Event", "School Event", "Run or Walk", "Kids' Activities", "Class or Workshop"]]
    ] },
    { id: "practical", name: "Good to Know", groups: [
      ["Good to Know", ["Free", "Tickets Needed", "Family-Friendly", "Wheelchair Accessible", "Restrooms", "Parking", "Food Available", "Pet-Friendly", "Indoors", "Outdoors", "Rain or Shine", "Cash Only", "Cards Accepted"]]
    ] }
  ];
  const codeOf = label => ED.slug(label);
  const SUGGEST = [];               // [{ CODE, LABEL, GROUP, set }]
  STARTER.forEach(s => s.groups.forEach(([group, labels]) => labels.forEach(label => {
    const CODE = codeOf(label);
    if (CODE && !SUGGEST.some(x => x.CODE === CODE)) SUGGEST.push({ CODE, LABEL: label, GROUP: group, set: s.id });
  })));
  const suggestion = code => SUGGEST.find(x => x.CODE === code);

  /* ---------- small helpers ---------- */
  const D = () => ED.data;
  const split = v => String(v || "").split("|").map(s => s.trim()).filter(Boolean);
  const pretty = code => String(code).replace(/[-_]+/g, " ").replace(/\b\w/g, c => c.toUpperCase());
  const labelOf = code => { const t = D().tags.get(code) || suggestion(code); return t ? t.LABEL || pretty(code) : pretty(code); };
  const groupOf = code => { const t = D().tags.get(code) || suggestion(code); return (t && t.GROUP) || "Other"; };
  const count = code => D().items.filter(i => split(i.TAGS).includes(code)).length;
  const groupsInUse = () => [...new Set([...D().tags.values()].map(t => t.GROUP || "Other"))];
  // which starter sets to suggest: TAG_SUGGEST in site.csv (blank = all of them, "none" = none)
  const sets = () => { const v = String(ED.site("TAG_SUGGEST") || "").trim().toLowerCase(); if (!v) return STARTER.map(s => s.id); if (v === "none") return []; return v.split(",").map(s => s.trim()).filter(Boolean); };
  const setSets = list => ED.setSite("TAG_SUGGEST", list.length === STARTER.length ? "" : list.length ? list.join(",") : "none", "tag suggestions");

  // Add tags to tags.csv (one change, so one Undo)
  function ensure(rows) {
    const add = rows.filter((r, i) => r.CODE && !D().tags.has(r.CODE) && rows.findIndex(x => x.CODE === r.CODE) === i);
    if (add.length) ED.change("tags.csv", f => add.forEach(r => f.rows.push({ CODE: r.CODE, LABEL: r.LABEL, GROUP: r.GROUP || "Other" })), add.length === 1 ? "new tag " + add[0].LABEL : add.length + " new tags");
  }
  // A tag row for a label someone typed or a spreadsheet had: an existing tag, a suggestion, or a new one
  function rowForLabel(label, group) {
    label = String(label || "").trim(); if (!label) return null;
    const low = label.toLowerCase(), code = codeOf(label);
    const hit = [...D().tags.values()].find(t => t.CODE === code || String(t.LABEL || "").toLowerCase() === low) || SUGGEST.find(s => s.CODE === code || s.LABEL.toLowerCase() === low);
    if (hit) return { CODE: hit.CODE, LABEL: hit.LABEL, GROUP: hit.GROUP };
    return code ? { CODE: code, LABEL: label, GROUP: group || "Other" } : null;
  }

  /* ---------- the Add Tags window ---------- */
  function picker(it) {
    const sel = new Set(split(it.TAGS));
    const made = new Map();           // tags made here with New Tag, saved on Done
    let q = "", newGroup = "";
    const pool = () => {
      const on = new Set(sets());
      const list = [...D().tags.values()].map(t => ({ CODE: t.CODE, LABEL: t.LABEL || pretty(t.CODE), GROUP: t.GROUP || "Other", mine: true }));
      made.forEach(t => { if (!list.some(x => x.CODE === t.CODE)) list.push(Object.assign({ mine: true }, t)); });
      SUGGEST.forEach(s => { if ((on.has(s.set) || sel.has(s.CODE)) && !list.some(x => x.CODE === s.CODE)) list.push(Object.assign({ mine: false }, s)); });
      sel.forEach(c => { if (!list.some(x => x.CODE === c)) list.push({ CODE: c, LABEL: pretty(c), GROUP: "Other", mine: true }); });
      return list;
    };
    const body = () => "<h2>Search Tags: " + esc(it.NAME || it.ID) + '</h2><p class="ed-note">Check every tag that fits. Visitors can filter the map by these, and search finds them. Tags in gray are suggestions: they join this map\'s list when first used.</p>' +
      '<div class="ed-chips tg-sel"></div>' +
      '<div class="ed-pick-row"><input class="ed-input" type="search" data-q placeholder="Find a tag" aria-label="Find a tag"></div>' +
      '<div class="tg-sets"><span class="ed-label">Suggest From</span><div class="ed-filters">' + STARTER.map(s => '<button type="button" data-set="' + s.id + '" aria-pressed="' + sets().includes(s.id) + '">' + esc(s.name) + "</button>").join("") + "</div></div>" +
      '<div class="tg-list" data-list></div>' +
      '<div class="tg-new"><span class="ed-label">New Tag</span><div class="ed-pick-row"><input class="ed-input" data-nl placeholder="Tag name, like Fishing Gear" aria-label="New tag name"><select class="ed-input" data-ng aria-label="Group"></select><button type="button" class="ed-btn" data-add="1">Add</button></div><small class="ed-help">It joins this map\'s tag list, under the group you pick.</small></div>' +
      '<div class="ed-btnrow end"><button type="button" class="ed-btn" data-cancel="1">Cancel</button><button type="button" class="ed-btn ed-primary" data-ok="1">Done</button></div>';

    ED.modal(body(), (m, close) => {
      const $q = s => m.querySelector(s);
      const drawSel = () => {
        const box = $q(".tg-sel");
        box.innerHTML = sel.size ? [...sel].map(c => '<span class="ed-chip">' + esc(made.has(c) ? made.get(c).LABEL : labelOf(c)) + '<button type="button" data-rm="' + esc(c) + '" aria-label="Remove">✕</button></span>').join("") : '<span class="ed-note">No tags yet.</span>';
        box.querySelectorAll("[data-rm]").forEach(b => b.addEventListener("click", () => { sel.delete(b.dataset.rm); drawSel(); const cb = m.querySelector('[data-t="' + CSS.escape(b.dataset.rm) + '"]'); if (cb) cb.checked = false; }));
      };
      const drawGroups = () => {
        const s = $q("[data-ng]"), have = [...new Set(groupsInUse().concat([...made.values()].map(t => t.GROUP), SUGGEST.filter(x => sets().includes(x.set)).map(x => x.GROUP), newGroup ? [newGroup] : []))];
        if (!have.includes("Other")) have.push("Other");
        s.innerHTML = have.map(g => '<option value="' + esc(g) + '"' + (g === (newGroup || "Other") ? " selected" : "") + ">" + esc(g) + "</option>").join("") + '<option value="__new">+ New Group…</option>';
      };
      const drawList = () => {
        const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const list = pool().filter(t => !words.length || words.every(w => (t.LABEL + " " + t.GROUP + " " + t.CODE).toLowerCase().includes(w)));
        const groups = new Map(); list.forEach(t => { if (!groups.has(t.GROUP)) groups.set(t.GROUP, []); groups.get(t.GROUP).push(t); });
        const box = $q("[data-list]");
        box.innerHTML = list.length ? [...groups.entries()].map(([g, ts]) => '<div class="tg-group"><b class="tg-gh">' + esc(g) + '</b><div class="tg-items">' + ts.map(t => {
          const n = t.mine ? count(t.CODE) : 0;
          return '<label class="tg-item' + (t.mine ? "" : " tg-sug") + '"><input type="checkbox" data-t="' + esc(t.CODE) + '"' + (sel.has(t.CODE) ? " checked" : "") + "><span>" + esc(t.LABEL) + "</span>" + (n ? "<small>" + n + "</small>" : "") + "</label>";
        }).join("") + "</div></div>").join("") : '<div class="ed-empty">' + (q ? "No tag matches. Add it below as a New Tag." : "No tags yet. Turn on a Suggest From set, or add a New Tag below.") + "</div>";
        box.querySelectorAll("[data-t]").forEach(cb => cb.addEventListener("change", () => { cb.checked ? sel.add(cb.dataset.t) : sel.delete(cb.dataset.t); drawSel(); }));
      };
      drawSel(); drawGroups(); drawList();
      const inp = $q("[data-q]"); inp.focus();
      inp.addEventListener("input", () => { q = inp.value; drawList(); });
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); const first = m.querySelector("[data-list] input[type=checkbox]:not(:checked)"); if (first && q) { first.checked = true; first.dispatchEvent(new Event("change")); inp.value = ""; q = ""; drawList(); } } });
      m.querySelectorAll("[data-set]").forEach(b => b.addEventListener("click", () => {
        const now = new Set(sets()); now.has(b.dataset.set) ? now.delete(b.dataset.set) : now.add(b.dataset.set);
        setSets(STARTER.map(s => s.id).filter(id => now.has(id)));
        m.querySelectorAll("[data-set]").forEach(x => x.setAttribute("aria-pressed", String(sets().includes(x.dataset.set))));
        drawGroups(); drawList();
      }));
      $q("[data-ng]").addEventListener("change", e => {
        if (e.target.value !== "__new") { newGroup = e.target.value; return; }
        const g = (prompt("Name the new group (like Clothing and Shoes):") || "").trim();
        newGroup = g || newGroup; drawGroups();
      });
      const addNew = () => {
        const nl = $q("[data-nl]"), label = nl.value.trim(); if (!label) { nl.focus(); return; }
        const group = $q("[data-ng]").value === "__new" ? "Other" : $q("[data-ng]").value;
        const row = rowForLabel(label, group);
        if (!row) { ED.toast("A tag needs at least one letter or number."); return; }
        if (!D().tags.has(row.CODE)) made.set(row.CODE, row);
        sel.add(row.CODE); nl.value = ""; q = ""; inp.value = "";
        drawSel(); drawList();
        ED.toast(D().tags.has(row.CODE) ? row.LABEL + " was already a tag. It's checked." : "Added " + row.LABEL + ".");
      };
      $q("[data-add]").addEventListener("click", addNew);
      $q("[data-nl]").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addNew(); } });
      $q("[data-cancel]").addEventListener("click", close);
      $q("[data-ok]").addEventListener("click", () => {
        const want = [...sel];
        ensure(want.filter(c => !D().tags.has(c)).map(c => made.get(c) || suggestion(c) || { CODE: c, LABEL: pretty(c), GROUP: "Other" }));
        const v = want.join("|");
        if (v !== String(it.TAGS || "")) ED.change("items.csv", () => { it.TAGS = v; }, "tags on " + (it.NAME || it.ID));
        close(); ED.rerenderInspector(); ED.rerender();
      });
    }, { wide: true });
  }

  /* ---------- in an item's inspector ---------- */
  function section(box, it) {
    const codes = split(it.TAGS);
    const sec = ui.section(box, "Search Tags" + (codes.length ? " (" + codes.length + ")" : ""), { open: true });
    const chips = h("div", "ed-chips");
    chips.innerHTML = codes.map(c => '<span class="ed-chip' + (D().tags.has(c) ? "" : " bad") + '">' + esc(labelOf(c)) + '<button type="button" data-rm="' + esc(c) + '" aria-label="Remove ' + esc(labelOf(c)) + '">✕</button></span>').join("");
    chips.querySelectorAll("[data-rm]").forEach(b => b.addEventListener("click", () => {
      ED.change("items.csv", () => { it.TAGS = split(it.TAGS).filter(c => c !== b.dataset.rm).join("|"); }, "tags on " + (it.NAME || it.ID));
      ED.rerenderInspector(); ED.rerender();
    }));
    if (codes.length) sec.appendChild(chips);
    else ui.note(sec, "No tags yet. Tags help visitors find this, like Tools or Antiques, or Underground Railroad.");
    ui.buttons(sec, [{ text: "Add Tags", primary: !codes.length, onClick: () => picker(it) }]);
  }

  /* ---------- the tag list, in the Items panel ---------- */
  function listSection(side) {
    const tags = [...D().tags.values()];
    const cs = ui.section(side, "Tags", { open: false, badge: String(tags.length) });
    ui.note(cs, "Every tag this map uses. A place can have many tags. Visitors filter by them with the Tags button on the map.");
    const rows = tags.slice().sort((a, b) => String(a.GROUP || "").localeCompare(String(b.GROUP || "")) || String(a.LABEL || "").localeCompare(String(b.LABEL || "")))
      .map(t => ({ id: t.CODE, title: t.LABEL || pretty(t.CODE), sub: (t.GROUP || "Other") + " · " + count(t.CODE) + " items", color: "#9AA5AD" }));
    ui.list(cs, rows, { empty: "No tags yet. Open an item and press Add Tags.", onPick: code => manage(code) });
    ui.buttons(cs, [{ text: "+ New Tag", onClick: () => newTag() }, { text: "Suggestions…", onClick: () => suggestions(), title: "Which ready-made tag sets the Add Tags window suggests" }]);
  }
  function newTag() {
    const groups = groupsInUse(); if (!groups.includes("Other")) groups.push("Other");
    ED.modal('<h2>New Tag</h2><label class="ed-field"><span class="ed-label">Name</span><input class="ed-input" data-n placeholder="Fishing Gear"></label><label class="ed-field"><span class="ed-label">Group</span><input class="ed-input" data-g list="tg-groups" placeholder="Other"><datalist id="tg-groups">' + groups.map(g => '<option value="' + esc(g) + '">').join("") + '</datalist><small class="ed-help">The heading it sits under. Pick one or type a new one.</small></label><div class="ed-btnrow end"><button type="button" class="ed-btn ed-primary" data-ok="1">Make It</button></div>', (m, close) => {
      const n = m.querySelector("[data-n]"); n.focus();
      const go = () => {
        const row = rowForLabel(n.value, m.querySelector("[data-g]").value.trim() || "Other"); if (!row) return;
        if (D().tags.has(row.CODE)) { ED.toast(row.LABEL + " is already a tag."); return; }
        ensure([row]); close(); ED.rerender();
      };
      m.querySelector("[data-ok]").addEventListener("click", go); n.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
    });
  }
  function suggestions() {
    ED.modal("<h2>Tag Suggestions</h2><p>The Add Tags window suggests ready-made tags from these sets. A suggestion only joins this map's list when it's first used.</p><div data-s></div>" +
      '<div class="ed-btnrow end"><button type="button" class="ed-btn ed-primary" data-ok="1">Done</button></div>', (m, close) => {
      const box = m.querySelector("[data-s]");
      STARTER.forEach(s => ui.toggle(box, s.name, sets().includes(s.id), on => { const now = new Set(sets()); on ? now.add(s.id) : now.delete(s.id); setSets(STARTER.map(x => x.id).filter(id => now.has(id))); },
        s.groups.map(g => g[0]).join(", ") + " (" + s.groups.reduce((n, g) => n + g[1].length, 0) + " tags)"));
      m.querySelector("[data-ok]").addEventListener("click", close);
    });
  }
  function manage(code) {
    const t = D().tags.get(code); if (!t) return;
    const n = count(code), groups = groupsInUse(); if (!groups.includes("Other")) groups.push("Other");
    ED.modal("<h2>" + esc(t.LABEL || pretty(code)) + '</h2><p class="ed-note">' + (n ? n + (n === 1 ? " item has" : " items have") + " this tag." : "No items use this tag yet.") + " Code: " + esc(code) + ". Links use the code, so it never changes.</p>" +
      '<label class="ed-field"><span class="ed-label">Name</span><input class="ed-input" data-n value="' + esc(t.LABEL) + '"><small class="ed-help">What visitors see. Changing it here changes it everywhere.</small></label>' +
      '<label class="ed-field"><span class="ed-label">Group</span><input class="ed-input" data-g list="tg-groups2" value="' + esc(t.GROUP || "") + '"><datalist id="tg-groups2">' + groups.map(g => '<option value="' + esc(g) + '">').join("") + "</datalist></label>" +
      '<div class="ed-btnrow"><button type="button" class="ed-btn ed-danger" data-del="1">Delete…</button><span class="ed-grow"></span><button type="button" class="ed-btn ed-primary" data-ok="1">Save</button></div>', (m, close) => {
      m.querySelector("[data-ok]").addEventListener("click", () => {
        const label = m.querySelector("[data-n]").value.trim(), group = m.querySelector("[data-g]").value.trim() || "Other";
        if (!label) { ED.toast("A tag needs a name."); return; }
        if (label !== t.LABEL || group !== (t.GROUP || "")) ED.change("tags.csv", () => { t.LABEL = label; t.GROUP = group; }, "tag " + label);
        close(); ED.rerender(); ED.rerenderInspector();
      });
      m.querySelector("[data-del]").addEventListener("click", () => { close(); ED.confirm("Delete the tag " + (t.LABEL || code) + "?", n ? "It comes off the " + n + (n === 1 ? " item" : " items") + " that have it. Undo brings it back." : "Nothing uses it.", "Delete", () => {
        if (n) ED.change("items.csv", f => f.rows.forEach(r => { if (split(r.TAGS).includes(code)) r.TAGS = split(r.TAGS).filter(c => c !== code).join("|"); }), "removed tag " + (t.LABEL || code));
        ED.change("tags.csv", f => { f.rows = f.rows.filter(r => r.CODE !== code); }, "deleted tag " + (t.LABEL || code));
        ED.rerender(); ED.rerenderInspector();
      }); });
    });
  }

  /* ---------- for the spreadsheet import ---------- */
  // "Furniture, Tools; Antiques" -> codes, plus the tag rows that need adding. Commas, semicolons or | between tags.
  function fromText(text) {
    const rows = String(text || "").split(/[|;,]/).map(s => rowForLabel(s)).filter(Boolean);
    return { codes: [...new Set(rows.map(r => r.CODE))], rows };
  }

  ED.tags = { STARTER, SUGGEST, split, labelOf, groupOf, count, picker, section, listSection, ensure, fromText, searchText: it => split(it.TAGS).map(labelOf).join(" ") };
})();
