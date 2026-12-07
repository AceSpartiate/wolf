/* Course leaderboards (owner 2026-12-06): every finished 18-hole gross score posts automatically to a shared Google Sheet
   (leaderboard/Code.gs, a web app in the owner's Google account); each course's board shows the lowest 500, filterable by age.
   Nothing here blocks the app: posting is queued on the phone and sent in the background (retried when signal returns);
   the board loads only when someone opens it. */
export const LB_URL = 'https://script.google.com/macros/s/AKfycbz9tsFCNqZSL2t4VMGNzmmocZ5hxopB3NaJ64GDSTE7OlgX7Lvr-2WXneT1z11SjP83/exec';
const QK = 'wolf.lb.queue', PK = 'wolf.lb.posted';
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* A typed-in course's id is made on one phone; key it by name so everyone who types the same course shares a board. */
export const boardKey = (c) => c.src === 'typed' ? 'typed:' + c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : c.id;

/* Call after every change to the round. Players with all 18 holes scored are (re)posted when their score, name or course
   changed; the date stays the day the round was first finished. */
let timer = null;
export function track(S, course) {
  if (!S.rid) S.rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const posted = get(PK, {}), q = get(QK, []);
  S.players.forEach((name, i) => {
    const sc = S.holes.map(h => h.scores[i]);
    if (!name || !name.trim() || sc.some(v => v == null)) return;
    const key = `${S.rid}:${i}`, row = { key, course_id: boardKey(course), course: course.name, player: name.trim(),
      gross: sc.reduce((a, b) => a + b, 0), date: posted[key]?.date || today() };
    const p = posted[key];
    if (p && p.gross === row.gross && p.player === row.player && p.course_id === row.course_id) return;
    posted[key] = row;
    q.splice(0, q.length, ...q.filter(r => r.key !== key), row);
  });
  put(PK, posted); put(QK, q);
  clearTimeout(timer); if (q.length) timer = setTimeout(flush, 4000);   // wait out quick score fixes
}

let sending = false;
export async function flush() {
  const q = get(QK, []);
  if (!q.length || sending || !navigator.onLine || LB_URL.startsWith('PASTE')) return;
  sending = true; let more = false;
  try {
    const batch = q.slice(0, 12);
    const r = await fetch(LB_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ rows: batch }) });
    if (r.ok) {   // drop what was sent, unless it changed again while sending
      const sent = new Map(batch.map(x => [x.key, JSON.stringify(x)]));
      const left = get(QK, []).filter(x => sent.get(x.key) !== JSON.stringify(x));
      put(QK, left); cache.clear(); more = left.length > 0;
    }
  } catch (e) { /* no signal: stays queued */ }
  sending = false;
  if (more) setTimeout(flush, 500);
}
window.addEventListener('online', flush);

const cache = new Map();   // board fetched less than a minute ago: no second wait
export async function fetchBoard(id, days) {
  const k = id + '|' + days, hit = cache.get(k);
  if (hit && Date.now() - hit.t < 60000) return hit.rows;
  const r = await fetch(`${LB_URL}?course=${encodeURIComponent(id)}&days=${days}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  cache.set(k, { t: Date.now(), rows: j.rows });
  return j.rows;
}
