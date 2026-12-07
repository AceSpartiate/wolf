/* Shared data (owner 2026-12-06), all through one Google Sheet web app in the owner's personal account (leaderboard/Code.gs):
   - course leaderboards: lowest gross, most money won, most money lost; scores post on their own when a round is finished
   - shared courses: a scorecard edit or a player-added course is sent up and becomes part of the app for everyone
   Nothing here blocks the app: posts are queued on the phone and sent in the background (retried when signal returns);
   shared courses come from the phone's copy at once and refresh quietly; boards load only when someone opens one. */
export const LB_URL = 'https://script.google.com/macros/s/AKfycbz9tsFCNqZSL2t4VMGNzmmocZ5hxopB3NaJ64GDSTE7OlgX7Lvr-2WXneT1z11SjP83/exec';
const QK = 'wolf.lb.queue', PK = 'wolf.lb.posted', CQ = 'wolf.courseq', SK = 'wolf.shared.v1';
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const post = (body) => fetch(LB_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) });

export const boardKey = (c) => c.id;

/* Call after every change to the round. A player with all 18 holes scored posts a gross score; once EVERY player has all 18,
   each player's money for the round posts too. Re-posted only when something changed; the date stays the day first posted. */
let timer = null;
export function track(S, course, totals) {
  if (!S.rid) S.rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const posted = get(PK, {}), q = get(QK, []), n = S.players.length;
  const done = S.players.map((_, i) => S.holes.every(h => h.scores[i] != null));
  if (!done.some(Boolean)) return;
  const all = n >= 4 && done.every(Boolean), money = all ? totals() : null;
  S.players.forEach((name, i) => {
    if (!name || !name.trim() || !done[i]) return;
    const key = `${S.rid}:${i}`, p = posted[key];
    const row = { key, course_id: boardKey(course), course: course.name, player: name.trim(),
      gross: S.holes.reduce((a, h) => a + h.scores[i], 0), money: money ? Math.round(money[i] * 100) / 100 : null, date: p?.date || today() };
    if (p && ['gross', 'money', 'player', 'course_id'].every(k => p[k] === row[k])) return;
    posted[key] = row;
    q.splice(0, q.length, ...q.filter(r => r.key !== key), row);
  });
  put(PK, posted); put(QK, q);
  clearTimeout(timer); if (q.length) timer = setTimeout(flush, 4000);   // wait out quick score fixes
}

let sending = false;
export async function flush() {
  if (sending || !navigator.onLine) return;
  sending = true; let more = false;
  try {
    const q = get(QK, []);
    if (q.length) {
      const batch = q.slice(0, 12), r = await post({ rows: batch });
      if (r.ok) {   // drop what was sent, unless it changed again while sending
        const sent = new Map(batch.map(x => [x.key, JSON.stringify(x)]));
        const left = get(QK, []).filter(x => sent.get(x.key) !== JSON.stringify(x));
        put(QK, left); cache.clear(); more = left.length > 0;
      }
    }
    const cq = get(CQ, []);
    if (cq.length) {
      const sentC = JSON.stringify(cq[0]), r = await post({ course: cq[0] });
      if (r.ok) { const left = get(CQ, []).filter(x => JSON.stringify(x) !== sentC); put(CQ, left); more = more || left.length > 0; }
    }
  } catch (e) { /* no signal: stays queued */ }
  sending = false;
  if (more) setTimeout(flush, 500);
}
window.addEventListener('online', flush);

const cache = new Map();   // board fetched less than a minute ago: no second wait
export async function fetchBoard(id, days, kind = 'gross') {
  const k = id + '|' + days + '|' + kind, hit = cache.get(k);
  if (hit && Date.now() - hit.t < 60000) return hit.rows;
  const j = await (await fetch(`${LB_URL}?course=${encodeURIComponent(id)}&days=${days}&kind=${kind}`)).json();
  if (j.error) throw new Error(j.error);
  cache.set(k, { t: Date.now(), rows: j.rows });
  return j.rows;
}

/* ---- shared courses ---- */
export const sharedCourses = () => get(SK, { courses: [] }).courses;
export function shareCourse(c) {   // shown on this phone at once, sent up in the background
  const s = get(SK, { courses: [] });
  s.courses = [...s.courses.filter(x => x.id !== c.id), c]; put(SK, s);
  put(CQ, [...get(CQ, []).filter(x => x.id !== c.id), c]);
  setTimeout(flush, 300);
}
export async function refreshShared(onChange) {
  if (!navigator.onLine) return;
  try {
    const j = await (await fetch(`${LB_URL}?courses=1`)).json();
    if (!Array.isArray(j.courses)) return;
    const waiting = get(CQ, []);   // our own edits not sent yet beat the server's older copy
    const courses = [...j.courses.filter(c => !waiting.some(w => w.id === c.id)), ...waiting];
    const before = JSON.stringify(sharedCourses());
    put(SK, { t: Date.now(), courses });
    if (JSON.stringify(courses) !== before) onChange();
  } catch (e) {}
}
