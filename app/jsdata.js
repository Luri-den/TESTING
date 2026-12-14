/* Reads a JavaScript data object (like an older site's ICONS = { ... } list) without running it.
   Understands: { } objects with plain or quoted names, [ ] lists, '…' "…" and `…` text, numbers,
   true / false / null / undefined, trailing commas, and // or /* comments.
   Anything else (a function, a calculation, a name standing for something, `${…}` inside `…`) stops it with an error,
   so a file brought in from somewhere else can never run code in the editor.
   Used by Bring In From a Spreadsheet (tools-import.js) and the Icon Editor (icon-editor.html). */
(function () {
  function parseLiteral(src) {
    const s = String(src);
    let i = 0;
    const fail = what => { const line = s.slice(0, i).split("\n").length; throw new Error(what + " (line " + line + "). Only plain data can be read."); };
    const space = () => {
      for (;;) {
        while (i < s.length && /\s/.test(s[i])) i++;
        if (s.startsWith("//", i)) { const n = s.indexOf("\n", i); i = n < 0 ? s.length : n + 1; continue; }
        if (s.startsWith("/*", i)) { const n = s.indexOf("*/", i + 2); if (n < 0) fail("A comment never ends"); i = n + 2; continue; }
        return;
      }
    };
    const ESC = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", 0: "\0" };
    function text() {
      const q = s[i++]; let out = "";
      while (i < s.length) {
        const c = s[i++];
        if (c === q) return out;
        if (q === "`" && c === "$" && s[i] === "{") fail("Text with ${…} in it is a calculation, not data");
        if (c === "\\") {
          const e = s[i++];
          if (e === "u") { const hex = s[i] === "{" ? s.slice(i + 1, s.indexOf("}", i)) : s.slice(i, i + 4); if (!/^[0-9a-f]{1,6}$/i.test(hex)) fail("A broken \\u code"); out += String.fromCodePoint(parseInt(hex, 16)); i += s[i] === "{" ? hex.length + 2 : 4; }
          else if (e === "x") { const hex = s.slice(i, i + 2); if (!/^[0-9a-f]{2}$/i.test(hex)) fail("A broken \\x code"); out += String.fromCharCode(parseInt(hex, 16)); i += 2; }
          else if (e === "\n") { /* a line continued */ }
          else out += ESC[e] != null ? ESC[e] : e;
        } else {
          if (c === "\n" && q !== "`") fail("Text breaks across lines");
          out += c;
        }
      }
      fail("Text never ends");
    }
    function value() {
      space();
      const c = s[i];
      if (c === "{") {
        i++; const o = {};
        for (;;) {
          space(); if (s[i] === "}") { i++; return o; }
          let key;
          if (s[i] === '"' || s[i] === "'") key = text();
          else { const m = /^[A-Za-z_$][\w$]*|^\d+/.exec(s.slice(i)); if (!m) fail("Expected a name"); key = m[0]; i += key.length; }
          space(); if (s[i] !== ":") fail("Expected : after " + key); i++;
          if (key === "__proto__" || key === "constructor" || key === "prototype") fail("The name " + key + " isn't allowed");
          o[key] = value(); space();
          if (s[i] === ",") { i++; continue; }
          if (s[i] === "}") { i++; return o; }
          fail("Expected , or }");
        }
      }
      if (c === "[") {
        i++; const a = [];
        for (;;) {
          space(); if (s[i] === "]") { i++; return a; }
          a.push(value()); space();
          if (s[i] === ",") { i++; continue; }
          if (s[i] === "]") { i++; return a; }
          fail("Expected , or ]");
        }
      }
      if (c === '"' || c === "'" || c === "`") return text();
      const num = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i.exec(s.slice(i));
      if (num) { i += num[0].length; return Number(num[0]); }
      const word = /^(true|false|null|undefined)\b/.exec(s.slice(i));
      if (word) { i += word[0].length; return { true: true, false: false, null: null, undefined: undefined }[word[0]]; }
      fail("Found something that isn't data");
    }
    const v = value(); space();
    if (i < s.length && s.slice(i).trim().replace(/^;/, "").trim()) fail("Extra text after the data");
    return v;
  }
  window.ETSData = { parseLiteral };
})();
