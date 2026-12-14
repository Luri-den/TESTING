/* Business hours, read from a place's Hours text, so the website can say Open Now or Closed.
   Understands things like:
     Mon–Fri 11 AM – 9 PM; Sat 8 AM – 10 PM; Sun Closed
     Daily 6am-2pm
     Tue-Thu 11:30-2, 5-9 PM          (two shifts)
     Weekends 10 AM – 4 PM; Weekdays closed
     Fri & Sat 5 PM – 1 AM            (past midnight)
     24 hours / Open 24 hours
   Days not mentioned count as closed. Text it can't read gives null, and the website just shows the words.
   Used by the website (index.html) and the editor's hours builder. */
(function () {
  const NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const DAY_RE = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?$/i;
  const dayIdx = w => { const m = DAY_RE.exec(w.trim()); return m ? ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].indexOf(m[1].toLowerCase()) : -1; };
  const DASH = /\s*(?:–|—|-|to|until|till)\s*/i;

  function readDays(s) {                    // "Mon–Fri", "Sat & Sun", "Mon, Wed, Fri", "Daily", "Weekdays"
    s = s.trim().replace(/:$/, "").trim(); if (!s) return null;
    const low = s.toLowerCase();
    if (/^(daily|every ?day|7 days( a week)?|all week|open daily|mon(day)?\s*(–|—|-|to|thru|through)\s*sun(day)?)$/.test(low)) return [0, 1, 2, 3, 4, 5, 6];
    if (/^(weekdays?)$/.test(low)) return [0, 1, 2, 3, 4];
    if (/^(weekends?)$/.test(low)) return [5, 6];
    const out = new Set();
    for (const part of s.split(/\s*(?:,|&|\band\b|\/)\s*/i)) {
      if (!part) continue;
      const r = part.split(/\s*(?:–|—|-|to|thru|through)\s*/i);
      if (r.length === 2) { const a = dayIdx(r[0]), b = dayIdx(r[1]); if (a < 0 || b < 0) return null; for (let i = a; ; i = (i + 1) % 7) { out.add(i); if (i === b) break; } }
      else if (r.length === 1) { const a = dayIdx(r[0]); if (a < 0) return null; out.add(a); }
      else return null;
    }
    return out.size ? [...out].sort() : null;
  }
  function readClock(s) {                   // "11", "11:30", "11am", "11:30 PM", "noon", "17:00" -> { m, ap }
    s = s.trim().toLowerCase().replace(/\./g, "");
    if (s === "noon") return { m: 720, ap: "pm" };
    if (s === "midnight") return { m: 1440, ap: "am", mid: true };
    const x = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/.exec(s); if (!x) return null;
    let h = +x[1], mm = +(x[2] || 0); const ap = x[3] ? (x[3][0] === "a" ? "am" : "pm") : "";
    if (h > 24 || mm > 59) return null;
    return { h, mm, ap, h24: !ap && (h > 12 || h === 0 || /^0\d/.test(x[1])) };
  }
  const toM = (c, ap) => { if (c.m != null) return c.m; let h = c.h; if (!c.h24) { const a = ap || c.ap; if (a === "pm" && h < 12) h += 12; if (a === "am" && h === 12) h = 0; } return h * 60 + c.mm; };
  function readShift(s) {                   // "11 AM – 9 PM" -> [660, 1260]; past midnight gives an end over 1440
    const p = s.trim().split(DASH); if (p.length !== 2) return null;
    const a = readClock(p[0]), b = readClock(p[1]); if (!a || !b) return null;
    let bm = toM(b), am;
    if (a.m != null || a.ap || a.h24) am = toM(a);
    else {                                   // "5–9 PM": the start takes the end's AM/PM, unless that puts it after the end
      am = toM(a, b.ap || ""); if (b.ap && am > bm && b.m == null) am = toM(a, b.ap === "pm" ? "am" : "pm");
      if (!b.ap && !b.h24) { am = toM(a, a.h >= 7 && a.h < 12 ? "am" : "pm"); bm = toM(b, b.h >= 7 && b.h < 12 && b.h > a.h ? "am" : "pm"); if (b.h === 12) bm = 720; }
    }
    if (b.mid) bm = 1440;
    if (bm <= am) bm += 1440;                // closes after midnight
    if (bm - am > 1440) return null;
    return [am, bm];
  }
  function readTimes(s) {                   // "11 AM – 9 PM", "11:30-2, 5-9 PM", "Closed", "24 hours" -> list of shifts ([] = closed)
    const low = s.trim().toLowerCase().replace(/^:\s*/, "");
    if (/^(closed|close|shut)$/.test(low)) return [];
    if (/^(open )?24 ?(hours|hrs|h)$/.test(low) || /^all day$/.test(low)) return [[0, 1440]];
    const out = [];
    for (const part of low.split(/\s*(?:,|&|\band\b|\/)\s*/)) { const r = readShift(part); if (!r) return null; out.push(r); }
    return out.length ? out : null;
  }
  // "Mon–Fri 11 AM–9 PM" -> split where the times start (the first digit, or Closed / 24 hours / noon)
  function readLine(line) {
    const alone = readTimes(line); if (alone) return { days: [0, 1, 2, 3, 4, 5, 6], shifts: alone };      // "24 hours" or "6am-2pm" alone = every day
    const m = /^(.*?)(?::?\s+)((?:\d|closed\b|close\b|shut\b|open 24|24\b|noon\b|all day\b).*)$/i.exec(line.trim());
    if (!m) return null;
    const days = readDays(m[1]), shifts = readTimes(m[2]);
    return days && shifts ? { days, shifts } : null;
  }
  function parse(text) {
    text = String(text || "").replace(/ /g, " ").trim(); if (!text) return null;
    // lines are split by ; or new lines, or by a comma right before a day name ("Mon–Fri 9–5, Sat 10–2")
    const lines = text.split(/\s*(?:;|\n|\|)\s*|(?<=(?:\d|am|pm|closed|hours))\s*,\s*(?=(?:mon|tue|wed|thu|fri|sat|sun|daily|weekdays?|weekends?)\b)/i).filter(Boolean);
    const week = [null, null, null, null, null, null, null];
    for (const l of lines) { const r = readLine(l); if (!r) return null; r.days.forEach(d => { week[d] = r.shifts.map(s => s.slice()); }); }
    if (week.every(d => d == null)) return null;
    return week.map(d => d || []);
  }

  const clock = (m, end) => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? "PM" : "AM", hh = h % 12 || 12; return m === 0 && end ? "midnight" : m === 720 ? "noon" : hh + (mm ? ":" + String(mm).padStart(2, "0") : "") + " " + ap; };
  const shiftText = s => s[0] === 0 && s[1] === 1440 ? "24 hours" : clock(s[0]) + " – " + clock(s[1], true);
  const dayText = d => d.length ? d.map(shiftText).join(", ") : "Closed";
  // the week back into words, grouping days that match: "Mon–Fri 11 AM – 9 PM; Sat 8 AM – 10 PM; Sun Closed"
  function format(week) {
    const g = [];
    week.forEach((d, i) => { const k = dayText(d), last = g[g.length - 1]; if (last && last.k === k && last.to === i - 1) last.to = i; else g.push({ from: i, to: i, k }); });
    if (g.length === 1) return g[0].k === "Closed" ? "Closed" : "Daily " + g[0].k;
    return g.map(x => NAMES[x.from] + (x.to !== x.from ? (x.to === x.from + 1 ? " & " : "–") + NAMES[x.to] : "") + " " + x.k).join("; ");
  }
  // "now" is a wall-clock time in the place's time zone, written as a UTC milliseconds number
  function wallNow(tz) {
    const d = new Date(), p = {};
    try { new Intl.DateTimeFormat("en-US", { timeZone: tz || "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d).forEach(x => { p[x.type] = x.value; }); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute); }
    catch (e) { return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()); }
  }
  // { open, soon, text, today }  e.g. { open: true, text: "Open · until 9 PM" } or { open: false, text: "Closed · opens Tue 11 AM" }
  function status(week, now) {
    if (!week) return null;
    const di = (new Date(now).getUTCDay() + 6) % 7, m = new Date(now).getUTCHours() * 60 + new Date(now).getUTCMinutes();
    const today = "Today: " + dayText(week[di]);
    const prev = week[(di + 6) % 7].find(s => s[1] > 1440 && m < s[1] - 1440);         // last night's late shift still going
    const cur = prev ? [prev[0] - 1440, prev[1] - 1440] : week[di].find(s => m >= s[0] && m < s[1]);
    if (cur) {
      if (cur[0] <= 0 && cur[1] >= 1440 && week.every(d => d.some(s => s[0] === 0 && s[1] === 1440))) return { open: true, text: "Open 24 hours", today };
      const left = cur[1] - m, end = cur[1] >= 1440 && week[(di + 1) % 7].some(s => s[0] === 0) ? null : cur[1];
      if (end == null) return { open: true, text: "Open now", today };
      return { open: true, soon: left <= 45, text: (left <= 45 ? "Closes soon · " : "Open · until ") + clock(end, true), today };
    }
    const later = week[di].filter(s => s[0] > m).sort((a, b) => a[0] - b[0])[0];
    if (later) return { open: false, soon: later[0] - m <= 45, text: (later[0] - m <= 45 ? "Opens soon · " : "Closed · opens ") + clock(later[0]), today };
    for (let k = 1; k <= 7; k++) { const d = week[(di + k) % 7]; if (d.length) { const s = d.slice().sort((a, b) => a[0] - b[0])[0]; return { open: false, text: "Closed · opens " + (k === 1 ? "tomorrow" : NAMES[(di + k) % 7]) + " " + clock(s[0]), today }; } }
    return { open: false, text: "Closed", today };
  }
  window.ETSHours = { parse, format, status, wallNow, dayText, NAMES, LONG };
})();
