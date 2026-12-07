/* Wolf with Dice: course leaderboards (owner 2026-12-06: "a leaderboard for each course ... Everyone can see ... the top 500
   rounds ... lowest gross round ... the players name, their score, and the date ... Filterable by how old the rounds are",
   storage = a Google Sheet in the owner's Drive, scores post automatically).
   Bound to the sheet "Wolf App Leaderboard"; deployed as a web app (execute as owner, anyone can call). The app (leaderboard.js)
   POSTs finished 18-hole gross scores and GETs one course's board. One row per player per round (key = round id + player
   number), so fixing a score on the phone updates the row instead of adding a second one.
   To remove a bad or fake score: delete its row in the sheet (the board refreshes within a minute). */
const SHEET = 'Rounds';
const HEAD = ['posted', 'key', 'course_id', 'course', 'player', 'gross', 'date'];
const TOP = 500;

function sheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) { sh = ss.insertSheet(SHEET); sh.appendRow(HEAD); sh.setFrozenRows(1); }
  return sh;
}
const out_ = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const clean_ = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

/* GET ?course=<id>&days=<n, 0 = all time>  ->  {rows: [[name, gross, 'YYYY-MM-DD'], ...]} lowest first, at most 500. */
function doGet(e) {
  const p = (e && e.parameter) || {}, id = clean_(p.course, 160), days = Math.max(0, parseInt(p.days, 10) || 0);
  if (!id) return out_({ error: 'course missing' });
  const ck = ckey_(id, days), cache = CacheService.getScriptCache();
  const hit = cache.get(ck);
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  const cut = days ? Utilities.formatDate(new Date(Date.now() - days * 864e5), 'America/Chicago', 'yyyy-MM-dd') : '';
  const v = sheet_().getDataRange().getValues().slice(1);
  const rows = v.filter(r => r[2] === id && (!cut || ds_(r[6]) >= cut))
    .map(r => [r[4], Number(r[5]), ds_(r[6])])
    .sort((a, b) => a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0)).slice(0, TOP);
  const s = JSON.stringify({ rows });
  try { cache.put(ck, s, 60); } catch (err) {}   // a board over the 100 KB cache limit just isn't cached
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}
const AGES = [0, 365, 90, 30];   // the app's filter choices; a new score clears these cached boards for its course
const ckey_ = (id, days) => 'b:' + Utilities.base64EncodeWebSafe(id).slice(0, 200) + ':' + days;
function ds_(d) { return d instanceof Date ? Utilities.formatDate(d, 'America/Chicago', 'yyyy-MM-dd') : String(d).slice(0, 10); }

/* POST (text/plain JSON, so browsers send it without a CORS preflight):
   {rows: [{key, course_id, course, player, gross, date}]}  ->  {ok: n} */
function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ error: 'bad json' }); }
  const rows = (body.rows || []).slice(0, 12).map(r => ({
    key: clean_(r.key, 60), id: clean_(r.course_id, 160), course: clean_(r.course, 120), player: clean_(r.player, 30),
    gross: Math.round(Number(r.gross)), date: /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : '' }))
    .filter(r => r.key && r.id && r.player && r.date && r.gross >= 18 && r.gross <= 200);
  if (!rows.length) return out_({ ok: 0 });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = sheet_(), keys = sh.getRange(1, 2, sh.getLastRow(), 1).getValues().map(x => x[0]);
    const now = new Date();
    rows.forEach(r => {
      const line = [now, r.key, r.id, r.course, r.player, r.gross, r.date], at = keys.indexOf(r.key);
      if (at > 0) sh.getRange(at + 1, 1, 1, line.length).setValues([line]);
      else { sh.appendRow(line); keys.push(r.key); }
    });
    sh.getRange(2, 7, Math.max(1, sh.getLastRow() - 1), 1).setNumberFormat('@');
  } finally { lock.releaseLock(); }
  const ids = [...new Set(rows.map(r => r.id))];
  CacheService.getScriptCache().removeAll(ids.flatMap(id => AGES.map(d => ckey_(id, d))));
  return out_({ ok: rows.length });
}
