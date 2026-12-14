/* Icon drawings: keep only what a marker icon needs, drop everything else.
   Kept: shapes (path, circle, ellipse, rect, line, polyline, polygon), groups, and color fades / clipping defined inside the drawing,
   with their size, position, color and line settings. Links may only point inside the drawing (#name).
   Dropped: everything else, like scripts, outside pictures, links, animations, embedded pages and styles.
   Used wherever an icon comes in: the map and the editor as they load icons.json, Add Your Own Icon, and the Icon Editor. */
(function () {
  const ELEMENTS = new Set(["g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "defs", "lineargradient", "radialgradient", "stop", "clippath", "mask", "use"]);
  const ATTRS = new Set(["d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "fx", "fy", "width", "height", "points", "pathlength",
    "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset",
    "opacity", "transform", "id", "offset", "stop-color", "stop-opacity", "gradientunits", "gradienttransform", "spreadmethod", "clip-path", "clip-rule", "clippathunits", "mask", "maskunits",
    "vector-effect", "paint-order", "display", "visibility", "style", "href", "xlink:href"]);
  const STYLE_PROPS = new Set(["fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset", "opacity", "stop-color", "stop-opacity", "display", "visibility", "clip-rule", "paint-order", "vector-effect"]);
  // a value may point at something inside the drawing (url(#name)), never outside it
  const safeValue = v => !/url\(\s*(?!['"]?#)/i.test(v) && !/javascript:|expression\s*\(|@import|<|>/i.test(v);
  function cleanStyle(v) {
    return String(v).split(";").map(x => x.trim()).filter(Boolean).map(x => { const k = x.split(":")[0].trim().toLowerCase(), val = x.slice(x.indexOf(":") + 1).trim(); return STYLE_PROPS.has(k) && safeValue(val) ? k + ":" + val : ""; }).filter(Boolean).join(";");
  }
  function cleanNode(el, report) {
    [...el.children].forEach(c => {
      const tag = c.localName.toLowerCase();
      if (!ELEMENTS.has(tag)) { report.add(tag); c.remove(); return; }
      [...c.attributes].forEach(a => {
        const n = a.name.toLowerCase(), v = a.value;
        if (!ATTRS.has(n)) { c.removeAttribute(a.name); return; }
        if ((n === "href" || n === "xlink:href") && !/^#[\w.-]+$/.test(v.trim())) { c.removeAttribute(a.name); report.add("outside link"); return; }
        if (n === "style") { const s = cleanStyle(v); if (s) c.setAttribute("style", s); else c.removeAttribute("style"); return; }
        if (!safeValue(v)) { c.removeAttribute(a.name); report.add("outside reference"); }
      });
      cleanNode(c, report);
    });
  }
  // art: the inside of an <svg>. Gives back { art, removed: [what was taken out] }.
  function cleanArt(art) {
    const doc = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' + String(art || "") + "</svg>", "image/svg+xml");
    const root = doc.documentElement;
    if (!root || root.localName !== "svg" || doc.querySelector("parsererror")) return { art: "", removed: ["the whole drawing (it couldn't be read)"] };
    const report = new Set(); cleanNode(root, report);
    const out = [...root.childNodes].map(n => n.nodeType === 1 ? new XMLSerializer().serializeToString(n).replace(/ xmlns(:xlink)?="[^"]*"/g, "") : n.nodeType === 3 && !n.nodeValue.trim() ? n.nodeValue : "").join("");   // line breaks between shapes stay
    return { art: out, removed: [...report] };
  }
  // a whole icons.json: every icon's drawing cleaned in place
  function cleanIcons(ic) {
    if (!ic || !ic.icons) return ic;
    Object.keys(ic.icons).forEach(k => { const v = ic.icons[k]; if (v && typeof v.art === "string") v.art = cleanArt(v.art).art; if (v && v.vb && !/^[\d.\s,-]+$/.test(String(v.vb))) v.vb = "0 0 60 60"; });
    return ic;
  }
  window.ETSSvg = { cleanArt, cleanIcons, ELEMENTS, ATTRS };
})();
