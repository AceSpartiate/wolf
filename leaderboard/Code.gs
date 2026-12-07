/* Wolf with Dice: shared data for every phone (owner 2026-12-06), bound to the sheet "Wolf App Leaderboard" in the owner's
   personal Google account and deployed as a web app (execute as owner, anyone can call).
   1. Course leaderboards: "a leaderboard for each course ... Everyone can see ... the top 500 rounds ... lowest gross round ...
      players name, their score, and the date ... Filterable by how old the rounds are", then "Each course should also have a
      leaderboard for most money won, and one for most money lost." Tab "Rounds": one row per player per round (key = round id
      + player number), so a fixed score updates its row.
   2. Shared courses: "Players should be able to navigate to a scorecard where they can then edit the scorecard ... saved and
      updated for everyone. Same if a player manually adds a new course. It becomes part of the app for everyone."
      Tab "Courses": every save is a NEW row (history kept); the newest row per course id wins.
   Owner fixes: delete a bad score's row in Rounds; to undo a bad course edit, delete that course's newest row in Courses.
   Source of truth: Wolf App/leaderboard/Code.gs in the app repo. After editing: Deploy > Manage deployments > edit > New version. */
const HEAD = ['posted', 'key', 'course_id', 'course', 'player', 'gross', 'date', 'money'];
const CHEAD = ['posted', 'id', 'name', 'json'];
const TOP = 500, AGES = [0, 365, 90, 30], KINDS = ['gross', 'won', 'lost'];

function tab_(name, head) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1); }
  else if (sh.getLastColumn() < head.length) sh.getRange(1, 1, 1, head.length).setValues([head]);
  return sh;
}
const out_ = (s) => ContentService.createTextOutput(typeof s === 'string' ? s : JSON.stringify(s)).setMimeType(ContentService.MimeType.JSON);
const clean_ = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const ckey_ = (id, days, kind) => 'b:' + kind + ':' + Utilities.base64EncodeWebSafe(id).slice(0, 200) + ':' + days;
function ds_(d) { return d instanceof Date ? Utilities.formatDate(d, 'America/Chicago', 'yyyy-MM-dd') : String(d).slice(0, 10); }
function cached_(key, secs, make) {
  const c = CacheService.getScriptCache(), hit = c.get(key);
  if (hit) return hit;
  const s = JSON.stringify(make());
  try { c.put(key, s, secs); } catch (err) {}   // over the 100 KB cache limit: just not cached
  return s;
}

/* GET ?course=<id>&days=<n, 0 = all time>&kind=gross|won|lost -> {rows: [[name, value, 'YYYY-MM-DD'], ...]} best first, max 500
   GET ?courses=1 -> {courses: [course objects]} newest version of every shared course */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.courses) return out_(cached_('courses', 60, () => {
    const v = tab_('Courses', CHEAD).getDataRange().getValues().slice(1), last = {};
    v.forEach(r => { try { last[r[1]] = JSON.parse(r[3]); } catch (err) {} });   // rows are in time order: newest wins
    return { courses: Object.values(last) };
  }));
  const id = clean_(p.course, 160), days = Math.max(0, parseInt(p.days, 10) || 0), kind = KINDS.includes(p.kind) ? p.kind : 'gross';
  if (!id) return out_({ error: 'course missing' });
  return out_(cached_(ckey_(id, days, kind), 60, () => {
    const cut = days ? Utilities.formatDate(new Date(Date.now() - days * 864e5), 'America/Chicago', 'yyyy-MM-dd') : '';
    const col = kind === 'gross' ? 5 : 7, sign = kind === 'won' ? -1 : 1;
    const ok = (x) => x !== '' && x !== null && !isNaN(Number(x)) && (kind === 'gross' || (kind === 'won' ? Number(x) > 0 : Number(x) < 0));
    const rows = tab_('Rounds', HEAD).getDataRange().getValues().slice(1)
      .filter(r => r[2] === id && ok(r[col]) && (!cut || ds_(r[6]) >= cut))
      .map(r => [r[4], Number(r[col]), ds_(r[6])])
      .sort((a, b) => sign * (a[1] - b[1]) || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0)).slice(0, TOP);
    return { rows };
  }));
}

/* POST (text/plain JSON, so browsers send it without a CORS preflight):
   {rows: [{key, course_id, course, player, gross|null, money|null, date}]} -> {ok: n}
   {course: {...}} -> {ok: 1}  (an edited or player-added course; see goodCourse_) */
function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ error: 'bad json' }); }
  if (body.course) return saveCourse_(body.course);
  const num = (x, lo, hi) => x === null || x === undefined || x === '' || isNaN(Number(x)) ? '' : Math.min(hi, Math.max(lo, Math.round(Number(x) * 100) / 100));
  const rows = (body.rows || []).slice(0, 12).map(r => ({
    key: clean_(r.key, 60), id: clean_(r.course_id, 160), course: clean_(r.course, 120), player: clean_(r.player, 30),
    gross: num(r.gross, 0, 999), money: num(r.money, -100000, 100000),
    date: /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : '' }))
    .filter(r => r.key && r.id && r.player && r.date && (r.gross === '' || (r.gross >= 18 && r.gross <= 200)) && (r.gross !== '' || r.money !== ''));
  if (!rows.length) return out_({ ok: 0 });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = tab_('Rounds', HEAD), keys = sh.getRange(1, 2, sh.getLastRow(), 1).getValues().map(x => x[0]), now = new Date();
    rows.forEach(r => {
      const line = [now, r.key, r.id, r.course, r.player, r.gross, r.date, r.money], at = keys.indexOf(r.key);
      if (at > 0) sh.getRange(at + 1, 1, 1, line.length).setValues([line]);
      else { sh.appendRow(line); keys.push(r.key); }
    });
    sh.getRange(2, 7, Math.max(1, sh.getLastRow() - 1), 1).setNumberFormat('@');
  } finally { lock.releaseLock(); }
  const ids = [...new Set(rows.map(r => r.id))];
  CacheService.getScriptCache().removeAll(ids.flatMap(id => AGES.flatMap(d => KINDS.map(k => ckey_(id, d, k)))));
  return out_({ ok: rows.length });
}

/* A course must look like one: an id, a name, and pars of 3-6 (18 holes, or nines of 9 for a club). */
function goodCourse_(c) {
  const pars = (p, n) => Array.isArray(p) && p.length === n && p.every(x => Number.isInteger(x) && x >= 3 && x <= 6);
  if (!c || typeof c !== 'object' || !clean_(c.id, 160) || !clean_(c.name, 120)) return false;
  if (/^(liberty|atascocita)/.test(c.id)) return false;   // home courses are verified from the club's own card
  if (Array.isArray(c.nines)) return c.nines.length >= 2 && c.nines.length <= 6 && c.nines.every(n => clean_(n.name, 40) && pars(n.par, 9));
  return pars(c.par, 18);
}
function saveCourse_(c) {
  const json = JSON.stringify(c);
  if (!goodCourse_(c) || json.length > 40000) return out_({ error: 'not a valid course' });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { tab_('Courses', CHEAD).appendRow([new Date(), clean_(c.id, 160), clean_(c.name, 120), json]); }
  finally { lock.releaseLock(); }
  CacheService.getScriptCache().remove('courses');
  return out_({ ok: 1 });
}
