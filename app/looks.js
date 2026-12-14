/* ETS Community Map: looks.js. The website's looks, shared by the website (index.html) and the editor's Website panel.
   A website's look (website.json "look") is made of separate parts, each of which can be changed on its own:
     theme    the color scheme: main color, accent, page color and box color (or "map" to match the map's color)
     type     the lettering: a pair of fonts, one for headings and one for everything else
     hero     the header: banner (photo with the words on the left), full (one big photo, words in the middle),
              split (words on the left, photo on the right) or plain (a band of the main color, no photo)
     corners  round, soft or square
   A style (PACKS below) sets all four at once, as a starting point. The layout (Classic, Map First, Magazine, Bento)
   is separate: it arranges the blocks, and any style works with any layout. */
(function () {
  "use strict";
  // [name, main, accent, page, boxes]
  const SCHEMES = {
    brick: ["Brick", "#6e2a1f", "#c9973f", "#f5efe4", "#fffdf8"],
    archive: ["Archive", "#3a3a32", "#b8863b", "#f3eee3", "#fbf8f1"],
    parchment: ["Parchment", "#5b3a24", "#a8432f", "#efe5d0", "#f8f1e1"],
    canal: ["Canal", "#1f4e5f", "#d9a441", "#f2f0ea", "#fffdf8"],
    bayou: ["Bayou", "#1d5c4d", "#e0a43a", "#eff1ea", "#ffffff"],
    coastal: ["Coastal", "#1d4a73", "#e8b86b", "#eef3f6", "#ffffff"],
    sunset: ["Sunset", "#9a3b22", "#f2a541", "#fbf3ea", "#ffffff"],
    mainstreet: ["Main Street", "#213a63", "#c8372d", "#f4f5f7", "#ffffff"],
    civic: ["Civic", "#2d5b7a", "#4f9d69", "#f1f5f4", "#ffffff"],
    meadow: ["Meadow", "#3d5f2f", "#d98a3a", "#f3f2e8", "#fffdf8"],
    pine: ["Pine", "#24402f", "#b5562b", "#eef0ea", "#fbfbf8"],
    river: ["River", "#1f5a66", "#c98b2e", "#edf3f2", "#ffffff"],
    festival: ["Festival", "#5b2a86", "#f2b134", "#fbf7f2", "#ffffff"],
    fair: ["County Fair", "#b3261e", "#f5c542", "#fff8ec", "#ffffff"],
    evening: ["Evening", "#b4462b", "#f2b134", "#17191e", "#23262d"],
    neon: ["Neon", "#6d28d9", "#22d3ee", "#121018", "#1d1a26"],
    market: ["Market", "#7a3b1d", "#e9b949", "#f7f1e6", "#fffdf8"]
  };
  // [name, heading font, text font, Google Fonts families (blank = already loaded by the page)]
  const TYPES = {
    classic: ["Classic", "Fraunces", "Public Sans", ""],
    oldstyle: ["Old Print", "Playfair Display", "Source Serif 4", "family=Playfair+Display:wght@500;700;800&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600;8..60,700"],
    modern: ["Clean Modern", "Outfit", "Inter", "family=Outfit:wght@500;600;700;800&family=Inter:wght@400;500;600;700"],
    slab: ["Sturdy Slab", "Bitter", "Source Sans 3", "family=Bitter:wght@600;700;800&family=Source+Sans+3:wght@400;500;600;700"],
    poster: ["Bold Poster", "Oswald", "Public Sans", "family=Oswald:wght@500;600;700"],
    friendly: ["Friendly", "Nunito", "Nunito Sans", "family=Nunito:wght@600;700;800;900&family=Nunito+Sans:wght@400;600;700"]
  };
  const HEADERS = {
    banner: ["Photo Banner", "Your photo across the top, the words on the left."],
    full: ["Full Photo", "One big photo filling the screen, with large words and buttons in the middle."],
    split: ["Photo Beside", "The words on the left and the photo on the right, on the page color."],
    plain: ["Color Band", "A band of the main color with the words. No photo needed."]
  };
  const CORNERS = { round: "Round", soft: "Soft", square: "Square" };

  // styles: a starting point for each kind of site. [name, scheme, lettering, header, corners, made for]
  const PACKS = {
    bayou: ["Bayou", "bayou", "classic", "full", "round", "destination"],
    coastal: ["Coastal", "coastal", "modern", "full", "round", "destination"],
    rustic: ["Rustic", "sunset", "slab", "banner", "soft", "destination"],
    traditional: ["Traditional", "brick", "oldstyle", "split", "square", "heritage"],
    archive: ["Archive", "parchment", "oldstyle", "banner", "square", "heritage"],
    modernheritage: ["Modern Heritage", "canal", "modern", "split", "soft", "heritage"],
    mainstreet: ["Main Street", "mainstreet", "friendly", "plain", "round", "community"],
    civic: ["Civic", "civic", "modern", "banner", "soft", "community"],
    hometown: ["Hometown", "meadow", "friendly", "banner", "round", "community"],
    trailhead: ["Trailhead", "pine", "slab", "full", "soft", "outdoors"],
    river: ["River", "river", "modern", "full", "round", "outdoors"],
    meadow: ["Meadow", "meadow", "classic", "banner", "round", "outdoors"],
    festival: ["Festival", "festival", "poster", "full", "round", "event"],
    fair: ["County Fair", "fair", "friendly", "full", "round", "event"],
    evening: ["Evening", "evening", "poster", "full", "soft", "event"],
    neon: ["Neon", "neon", "poster", "full", "soft", "venue"],
    market: ["Market", "market", "friendly", "banner", "round", "venue"],
    boutique: ["Boutique", "archive", "modern", "split", "square", "venue"]
  };
  const fontUrl = key => { const t = TYPES[key]; return t && t[3] ? "https://fonts.googleapis.com/css2?" + t[3] + "&display=swap" : ""; };
  // load a lettering's fonts once (the default pair is in the page already)
  function loadFonts(key) {
    const u = fontUrl(key); if (!u || document.querySelector('link[data-ets-font="' + key + '"]')) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = u; l.dataset.etsFont = key; document.head.appendChild(l);
  }
  window.ETSLooks = { SCHEMES, TYPES, HEADERS, CORNERS, PACKS, fontUrl, loadFonts };
})();
