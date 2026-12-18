/* Wolf with Dice: phone app UI. Rules live in wolf.js (checked against the Google Sheet); this file only shows and edits a round.
   The round is saved on this phone (localStorage) after every tap, so closing the app or losing signal loses nothing. */
import { scoreRound, PAY } from './wolf.js';
import { LIBERTY, holeVideo, holeYB, greenRead, CREDIT, allCourses, savedCourses, saveCourse, removeCourse, searchCourses, fetchCourse, checkPars, blankCourse } from './courses.js';
import { atascocita, NINE_NAMES, ninePar, ATASC_NAME, ATASC_PLACE } from './atascocita.js';
import { NEARBY, NEARBY_CLUBS } from './nearby.js';
import { track, flush, fetchBoard, boardKey, sharedCourses, shareCourse, refreshShared } from './leaderboard.js';

const KEY = 'wolf.round.v1';
const $app = document.getElementById('app');
const blank = () => Array.from({ length: 18 }, () => ({ die: null, pick: null, bet: null, scores: [] }));
let S = load() || { view: 'setup', players: [], draft: ['', '', '', '', '', ''], tee: 'White/Blue', noDie: 3, pay: [...PAY], acePar: true, holes: blank(), cur: 0 };
let rolling = false;
// Easy-read mode (2026-12-09, owner: "easier for seniors and people with vision issues to read"): bigger everything + stronger
// contrast. A per-phone setting (not part of the round), so it survives new rounds and releases.
const EKEY = 'wolf.easy.v1';
// 12-09 owner: "push it again, it'll get even bigger, and then one more time. After that it cycles back to normal."
// Levels 0 (normal), 1, 2, 3; the Aa button steps 0 -> 1 -> 2 -> 3 -> 0.
const SIZES = ['Normal', 'Big', 'Bigger', 'Biggest'];
const easyLvl = () => Math.max(0, Math.min(3, +localStorage.getItem(EKEY) || 0));
const easyOn = () => easyLvl() > 0;
// Colour schemes (12-09, owner): the ◐ button cycles Normal > High contrast (black on white) > Red ("one of the seniors
// said they can read better with red") > Normal. Night (yellow on black, for glare/cataracts and evenings) is picked in
// Setup. Two switches work with any scheme: colour-blind-safe win/loss colours (blue/orange, not green/red) and bold text.
const HKEY2 = 'wolf.scheme.v1', SCHEMES = { normal: 'Normal', hc: 'High contrast', red: 'Red on white', rb: 'Red on black', night: 'Night' }, CYCLE = ['normal', 'hc', 'red', 'rb'];
if (localStorage.getItem('wolf.hc.v1') === '1' && !localStorage.getItem(HKEY2)) localStorage.setItem(HKEY2, 'hc');
const scheme = () => SCHEMES[localStorage.getItem(HKEY2)] ? localStorage.getItem(HKEY2) : 'normal';
const hcOn = () => scheme() !== 'normal';
let easyOpen = false;
/* Skins money (owner 12-18): Off, a pot (everyone puts in S.skins.pot, the pot is split by skins won; no skins = everyone gets
   it back) or per skin (every other player pays the winner S.skins.per). Same skins as the scorecard: gross, own group, a lone
   low wins, ties = no skin, no carryover. Kept apart from the Wolf money and the leaderboards. Setting carries to new rounds. */
const SKD = { on: false, mode: 'pot', pot: 20, per: 2, out: [] };   // out = lower-case names who said no to skins
let skinsOpen = false;
const skinIn = (name) => !S.skins.out.includes(String(name).trim().toLowerCase());
function skinsMoney() {   // only players who are in: a skin = the lone low among them
  const n = Math.min(S.players.length, 6), sk = S.skins, inn = S.players.slice(0, n).map(skinIn), m = inn.filter(Boolean).length;
  const won = Array(n).fill(0), live = sk.on && m >= 2;
  if (live) S.holes.forEach(h => {
    const sc = h.scores.slice(0, n); if (inn.some((x, i) => x && sc[i] == null)) return;
    const lo = Math.min(...sc.filter((v, i) => inn[i])), who = sc.map((v, i) => inn[i] && v === lo ? i : -1).filter(i => i >= 0);
    if (who.length === 1) won[who[0]]++; });
  const K = won.reduce((a, b) => a + b, 0), each = sk.mode === 'pot' ? (K ? sk.pot * m / K : 0) : sk.per * (m - 1);
  const net = won.map((w, i) => !live || !inn[i] ? 0 : sk.mode === 'pot' ? (K ? w * each - sk.pot : 0) : w * sk.per * (m - 1) - (K - w) * sk.per);
  return { n, m, inn, live, won, K, each, net, dol: wholeDollars(net) };   // dol = whole dollars, still balanced
}
/* Settle up (owner 12-18): Wolf and skins per player, then the fewest payments. "No one is using cents": each pot is rounded
   to whole dollars on its own and still balances (largest remainder; a tie goes the payer's way, so a $7.50 / -$7.50 hole
   becomes $7 / -$7). Totals = rounded Wolf + rounded skins, so every payment is whole dollars. Exact cents stay in the
   hole-by-hole board and the leaderboards. */
function wholeDollars(v) {
  const f = v.map(x => Math.floor(x + 1e-9)); let d = Math.round(-f.reduce((a, b) => a + b, 0) + v.reduce((a, b) => a + b, 0));
  v.map((x, i) => i).sort((a, b) => (v[b] - f[b]) - (v[a] - f[a]) || v[a] - v[b] || a - b).forEach(i => { if (d > 0 && v[i] - f[i] > 1e-9) { f[i]++; d--; } });
  return f;
}
function settleUp() {
  const R = scoreRound(round()), M = skinsMoney(), P = S.players.slice(0, R.n), sk = S.skins.on && M.live;
  const wx = P.map((_, i) => R.totals[i] || 0), sx = P.map((_, i) => sk ? M.net[i] || 0 : 0);
  const wolf = wholeDollars(wx), skins = wholeDollars(sx), tot = P.map((_, i) => wolf[i] + skins[i]);
  const rounded = wx.some((x, i) => Math.abs(x - wolf[i]) > 1e-9) || sx.some((x, i) => Math.abs(x - skins[i]) > 1e-9);
  const cr = tot.map((v, i) => [i, v]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const db = tot.map((v, i) => [i, -v]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const pays = [];
  for (let a = 0, c = 0; a < db.length && c < cr.length;) {
    const x = Math.min(db[a][1], cr[c][1]); pays.push({ from: db[a][0], to: cr[c][0], amt: x });
    db[a][1] -= x; cr[c][1] -= x; if (!db[a][1]) a++; if (!cr[c][1]) c++;
  }
  return { P, sk, wolf, skins, tot, pays, rounded, M };
}
function settleCard() {
  if (S.players.length < 4) return '';
  const X = settleUp(), order = X.P.map((_, i) => i).sort((a, b) => X.tot[b] - X.tot[a]);
  const cell = (v) => `<td class="${cls(v)}">${money(v)}</td>`;
  return `<div class="card settle"><h2>Settle up</h2>
    <table class="grid"><tr><th>Player</th><th>Wolf</th>${X.sk ? '<th>Skins</th><th>Total</th>' : ''}</tr>
    ${order.map(i => `<tr><td>${esc(X.P[i])}</td>${cell(X.wolf[i])}${X.sk ? (X.M.inn[i] ? cell(X.skins[i]) : '<td>–</td>') + `<td class="${cls(X.tot[i])}"><b>${money(X.tot[i])}</b></td>` : ''}</tr>`).join('')}</table>
    <h2 class="sub2">Who pays who</h2>
    ${X.pays.length ? X.pays.map(p => `<div class="lb"><span class="nm"><b>${esc(X.P[p.from])}</b> pays <b>${esc(X.P[p.to])}</b></span><span class="amt">${usd(p.amt)}</span></div>`).join('') : '<p class="hint">Nobody owes anybody.</p>'}
    <p class="hint">Whole dollars${X.rounded ? ', rounded so it still balances (a half dollar goes the payer’s way)' : ''}. Fewest payments that settle everyone.</p></div>`;
}
const skinsSum = () => !S.skins.on ? 'Off' : (S.skins.out.length ? `${S.skins.out.length} out · ` : '') + (S.skins.mode === 'pot' ? `Everyone puts in ${usd(S.skins.pot)}` : `${usd(S.skins.per)} a skin from each player`);
function skinsCard() {
  if (!S.skins.on || S.players.length < 4) return '';
  const M = skinsMoney(), P = S.players.slice(0, M.n), order = P.map((_, i) => i).filter(i => M.inn[i]).sort((a, b) => M.net[b] - M.net[a] || M.won[b] - M.won[a]);
  const pot = S.skins.mode === 'pot';   // pot: big number = payout from the pot (owner 12-18 expected $50 for 4 of 8 skins), net below
  if (!M.live) return `<div class="card"><h2>Skins</h2><p class="hint">Fewer than two players are in, so no skins this round.</p></div>`;
  const note = S.skins.mode === 'pot'
    ? `Pot ${usd(S.skins.pot * M.m)} (${usd(S.skins.pot)} from each of ${M.m}). ${M.K ? `${M.K} skin${M.K > 1 ? 's' : ''}${S.done ? '' : ' so far'}, ${Number.isInteger(M.each) ? usd(M.each) + ' each' : 'about ' + usd(Math.round(M.each)) + ' each, rounded to whole dollars'}.` : `No skins yet. If nobody wins one, everyone gets their ${usd(S.skins.pot)} back.`}`
    : `Each skin: every other player pays the winner ${usd(S.skins.per)} (${usd(M.each)} a skin).`;
  return `<div class="card"><h2>Skins · ${skinsSum()}</h2>${order.map((i, k) => `<div class="lb"><span class="pl">${k + 1}</span>
    <span class="nm">${esc(P[i])}<br><span class="hint" style="margin:0">${M.won[i]} skin${M.won[i] === 1 ? '' : 's'}${pot ? ` · ${M.dol[i] >= 0 ? 'up' : 'down'} ${usd(Math.abs(M.dol[i]))} after the ${usd(S.skins.pot)} in` : ''}</span></span>
    <span class="amt ${pot ? (M.won[i] ? 'pos' : '') : cls(M.dol[i])}">${pot ? usd(M.dol[i] + S.skins.pot) : money(M.dol[i])}</span></div>`).join('')}
    <p class="hint">${note} ${pot ? 'Big number = paid out of the pot. Settle up uses the up/down amount. ' : ''}Lone low gross among the players in wins a hole; ties = no skin.${M.m < M.n ? ` Not playing skins: ${P.filter((_, i) => !M.inn[i]).map(esc).join(', ')}.` : ''}</p></div>`;
}   // Setup's Easy to read card starts folded (owner 12-10: not everyone needs it)
const flag = (k) => localStorage.getItem('wolf.' + k + '.v1') === '1';
const applyHc = () => { const c = document.documentElement.classList, s = scheme();
  c.toggle('hc', s === 'hc' || s === 'red'); c.toggle('red', s === 'red'); c.toggle('night', s === 'night'); c.toggle('rb', s === 'rb');
  c.toggle('cb', flag('cb')); c.toggle('bold', flag('bold')); };
applyHc();
const applyEasy = () => { const c = document.documentElement.classList, l = easyLvl(); c.toggle('easy', l > 0); [1, 2, 3].forEach(k => c.toggle('easy' + k, l === k)); };
applyEasy();

function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
function save() { track(S, course(), () => scoreRound(round()).totals); localStorage.setItem(KEY, JSON.stringify(S)); }   // track: finished rounds post to the course leaderboards
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (v) => v === null || v === undefined ? '' : v > 0 ? `+$${fmt(v)}` : v < 0 ? `−$${fmt(-v)}` : '$0';
const fmt = (v) => Number.isInteger(v) ? v : v.toFixed(2);
const cls = (v) => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
// The round's course (2026-12-05): S.course = null for Liberty (built in), else the whole course object, so a saved round
// keeps its pars even if the course is later edited or removed from the phone.
const course = () => S.course || LIBERTY;
const par = () => course().par;
const NOTEE = { name: '', yards: null, rating: null, slope: null, yds: null, hcp: null };
const tee = () => course().tees.find(t => t.name === S.tee) || course().tees[course().tees === LIBERTY.tees ? 2 : 0] || NOTEE;
const round = () => ({ players: S.players, noDie: S.noDie, holes: S.holes, par: par(), pay: S.pay, acePar: S.acePar });
const TIERS = ['Par or worse', 'Birdie', 'Eagle', 'Albatross', 'Hole in one'];
const usd = (v) => '$' + fmt(v);
const tierName = (k) => k === 4 && S.acePar ? 'Ace on a par 5' : TIERS[k];
const payDefault = () => S.pay.join() === PAY.join() && S.acePar;
const info = (id, label) => `<button class="info" data-act="info" data-id="${id}" aria-label="What is ${label}?">?</button>`;
/* The (?) explanations (owner 2026-12-05: "one of those little circles with a question mark ... tells you what something is"). */
const INFO = {
  money: () => ['How the money works', `<p>Each amount is what <b>one losing player pays</b> on a hole won by a 3-man team, or what a Wolf wins or loses against each other player.</p>
    <p>A 2-man team gets 1½ times as much (shown under each amount). Wolf ×2 and Double/Triple multiply on top.</p>
    <p>Every new round starts back at ${PAY.map(usd).join(' / ')}, with aces paid by par.</p>`],
  acepar: () => ['Pay aces by par', `<p><b>Off:</b> every hole in one pays the Hole in one amount (${usd(S.pay[4])}), whatever the par.</p>
    <p><b>On:</b> a hole in one pays for how far under par it is:<br>par 3 ace = Eagle (${usd(S.pay[2])})<br>par 4 ace = Albatross (${usd(S.pay[3])})<br>par 5 ace = Hole in one (${usd(S.pay[4])})</p>
    <p>It is <b>${S.acePar ? 'on' : 'off'}</b> for this round.</p>`],
};
function greenBox() {
  const d = document.getElementById('dlg'), src = greenRead(course(), S.cur);
  document.getElementById('dlgBody').innerHTML = `<h3 class="dlgh">Hole ${S.cur + 1} green</h3><img class="greenimg" src="${src}" alt="Hole ${S.cur + 1} green: lidar slope map, high is red, low is blue, arrows point downhill">
    <div class="acts"><button data-x="ok">Close</button></div>`;
  d.onclick = (e) => { if (e.target.dataset.x || e.target === d) d.close(); };
  d.showModal();
}
function infoBox(id) {
  const [h, body] = INFO[id](), d = document.getElementById('dlg');
  document.getElementById('dlgBody').innerHTML = `<h3 class="dlgh">${h}</h3><div class="dlgtext">${body}</div><div class="acts"><button data-x="ok">Got it</button></div>`;
  d.onclick = (e) => { if (e.target.dataset.x || e.target === d) d.close(); };
  d.showModal();
}
const parTot = (ps, a = 0, b = 18) => ps.slice(a, b).reduce((x, y) => x + y, 0);
const scored = () => S.holes.some(h => h.scores.some(v => v != null));

function die(n) {
  const P = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] }[n];
  if (!P) return `<svg viewBox="0 0 100 100"><text x="50" y="66" font-size="48" text-anchor="middle" fill="#c5bca5" font-weight="800">?</text></svg>`;
  return `<svg viewBox="0 0 100 100">${P.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="${n === 1 ? '#c0412f' : '#1d2a24'}"/>`).join('')}</svg>`;
}

/* ---------------- views ---------------- */
function render() { renderView(); easyButton(); }
// Easy-read on/off from every screen (owner 12-09: "make it a toggle"): an Aa button in each header, next to its own buttons.
function easyButton() {
  const t = $app.querySelector('.top'); if (!t) return;
  const g = document.createElement('div'); g.className = 'topbtns';
  [...t.children].slice(1).forEach(c => g.appendChild(c));
  g.insertAdjacentHTML('afterbegin', `<button class="iconbtn hcb ${hcOn() ? 'on' : ''}" data-act="hc" aria-label="Colors: ${SCHEMES[scheme()]}. Tap to change">◐</button>`);
  g.insertAdjacentHTML('afterbegin', `<button class="iconbtn aa ${easyOn() ? 'on' : ''}" data-act="easy" aria-label="Text size: ${SIZES[easyLvl()]}. Tap for ${SIZES[(easyLvl() + 1) % 4]}">Aa${easyLvl() ? `<span class="lv">${'+'.repeat(easyLvl())}</span>` : ''}</button>`);
  t.appendChild(g);
}
function renderView() {
  if (S.view === 'setup') return setupView();
  if (S.view === 'board') return boardView();
  if (S.view === 'card') return cardView();
  if (S.view === 'rules') return rulesView();
  if (S.view === 'lb') return lbView();
  if (S.view === 'scard') return SC ? cardView18() : courseView();
  if (S.view === 'course') return courseView();
  if (S.view === 'club') return NC ? clubView() : courseView();
  if (S.view === 'editcourse') return editCourseView();
  if (S.view === 'atasc') return atascView();
  if (S.view === 'rolloff') return rolloffView();
  if (S.view === 'final') return finalView();
  return holeView();
}

function setupView() {
  const inRound = S.players.length >= 4;
  $app.innerHTML = `
  <div class="top"><div><h1>Wolf with Dice</h1><div class="sub">${esc(course().name)}</div></div>
    ${inRound ? '<button class="iconbtn" data-act="view" data-v="hole">Back</button>' : ''}</div>
  <div class="card easycard ${easyOpen ? 'open' : ''}"><button class="easyhead" data-act="easyopen" aria-expanded="${easyOpen}">
    <span><b>Easy to read</b><small>${SIZES[easyLvl()]} text · ${SCHEMES[scheme()]} colors${flag('cb') ? ' · color-blind safe' : ''}${flag('bold') ? ' · bold' : ''}</small></span><i>${easyOpen ? '▴' : '▾'}</i></button>
  ${easyOpen ? `<div class="chips">
    ${SIZES.map((l, k) => `<button class="chip ${easyLvl() === k ? 'on' : ''}" data-act="easyset" data-v="${k}">${l}</button>`).join('')}</div>
    <p class="hint">Bigger text and stronger contrast. The Aa button at the top of every screen steps through these.</p>
    <h2 class="sub2">Colors</h2><div class="chips">
    ${Object.entries(SCHEMES).map(([k, l]) => `<button class="chip sch-${k} ${scheme() === k ? 'on' : ''}" data-act="schemeset" data-v="${k}">${l}</button>`).join('')}</div>
    <p class="hint">High contrast: black on white, best in sun. Red on white or red on black, for players who read red best. Night: yellow on black, less glare. The ◐ button at the top steps Normal, High contrast, Red on white, Red on black.</p>
    <div class="togrow"><div class="nm">Color-blind safe<small>Wins in blue, losses in orange, instead of green and red.</small></div>
      <button class="sw ${flag('cb') ? 'on' : ''}" role="switch" aria-checked="${flag('cb')}" aria-label="Color-blind safe colors" data-act="flag" data-v="cb"></button></div>
    <div class="togrow"><div class="nm">Bold text<small>Heavier letters, easier without readers.</small></div>
      <button class="sw ${flag('bold') ? 'on' : ''}" role="switch" aria-checked="${flag('bold')}" aria-label="Bold text" data-act="flag" data-v="bold"></button></div>` : ''}</div>
  <div class="card"><div class="h2row"><h2>Players, in tee order</h2>
    <button class="mini" data-act="clearnames" ${S.draft.some(x => x.trim()) ? '' : 'disabled'}>Clear names</button></div>
    ${S.draft.map((p, i) => `<div class="field"><span class="num">${i + 1}</span>
      <input data-name="${i}" value="${esc(p)}" placeholder="${i >= 4 ? `Player ${i + 1} (optional)` : 'Player ' + (i + 1)}" autocomplete="off" autocapitalize="words">
      <button class="mv" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''}>▲</button></div>`).join('')}
    <p class="hint">Four, five or six names: the rules switch on their own. The roller rotates in this order.</p></div>
  <div class="card"><div class="h2row"><h2>Course</h2>
    <button class="mini dark" ${course().group === 'atascocita' ? 'data-act="atasc"' : 'data-act="view" data-v="course"'} ${scored() ? 'disabled' : ''}>Change</button></div>
    <div class="cname">${esc(course().name)}</div>
    <p class="hint">${esc(course().place || '')}${course().place ? ' · ' : ''}Par ${parTot(par())}${scored() ? ' · start a new round to change course' : ''}</p>
    <div class="duo"><button class="ghost" data-act="scard" data-cur="1">▦ Scorecard</button><button class="ghost" data-act="view" data-v="lb">🏆 Leaderboards</button></div></div>
  <div class="card"><h2>Tees</h2>
    ${course().tees.length ? `<select data-tee>${course().tees.map(t => `<option ${t.name === tee().name ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
    <p class="hint">${[tee().yards ? tee().yards.toLocaleString() + ' yds' : '', tee().rating ? tee().rating.toFixed(1) + ' / ' + (tee().slope || '?') : ''].filter(Boolean).join(' · ') || 'No yardage for these tees.'}</p>`
    : '<p class="hint" style="margin:0">No tee details for this course. Not needed: the money only uses each hole’s par.</p>'}</div>
  <div class="card"><h2>No-die finish</h2><div class="chips">
    ${[[0, 'Off'], [2, 'Last 2 holes'], [3, 'Last 3 holes']].map(([v, l]) => `<button class="chip ${S.noDie === v ? 'on' : ''}" data-act="nodie" data-v="${v}">${l}</button>`).join('')}</div>
    <p class="hint">${S.noDie ? `On ${S.noDie === 3 ? '16–18' : '17–18'} there is no die: the most-down player picks and sets the bet.` : 'Every hole uses the die.'}</p></div>
  <div class="card easycard ${skinsOpen ? 'open' : ''}"><button class="easyhead" data-act="skinsopen" aria-expanded="${skinsOpen}">
    <span><b>Skins</b><small>${skinsSum()}</small></span><i>${skinsOpen ? '▴' : '▾'}</i></button>
  ${skinsOpen ? `<div class="togrow"><div class="nm">Play skins for money<small>A lone low gross score wins the hole. Ties: no skin.</small></div>
      <button class="sw ${S.skins.on ? 'on' : ''}" role="switch" aria-checked="${S.skins.on}" aria-label="Play skins for money" data-act="skinson"></button></div>
    ${S.skins.on ? `<div class="chips">${[['pot', 'Everyone puts in'], ['per', 'Pay per skin']].map(([v, l]) => `<button class="chip ${S.skins.mode === v ? 'on' : ''}" data-act="skinmode" data-v="${v}">${l}</button>`).join('')}</div>
    <div class="srow"><div class="nm">${S.skins.mode === 'pot' ? 'Each player puts in' : 'Each skin is worth'}<small>${S.skins.mode === 'pot' ? 'The pot is split by skins won' : 'from every other player'}</small></div>
      <button class="step" data-act="skinamt" data-d="-1" aria-label="Less">−</button>
      <div class="sv pay">${usd(S.skins.mode === 'pot' ? S.skins.pot : S.skins.per)}</div>
      <button class="step" data-act="skinamt" data-d="1" aria-label="More">+</button></div>
    <h2 class="sub2">Who's in</h2><div class="chips">${S.draft.map(x => x.trim()).filter(Boolean).map(nm => `<button class="chip ${skinIn(nm) ? 'on' : ''}" data-act="skinwho" data-n="${esc(nm)}" aria-pressed="${skinIn(nm)}">${skinIn(nm) ? '✓ ' : ''}${esc(nm)}</button>`).join('') || '<span class="hint" style="margin:0">Type the players’ names first.</span>'}</div>
    <p class="hint">Skins are optional: tap a name to take that player out (or back in). Only players in can win or pay a skin.</p>
    <p class="hint">${S.skins.mode === 'pot' ? `With 4 players a ${usd(S.skins.pot)} buy-in is a ${usd(S.skins.pot * 4)} pot; 5 skins would be ${usd(S.skins.pot * 4 / 5)} each. No skins at all: everyone gets their money back.` : `With 4 players a skin wins ${usd(S.skins.per * 3)}: ${usd(S.skins.per)} from each of the other three.`}</p>` : ''}` : ''}</div>
  <div class="card"><div class="h2row"><h2 class="withinfo">Money per player ${info('money', 'the money')}</h2>
    <button class="mini" data-act="payreset" ${payDefault() ? 'disabled' : ''}>Reset</button></div>
    ${TIERS.map((l, k) => `<div class="srow"><div class="nm">${tierName(k)}<small>2-man team ${usd(S.pay[k] * 1.5)}</small></div>
      <button class="step" data-act="pay" data-k="${k}" data-d="-1" aria-label="Less">−</button>
      <div class="sv pay">${usd(S.pay[k])}</div>
      <button class="step" data-act="pay" data-k="${k}" data-d="1" aria-label="More">+</button></div>`).join('')}
    <div class="togrow"><div class="nm">Pay aces by par ${info('acepar', 'pay aces by par')}
      <small>${S.acePar ? 'Par 3 ace pays as an eagle, par 4 as an albatross' : 'Every ace pays the Hole in one amount'}</small></div>
      <button class="sw ${S.acePar ? 'on' : ''}" role="switch" aria-checked="${S.acePar}" aria-label="Pay aces by par" data-act="acepar"></button></div>
    <p class="hint">New rounds start back at ${PAY.map(usd).join(' / ')}.</p></div>
  <button class="primary" data-act="start">${inRound ? 'Save and go back' : 'Start round'}</button>
  ${inRound ? '<button class="ghost" data-act="newround">New round (clears scores)</button>' : ''}
  <button class="ghost" data-act="view" data-v="rules">How the game works</button>`;
}

/* Roll-off (owner 12-11): players tied for most down on a no-die hole roll for it. Tap which tied player calls (same chips
   as the overrule), they call Evens or Odds (the other gets the rest), one roll (app die or the number you rolled) decides.
   Three or more tied = knockout pairs in tee order: the winner rolls off against the next tied player. The winner picks on
   that hole only; the next hole re-checks the money. Kept per hole in H.ro = { tied, steps: [{ caller, call, roll }], win };
   the winner goes into H.die (the overrule field), so the rules engine needs nothing new. */
const parity = (k) => k % 2 ? 'odd' : 'even';
const roStale = (h, H) => !!H.ro && H.ro.tied.join() !== h.tied.join();
function roPlay(h, H) {
  const st = H.ro && !roStale(h, H) ? H.ro.steps : [], out = [];
  let champ = h.tied[0];
  for (let k = 1; k < h.tied.length; k++) {
    const s = st[k - 1] || {}, a = champ, b = h.tied[k];
    const win = s.roll ? (parity(s.roll) === s.call ? s.caller : s.caller === a ? b : a) : 0;
    out.push({ a, b, caller: s.caller || 0, call: s.call || null, roll: s.roll || 0, win });
    if (!win) return { steps: out, win: 0 };
    champ = win;
  }
  return { steps: out, win: champ };
}
function roStep(h, H, f) {   // change the current pair's step, starting the roll-off fresh if the tie changed
  if (!H.ro || roStale(h, H)) H.ro = { tied: h.tied.slice(), steps: [], win: 0 };
  const G = roPlay(h, H), k = G.steps.findIndex(x => !x.win); if (k < 0) return;
  H.ro.steps[k] = { ...(H.ro.steps[k] || { caller: 0, call: null, roll: 0 }) }; f(H.ro.steps[k]);
  H.ro.steps.length = k + 1;
  const W = roPlay(h, H).win;
  if (W) { if (H.die !== W) H.pick = null; H.die = W; H.ro.win = W; H.roSkip = false; }
}
function rolloffView() {
  const R = scoreRound(round()), h = R.holes[S.cur], H = S.holes[S.cur], P = S.players, nm = (i) => esc(P[i - 1]);
  if (!h.tied.length) { S.view = 'hole'; return holeView(); }
  const G = roPlay(h, H), cur = G.steps.find(x => !x.win), many = h.tied.length > 2;
  const down = R.holes.slice(0, S.cur).reduce((t, x) => t + (x.money[h.tied[0] - 1] || 0), 0);
  let html = `<div class="top"><div><h1>Roll-off</h1><div class="sub">Hole ${S.cur + 1} · tied for most down</div></div>
    <button class="iconbtn" data-act="view" data-v="hole">Hole ${S.cur + 1}</button></div>
  <div class="card"><h2>Tied at ${money(down)}</h2><p class="rotied">${h.tied.map(nm).join(' · ')}</p>
    <p class="hint">${many ? 'Knockout: the first two roll off, then the winner rolls off against the next one, until one is left.' : 'One roll decides.'} The winner picks on this hole only.</p></div>`;
  G.steps.filter(x => x.win).forEach((x, k) => { html += `<div class="card rodone"><h2>${many ? `Roll ${k + 1}: ` : ''}${nm(x.a)} vs ${nm(x.b)}</h2>
    <p style="margin:0">${nm(x.caller)} called ${x.call}s. Rolled <b>${x.roll}</b>, ${parity(x.roll)}: <b>${nm(x.win)} wins</b>.</p></div>`; });
  if (cur) {
    const k = G.steps.indexOf(cur), other = cur.caller === cur.a ? cur.b : cur.a;
    html += `<div class="card"><h2>${many ? `Roll ${k + 1} of ${G.steps.length}: ` : ''}${nm(cur.a)} vs ${nm(cur.b)}</h2>
      <p class="hint" style="margin:0 0 8px">Who calls evens or odds?</p>
      <div class="chips">${[cur.a, cur.b].map(i => `<button class="chip ${cur.caller === i ? 'on' : ''}" data-act="rocaller" data-k="${i}">${nm(i)}</button>`).join('')}</div>
      ${cur.caller ? `<p class="hint" style="margin:14px 0 8px">${nm(cur.caller)} calls</p><div class="chips">
        ${['even', 'odd'].map(v => `<button class="chip ${cur.call === v ? 'on' : ''}" data-act="rocall" data-v="${v}">${v === 'even' ? 'Evens' : 'Odds'}</button>`).join('')}</div>
        ${cur.call ? `<p class="hint">${nm(other)} gets ${cur.call === 'even' ? 'odds' : 'evens'}.</p>` : ''}` : ''}</div>`;
    if (cur.call) html += `<div class="card"><h2>Roll</h2>
      <div class="dierow"><div class="bigdie ${rolling ? 'rolling' : ''}" id="bigdie">${die(null)}</div>
        <button class="rollbtn" data-act="roroll" ${rolling ? 'disabled' : ''}>🎲 Roll for me</button></div>
      <p class="or">or tap the number you rolled</p>
      <div class="faces">${[1, 2, 3, 4, 5, 6].map(k => `<button data-act="rodie" data-k="${k}" aria-label="${k}">${die(k)}</button>`).join('')}</div></div>`;
  } else html += `<div class="card result"><div class="big">${nm(G.win)} picks on hole ${S.cur + 1}</div></div>
    <button class="primary" data-act="view" data-v="hole">Go to hole ${S.cur + 1}</button>`;
  if (H.ro && H.ro.steps.length && !roStale(h, H)) html += `<button class="ghost" data-act="roredo">Start the roll-off over</button>`;
  if (!G.win) html += `<button class="ghost" data-act="roskip">Skip it: next in tee order picks</button>`;
  $app.innerHTML = html;
}

/* Finish round (owner 12-11): a button on the money board and on hole 18, with a confirm. A finished round is locked
   (any change asks to reopen it first), shows Final results, and sends its leaderboard rows at once. Finishing early
   (rain, dark) is allowed; only players with all 18 holes post to the leaderboards, as before. */
const fdate = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };
function finalView() {
  if (!S.done) { S.view = 'hole'; return holeView(); }
  const R = scoreRound(round()), n = R.n, P = S.players.slice(0, n);
  const order = P.map((p, i) => i).sort((a, b) => R.totals[b] - R.totals[a]), WD = wholeDollars(P.map((_, i) => R.totals[i] || 0));
  const played = R.holes.filter(h => h.winner).length;
  const full = P.map((_, i) => S.holes.every(h => h.scores[i] != null));
  const gross = P.map((_, i) => S.holes.reduce((s, h) => s + (h.scores[i] || 0), 0));
  const toPar = (i) => { const d = gross[i] - parTot(par()); return d === 0 ? 'E' : d > 0 ? '+' + d : String(d); };
  const lbNote = full.every(Boolean) ? 'Gross and money go to the course leaderboards (sent as soon as the phone has signal).'
    : full.some(Boolean) ? 'Gross goes to the leaderboards for players with all 18 holes. Money posts only when everyone has all 18.'
    : 'Rounds stopped early don’t post to the leaderboards.';
  $app.innerHTML = `<div class="top"><div><h1>Final results</h1><div class="sub">${esc(course().name)} · ${fdate(S.done)}</div></div>
    <button class="iconbtn" data-act="view" data-v="hole">Holes</button></div>
  ${settleCard()}
  <div class="card"><h2>${S.skins.on && skinsMoney().live ? 'Wolf game' : 'Round finished'}${played < 18 ? ` · ${played} of 18 holes settled` : ''}</h2>
    ${order.map((i, k) => `<div class="lb"><span class="pl">${k + 1}</span><span class="nm">${esc(P[i])}<br><span class="hint" style="margin:0">${gross[i] ? gross[i] + ' strokes' + (full[i] ? ` (${toPar(i)})` : '') : ''}</span></span>
      <span class="amt ${cls(WD[i])}">${money(WD[i])}</span></div>`).join('')}
    <div class="okline">${R.balanced ? '✓ Money check: balanced' : '⚠ Money check is off'}</div></div>
  ${skinsCard()}
  <p class="hint onbg" style="color:#b9c9bf;text-align:center">${lbNote}</p>
  <button class="ghost" data-act="view" data-v="card">Scorecard &amp; gross standings</button>
  <button class="ghost" data-act="view" data-v="board">Money hole by hole</button>
  <button class="ghost" data-act="view" data-v="lb">🏆 Leaderboards</button>
  <button class="ghost" data-act="reopen">Reopen round (fix a score)</button>
  <button class="ghost" data-act="newround">New round</button>`;
}

function holeView() {
  const R = scoreRound(round()), h = R.holes[S.cur], H = S.holes[S.cur], n = R.n, T = tee(), P = S.players;
  const name = (i) => esc(P[i - 1]);
  let html = `<div class="top"><div><h1>Wolf with Dice</h1><div class="sub">${T.name ? esc(T.name) + ' tees' : esc(course().name)}</div></div>
    <button class="iconbtn" data-act="view" data-v="setup">Setup</button></div>
  <div class="strip">${R.holes.map((x, i) => `<button data-act="go" data-i="${i}" class="${i === S.cur ? 'cur' : x.winner ? 'done' : ''}">${i + 1}</button>`).join('')}</div>
  ${S.done ? `<button class="donebar" data-act="view" data-v="final">✓ Round finished · Final results ▶</button>` : ''}
  <div class="hero"><div class="no">${h.hole}<small>Par ${h.par}</small></div>
    <div class="facts">${T.yds ? `<span><b>${T.yds[S.cur]}</b>yds</span>` : ''}${T.hcp ? `<span><b>${T.hcp[S.cur]}</b>hcp</span>` : ''}</div>
    <div class="roller"><div class="lab">${h.last3 ? 'Picks' : 'Rolls'}</div><div class="who">${name(h.roller)}</div></div>
    ${holeVideo(course(), S.cur) || greenRead(course(), S.cur) ? `<div class="pills">${holeVideo(course(), S.cur) ? `<a class="vid" href="https://youtu.be/${holeVideo(course(), S.cur)}" target="_blank" rel="noopener"><span class="pl"></span><span class="t">How to play it<small>Hole guide video</small></span></a>` : ''}
      ${holeYB(course(), S.cur) ? `<a class="vid" href="https://youtu.be/${holeYB(course(), S.cur)}" target="_blank" rel="noopener"><span class="pl"></span><span class="t">Exact numbers<small>Yardage book video</small></span></a>` : ''}
      ${greenRead(course(), S.cur) ? `<button class="vid gr" data-act="green"><span class="pl gpl"></span><span class="t">Green read<small>Lidar slopes</small></span></button>` : ''}</div>` : ''}
    ${h.last3 ? `<span class="tag">Last ${S.noDie} · no die${h.tie ? ' · tie for most down' : ''}</span>` : ''}</div>`;

  if (!h.last3) {
    const d = H.die, why = d == null ? 'Roll the app’s die, or tap what you rolled.'
      : d === h.roller ? `Rolled own number: <b>forced Wolf</b>, ½ stroke, no double.`
      : h.picks ? (n === 4 && d === 5 ? `Rolled 5: ${name(h.roller)} takes or passes on each player right after that player’s tee shot.` : `Rolled 6: ${name(h.roller)} sees every tee shot, then picks.`)
      : `Partner: <b>${name(d)}</b>.`;
    html += `<div class="card"><h2>Die</h2>
      <div class="dierow"><div class="bigdie ${rolling ? 'rolling' : ''}" id="bigdie">${die(d)}</div>
        <button class="rollbtn" data-act="roll" ${rolling ? 'disabled' : ''}>🎲 Roll for me</button></div>
      <p class="or">or tap the number you rolled</p>
      <div class="faces">${[1, 2, 3, 4, 5, 6].map(k => `<button data-act="die" data-k="${k}" class="${d === k ? 'on' : ''}" aria-label="${k}">${die(k)}</button>`).join('')}</div>
      <p class="hint">${why}</p></div>`;
  } else {
    const G = h.tied.length ? roPlay(h, H) : null, won = G && G.win && H.die === G.win && !roStale(h, H);
    const ro = !h.tied.length ? '' : won ? `<div class="robox"><span>${name(G.win)} won the roll-off.</span><button class="chip" data-act="view" data-v="rolloff">See it</button></div>`
      : roStale(h, H) && H.ro.win && H.die === H.ro.win ? `<div class="robox warn"><span>⚠ Money before this hole changed. Tied now: ${h.tied.map(name).join(' · ')}.</span><button class="chip" data-act="roredo">Redo roll-off</button></div>`
      : `<div class="robox"><span>Tied for most down: ${h.tied.map(name).join(' · ')}.</span><button class="chip on" data-act="view" data-v="rolloff">Roll off</button></div>`;
    html += `<div class="card"><h2>Who picks</h2>${ro}
      <p class="hint" style="margin:0 0 10px">${name(h.roller)} ${won ? 'won the roll-off' : H.die ? 'was chosen by hand' : 'is the most money down' + (h.tie ? ' (tied: next in tee order after the last roller)' : '')}.</p>
      <div class="chips"><button class="chip ${!H.die ? 'on' : ''}" data-act="over" data-k="0">Auto</button>
      ${P.slice(0, n).map((p, i) => `<button class="chip ${H.die === i + 1 ? 'on' : ''}" data-act="over" data-k="${i + 1}">${esc(p)}</button>`).join('')}</div>
      <p class="hint">Tap a name to overrule it (coin flip, etc.).</p></div>`;
  }

  if (h.picks) {
    html += `<div class="card"><h2>${name(h.roller)} picks</h2><div class="chips">
      ${P.slice(0, n).map((p, i) => i + 1 === h.roller ? '' : `<button class="chip ${H.pick === p ? 'on' : ''}" data-act="pick" data-p="${esc(p)}">${esc(p)}</button>`).join('')}
      <button class="chip wolf ${H.pick === 'Wolf' ? 'on' : ''}" data-act="pick" data-p="Wolf">🐺 Wolf ×2</button>
      <button class="chip wolf ${H.pick === 'Wolf (forgot)' ? 'on' : ''}" data-act="pick" data-p="Wolf (forgot)">Forgot to pick</button></div>
      <p class="hint">Forgot to pick = left the tee without choosing: alone, no double, no ½ stroke.</p></div>`;
  }
  if (h.last3) {
    const opts = h.hole === 18 ? ['Regular', 'Double', 'Triple'] : h.hole === 17 || n >= 5 ? ['Regular', 'Double'] : ['Regular'];
    html += `<div class="card"><h2>Bet</h2><div class="chips">${opts.map(o => `<button class="chip ${(H.bet || 'Regular') === o ? 'on' : ''}" data-act="bet" data-b="${o}">${o}</button>`).join('')}</div>
      ${opts.length === 1 ? '<p class="hint">No Double on 16 with four players.</p>' : ''}</div>`;
  }

  if (h.mode && h.valid) {
    const side = [h.roller, h.partner].filter(Boolean), others = P.slice(0, n).map((p, i) => i + 1).filter(i => !side.includes(i));
    const tag = (h.mode === 'VW' ? ' 🐺×2' : h.mode === 'FW' ? ' 🐺 ½' : h.mode === 'FW2' ? ' 🐺' : '') + (h.betX > 1 ? (h.betX === 2 ? ' · Double' : ' · Triple') : '');
    html += `<div class="teams"><div class="team r">${side.map(name).join(' + ')}${tag}</div><div class="vs">VS</div><div class="team">${others.map(name).join(' + ')}</div></div><div style="height:12px"></div>`;
  }

  const onSide = (i) => i === h.roller || i === h.partner;
  html += `<div class="card"><h2>Scores</h2>${P.slice(0, n).map((p, i) => {
    const v = H.scores[i], rel = v == null ? '' : v - h.par;
    const rl = v == null ? '' : rel === 0 ? 'par' : rel < 0 ? (rel === -1 ? 'birdie' : rel === -2 ? 'eagle' : rel) : '+' + rel;
    return `<div class="srow ${h.mode && h.valid && onSide(i + 1) ? 'side' : ''}"><div class="nm">${esc(p)}</div>
      <button class="step" data-act="sc" data-i="${i}" data-d="-1">−</button>
      <div class="sv ${v == null ? 'empty' : ''}">${v == null ? '–' : v}<span class="rel ${rel < 0 ? 'bird' : rel > 0 ? 'bog' : ''}">${rl}</span></div>
      <button class="step" data-act="sc" data-i="${i}" data-d="1">+</button></div>`;
  }).join('')}<p class="hint">First tap sets par. Below 1 clears the score.</p></div>`;

  if (h.winner) {
    html += `<div class="card result"><div class="big">${esc(h.label)}</div>
      <div class="money">${P.slice(0, n).map((p, i) => `<div>${esc(p)}<b class="${cls(h.money[i])}">${money(h.money[i])}</b></div>`).join('')}</div></div>`;
  } else {
    const need = !h.valid && (H.die != null || h.last3) && h.picks && !H.pick ? `Waiting on ${name(h.roller)}’s pick.` : !h.mode ? (h.last3 ? '' : 'Waiting on the die.') : !h.allIn ? 'Money shows when every score is in.' : '';
    if (need) html += `<p class="hint onbg" style="color:#b9c9bf;text-align:center">${need}</p>`;
  }
  if (S.cur === 17 && !S.done) html += `<button class="primary finish" data-act="finish">Finish round</button>`;
  html += `<div class="bar"><div class="in"><button data-act="go" data-i="${S.cur - 1}" ${S.cur === 0 ? 'disabled' : ''}>◀</button>
    <button data-act="view" data-v="board"><span class="dl">$ </span>Board</button>
    <button data-act="view" data-v="card">Card</button>
    <button class="go" data-act="go" data-i="${S.cur + 1}" ${S.cur === 17 ? 'disabled' : ''}>Hole ${Math.min(S.cur + 2, 18)}<span class="dl"> ▶</span></button></div></div>`;
  $app.innerHTML = html;
  const cur = $app.querySelector('.strip .cur'); if (cur) cur.parentNode.scrollLeft = cur.offsetLeft - 120;
}

function boardView() {
  const R = scoreRound(round()), n = R.n, P = S.players.slice(0, n);
  const order = P.map((p, i) => i).sort((a, b) => R.totals[b] - R.totals[a]);
  const played = R.holes.filter(h => h.winner).length, gross = P.map((_, i) => S.holes.reduce((s, h) => s + (h.scores[i] || 0), 0));
  $app.innerHTML = `<div class="top"><div><h1>Money board</h1><div class="sub">${played} of 18 holes settled</div></div>
    <button class="iconbtn" data-act="view" data-v="hole">Back to hole ${S.cur + 1}</button></div>
  <div class="card">${order.map((i, k) => `<div class="lb"><span class="pl">${k + 1}</span><span class="nm">${esc(P[i])}<br><span class="hint" style="margin:0">${gross[i] ? gross[i] + ' strokes' : ''}</span></span>
    <span class="amt ${cls(R.totals[i])}">${money(R.totals[i])}</span></div>`).join('')}
    <div class="okline">${R.balanced ? '✓ Money check: balanced' : '⚠ Money check is off'}</div></div>
  <div class="card"><h2>Hole by hole</h2><table class="grid"><tr><th>#</th>${P.map(p => `<th>${esc(p.slice(0, 6))}</th>`).join('')}</tr>
    ${R.holes.map((h, i) => `<tr data-act="go" data-i="${i}"><td>${h.hole}</td>${P.map((_, k) => `<td class="${cls(h.money[k])}">${money(h.money[k])}</td>`).join('')}</tr>`).join('')}</table></div>
  ${skinsCard()}
  ${settleCard()}
  <button class="ghost" data-act="view" data-v="card">Scorecard &amp; gross standings</button>
  <button class="ghost" data-act="view" data-v="rules">How the game works</button>
  ${S.done ? '<button class="ghost" data-act="view" data-v="final">Final results</button>' : '<button class="primary finish" data-act="finish">Finish round</button>'}
  <button class="ghost" data-act="newround">New round</button>`;
}

/* Gross standings + a normal scorecard. Each hole's low score is ringed; a lone low (gross skin, ties = no skin, owner
   2026-12-04) is gold and named in the Low column, so groups can compare lows phone to phone. */
function gross() {
  const n = Math.min(S.players.length, 6), P = S.players.slice(0, n);
  return P.map((name, i) => {
    let st = 0, pp = 0, thru = 0; const ps = par();
    S.holes.forEach((h, k) => { const v = h.scores[i]; if (v != null) { st += v; pp += ps[k]; thru++; } });
    return { i, name, st, toPar: st - pp, thru };
  });
}
const toPar = (v) => v === 0 ? 'E' : v > 0 ? '+' + v : '−' + -v;
function lowOf(k, n) {
  const sc = S.holes[k].scores.slice(0, n);
  if (sc.length < n || sc.some(v => v == null)) return null;   // wait for the whole group
  const lo = Math.min(...sc), who = sc.map((v, i) => v === lo ? i : -1).filter(i => i >= 0);
  return { lo, who, skin: who.length === 1 ? who[0] : null };
}
function cardView() {
  const G = gross(), n = G.length, P = G.map(g => g.name);
  const order = [...G].filter(g => g.thru).sort((a, b) => a.toPar - b.toPar || b.thru - a.thru);
  const skins = P.map(() => 0);
  const row = (k) => {
    const L = lowOf(k, n); if (L && L.skin !== null) skins[L.skin]++;
    return `<tr data-act="go" data-i="${k}"><td>${k + 1}</td><td class="par">${par()[k]}</td>${P.map((_, i) => {
      const v = S.holes[k].scores[i], c = v == null ? '' : v < par()[k] - 1 ? 'eg' : v < par()[k] ? 'bd' : v > par()[k] + 1 ? 'db' : v > par()[k] ? 'bg' : '';
      const lo = L && L.who.includes(i) ? (L.skin === i ? ' skin' : ' low') : '';
      return `<td><span class="sc ${c}${lo}">${v ?? ''}</span></td>`; }).join('')}
      <td class="lowc">${!L ? '' : L.skin !== null ? `<b>${L.lo}</b> ${esc(P[L.skin].slice(0, 6))}` : `${L.lo} tie`}</td></tr>`;
  };
  const sum = (a, b, label) => `<tr class="tot"><td>${label}</td><td class="par">${parTot(par(), a, b)}</td>${P.map((_, i) => {
    const v = S.holes.slice(a, b).map(h => h.scores[i]).filter(x => x != null); return `<td>${v.length ? v.reduce((x, y) => x + y, 0) : ''}</td>`; }).join('')}<td></td></tr>`;
  const body = [...Array(9).keys()].map(row).join('') + sum(0, 9, 'Out') + [...Array(9).keys()].map(k => row(k + 9)).join('') + sum(9, 18, 'In') + sum(0, 18, 'Tot');
  $app.innerHTML = `<div class="top"><div><h1>Scorecard</h1><div class="sub">${tee().name ? esc(tee().name) + ' tees · ' : ''}gross</div></div>
    <button class="iconbtn" data-act="view" data-v="hole">Back to hole ${S.cur + 1}</button></div>
  <div class="card"><h2>Gross standings</h2>${order.length ? order.map((g, k) => `<div class="lb"><span class="pl">${k + 1}</span>
    <span class="nm">${esc(g.name)}<br><span class="hint" style="margin:0">${g.st} strokes · thru ${g.thru}</span></span>
    <span class="amt">${toPar(g.toPar)}</span></div>`).join('') : '<p class="hint">No scores yet.</p>'}</div>
  <div class="card"><table class="grid card18"><tr><th>#</th><th class="par">Par</th>${P.map(p => `<th>${esc(p.slice(0, 5))}</th>`).join('')}<th>Low</th></tr>${body}
    <tr class="tot"><td colspan="2">Skins</td>${P.map((_, i) => `<td>${(S.skins.on && skinsMoney().live ? (skinsMoney().inn[i] ? skinsMoney().won[i] : '–') : skins[i]) || ''}</td>`).join('')}<td></td></tr>
    ${S.skins.on ? (() => { const M = skinsMoney(); return `<tr class="tot"><td colspan="2">Skins $</td>${P.map((_, i) => `<td class="${cls(M.dol[i])}">${M.inn[i] ? money(M.dol[i]) : '–'}</td>`).join('')}<td></td></tr>`; })() : ''}</table>
    <p class="hint"><span class="sc skin">4</span> lone low = skin &nbsp; <span class="sc low">4</span> tied low = no skin. Low column: compare with the other groups.${S.skins.on && S.skins.out.length ? ' Skins rows count only the players in skins (– = out), so they can differ from the gold marks.' : ''}</p></div>
  <button class="ghost" data-act="view" data-v="board">$ Money board</button>
  <button class="ghost" data-act="view" data-v="lb">🏆 Course leaderboards</button>`;
}

/* Course leaderboards (leaderboard.js): everyone's rounds at this course, top 500: lowest gross, most money won, most lost.
   LBV is not saved. */
const AGES = [[0, 'All time'], [365, 'Past year'], [90, '90 days'], [30, '30 days']];
const KINDS = [['gross', 'Low gross'], ['won', 'Most won'], ['lost', 'Most lost']];
let LBV = { days: 0, kind: 'gross', key: '', rows: null, err: '' };
const lbDate = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
function lbView() {
  const c = course(), key = [boardKey(c), LBV.days, LBV.kind].join('|');
  if (LBV.key !== key) { LBV = { ...LBV, key, rows: null, err: '' }; loadBoard(key); }
  const val = (v) => LBV.kind === 'gross' ? v : `<span class="${cls(v)}">${money(v)}</span>`;
  $app.innerHTML = `<div class="top"><div><h1>Leaderboards</h1><div class="sub">${esc(c.name)}</div></div>
    <button class="iconbtn" data-act="back">Back</button></div>
  <div class="chips lbkinds">${KINDS.map(([k, l]) => `<button class="chip ${LBV.kind === k ? 'on' : ''}" data-act="lbkind" data-k="${k}">${l}</button>`).join('')}</div>
  <div class="chips lbchips">${AGES.map(([d, l]) => `<button class="chip ${LBV.days === d ? 'on' : ''}" data-act="lbdays" data-d="${d}">${l}</button>`).join('')}</div>
  <div class="card">${LBV.err ? `<p class="warn">${esc(LBV.err)}</p>` : !LBV.rows ? '<p class="hint" style="margin:0">Loading…</p>'
    : LBV.rows.length ? LBV.rows.map(([n, g, d], k) => `<div class="lb"><span class="pl">${k + 1}</span><span class="nm">${esc(n)}<br>
      <span class="hint" style="margin:0">${lbDate(d)}</span></span><span class="amt">${val(g)}</span></div>`).join('')
    : `<p class="hint" style="margin:0">${LBV.kind === 'gross' ? 'No rounds here yet.' : LBV.kind === 'won' ? 'Nobody has won money here yet.' : 'Nobody has lost money here yet.'}</p>`}</div>
  <p class="hint onbg" style="color:#b9c9bf">Every finished round in this app posts here on its own: gross when a player has all 18 holes, money once the whole group has. One round per line. Top 500 shown.</p>`;
}
async function loadBoard(key) {
  const [id, days, kind] = key.split('|');
  try { const rows = await fetchBoard(id, +days, kind); if (LBV.key === key) LBV = { ...LBV, rows }; }
  catch (e) { if (LBV.key === key) LBV = { ...LBV, err: navigator.onLine ? 'Could not load the leaderboard. Try again in a minute.' : 'No signal: the leaderboard needs the internet.' }; }
  if (S.view === 'lb' && LBV.key === key) render();
}

/* ---------------- scorecards (owner 2026-12-06: "Players should be able to navigate to a scorecard where they can then edit
   the scorecard ... saved and updated for everyone") ----------------
   SC = { id, club, pair, tee, d }: d = the edit draft (null = just looking). One view for an 18-hole course and for a club's
   nines (each nine its own table). Liberty and Atascocita are view-only: their cards come from the club's own scorecard. */
let SC = null;
const teeSex = (name) => /women/i.test(name) ? 'F' : 'M';
const NOTEE_NAME = 'Tees';
function openCard(ds) {
  let id = ds.id, club = !!ds.club, pair = null;
  if (ds.cur) { const c = course(); if (c.group === 'atascocita') pair = c; else if (c.group) { id = c.group; club = true; } else id = c.id; }
  if (!pair && !club && id === 'atascocita') pair = atascocita(AT.f, AT.b);
  SC = { id, club, pair, tee: '', d: null, back: S.view };
  const T = cardTarget(); const names = teeNames(T);
  SC.tee = names.includes(S.tee) ? S.tee : names.find(n => /white/i.test(n) && !/women/i.test(n)) || names[0] || NOTEE_NAME;
  S.view = 'scard'; window.scrollTo(0, 0);
}
function cardTarget() {
  if (SC.pair) return SC.pair;
  if (SC.club) return CL().find(x => x.id === SC.id);
  return courseItems().find(x => x.id === SC.id && x.c)?.c || (course().id === SC.id ? course() : LIBERTY);
}
const canEdit = (T) => !SC.pair && T.id !== LIBERTY.id;
const teeNames = (T) => T.nines ? [...new Set(T.nines.flatMap(n => n.tees.map(t => t.name)))] : T.tees.map(t => t.name);
const parts = (T) => T.nines ? T.nines.map(n => ({ key: n.name, title: n.name, par: n.par, holes: 9, nine: n })) : [{ key: '', title: '', par: T.par, holes: 18 }];
function rankOf(order, n) { if (!order) return Array(n).fill(''); const r = Array(n).fill(''); order.forEach((i, k) => { r[i] = k + 1; }); return r; }
function hcpOf(T, p, sex) {   // hole handicap ranks for one part ('' = unknown)
  if (p.nine) return rankOf(sex === 'F' ? (p.nine.hw || p.nine.hm) : p.nine.hm, 9);
  const t = T.tees.find(x => teeSex(x.name) === sex && x.hcp) || T.tees.find(x => x.hcp);
  return t ? [...t.hcp] : Array(18).fill('');
}
function ydsOf(T, p, tee) {
  const t = (p.nine ? p.nine.tees : T.tees).find(x => x.name === tee);
  return t && t.yds ? [...t.yds] : Array(p.holes).fill('');
}
/* Tees in the draft (owner 2026-12-06: "allow users to add, rename and/or remove tee boxes. Obviously they'll need to add all the
   appropriate information for those tees. The last set of tees for a course may not be deleted."): d.tees = [{ id, orig, name, F }]
   (orig = the tee's name on the card, null = added; name without " Women"; F = women's tee). Yards / rating / slope are kept per
   part by tee id, so a rename never loses them. An added tee needs yards on every hole plus rating and slope on every part. */
const baseName = (n) => n.replace(/\s*\bwomen\b/i, '').trim();
const fullName = (dt) => { const b = dt.name.trim(); return dt.F ? (/women/i.test(b) ? b : b + ' Women') : baseName(b); };
function teeInfo(T, p, tee) { const t = (p.nine ? p.nine.tees : T.tees).find(x => x.name === tee); return t || null; }
function draftOf(T) {
  const names = teeNames(T);
  const d = { name: T.name, place: T.place || '', par: {}, yds: {}, hcp: {}, rs: {}, n: names.length,
              tees: names.map((n, i) => ({ id: 't' + i, orig: n, name: baseName(n) || n, F: teeSex(n) === 'F' })) };
  parts(T).forEach(p => {
    d.par[p.key] = [...p.par];
    d.yds[p.key] = Object.fromEntries(d.tees.map(dt => [dt.id, ydsOf(T, p, dt.orig).map(String)]));
    d.rs[p.key] = Object.fromEntries(d.tees.map(dt => { const t = teeInfo(T, p, dt.orig);
      const r = t && t.rating ? String(t.rating) : '', sl = t && t.slope ? String(t.slope) : '';
      return [dt.id, { r, s: sl, r0: r, s0: sl }]; }));   // r0/s0: the card's own values, never re-checked (some list an 18-hole rating on a nine)
    d.hcp[p.key] = { M: hcpOf(T, p, 'M').map(String), F: hcpOf(T, p, 'F').map(String) };
  });
  return d;
}
const dtee = () => SC.d.tees.find(x => x.id === SC.tid) || SC.d.tees[0] || null;
function addTee() {
  const d = SC.d, id = 't' + (d.n++);
  d.tees.push({ id, orig: null, name: '', F: false });
  Object.keys(d.par).forEach(k => { d.yds[k][id] = Array(d.par[k].length).fill(''); d.rs[k][id] = { r: '', s: '' }; });
  SC.tid = id;
}
function cardView18() {
  const T = cardTarget(); if (!T) { SC = null; return courseView(); }
  const d = SC.d, names = teeNames(T), edit = !!d, dt = edit ? dtee() : null;
  const sex = edit ? (dt && dt.F ? 'F' : 'M') : teeSex(SC.tee), tlabel = edit ? (dt ? fullName(dt) || 'New tee' : '') : SC.tee;
  const showY = edit ? !!dt : names.length > 0, showH = edit || parts(T).some(p => hcpOf(T, p, sex).some(Boolean));
  const table = (p, off) => {
    const par = edit ? d.par[p.key] : p.par, yds = edit ? (dt && d.yds[p.key][dt.id]) || Array(p.holes).fill('') : ydsOf(T, p, SC.tee);
    const rs = edit && dt ? d.rs[p.key][dt.id] : null, nine = p.holes === 9;
    const rsBox = rs ? `<div class="rs"><label>${nine ? 'Nine rating' : 'Rating'} <input class="cin" inputmode="decimal" data-tr data-n="${esc(p.key)}" value="${esc(rs.r)}" placeholder="${nine ? '35.2' : '70.4'}"></label>
      <label>Slope <input class="cin" inputmode="numeric" data-ts data-n="${esc(p.key)}" value="${esc(rs.s)}" placeholder="125"></label></div>` : '';
    const hc = edit ? d.hcp[p.key][sex] : hcpOf(T, p, sex), nk = esc(p.key);
    const line = (i) => `<tr><td>${off + i + 1}</td>
      <td class="par">${edit ? `<button class="pbtn p${par[i]}" data-act="scpar" data-n="${nk}" data-i="${i}">${par[i]}</button>` : par[i]}</td>
      ${showY ? `<td>${edit ? `<input class="cin" inputmode="numeric" data-sy="${i}" data-n="${nk}" value="${esc(yds[i] ?? '')}">` : yds[i] || '–'}</td>` : ''}
      ${showH ? `<td>${edit ? `<input class="cin" inputmode="numeric" data-sh="${i}" data-n="${nk}" value="${esc(hc[i] ?? '')}">` : hc[i] || '–'}</td>` : ''}</tr>`;
    const tot = (a, b, label) => { const yy = yds.slice(a, b).map(Number); return `<tr class="tot"><td>${label}</td><td class="par">${par.slice(a, b).reduce((x, y) => x + y, 0)}</td>
      ${showY ? `<td>${yy.every(x => x > 0) ? yy.reduce((x, y) => x + y, 0).toLocaleString() : ''}</td>` : ''}${showH ? '<td></td>' : ''}</tr>`; };
    const head = `<tr><th>#</th><th class="par">Par</th>${showY ? `<th>${esc(tlabel)} yds</th>` : ''}${showH ? '<th>Hcp</th>' : ''}</tr>`;
    const rows = p.holes === 18 ? [...Array(9).keys()].map(line).join('') + tot(0, 9, 'Out') + [...Array(9).keys()].map(i => line(i + 9)).join('') + tot(9, 18, 'In') + tot(0, 18, 'Tot')
      : [...Array(9).keys()].map(line).join('') + tot(0, 9, 'Tot');
    return `<div class="card">${p.title ? `<h2>${esc(p.title)} nine</h2>` : ''}${rsBox}<table class="grid scard">${head}${rows}</table></div>`;
  };
  const added = !T.nines && !BUILT.has(T.id) && T.id !== LIBERTY.id && !SC.pair;
  $app.innerHTML = `<div class="top"><div><h1>Scorecard</h1><div class="sub">${esc(T.name)}</div></div>
    <button class="iconbtn" data-act="view" data-v="${esc(SC.back === 'scard' ? 'course' : SC.back)}">Back</button></div>
  ${edit && added ? `<div class="card"><h2>Name</h2><input data-scname value="${esc(d.name)}" placeholder="Course name" autocomplete="off">
    <input data-scplace value="${esc(d.place)}" placeholder="City, state (optional)" autocomplete="off" style="margin-top:8px"></div>` : ''}
  ${edit ? `<div class="card"><h2>Tees</h2>
    ${d.tees.length ? `<select data-sctid>${d.tees.map(x => `<option value="${x.id}" ${dt && x.id === dt.id ? 'selected' : ''}>${esc(fullName(x) || 'New tee')}</option>`).join('')}</select>
    <div class="tedit"><input data-tname value="${esc(dt.name)}" placeholder="Tee name (e.g. Blue)" autocomplete="off" autocapitalize="words">
      <label class="chk"><input type="checkbox" data-tw ${dt.F ? 'checked' : ''}> Women's tee</label></div>` : '<p class="hint" style="margin:0">No tees on this card yet.</p>'}
    <div class="duo"><button class="ghost" data-act="tadd">+ Add a tee</button>${d.tees.length > 1 ? `<button class="ghost" data-act="tdel">Remove ${esc(dt ? fullName(dt) || 'this tee' : '')}</button>` : ''}</div>
    <p class="hint">${d.tees.length === 1 ? 'A course keeps at least one set of tees. ' : ''}Yards, rating and slope below are for the tee picked here${dt && !dt.orig ? ': a new tee needs all of them' : ''}. Hole handicaps are shared by every ${sex === 'F' ? "women's" : "men's"} tee.</p></div>`
  : names.length ? `<div class="card"><h2>Tees</h2><select data-sctee>${names.map(n => `<option ${n === SC.tee ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    ${(() => { const ti = T.nines ? null : T.tees.find(x => x.name === SC.tee), bits = ti ? [ti.yards ? ti.yards.toLocaleString() + ' yds' : '', ti.rating ? 'rating ' + ti.rating + ' / slope ' + (ti.slope || '?') : ''].filter(Boolean) : [];
      return bits.length ? `<p class="hint">${bits.join(' · ')}</p>` : ''; })()}</div>` : ''}
  ${edit ? '<p class="hint onbg" style="color:#b9c9bf">Tap a par to change it (3 → 4 → 5). Leave yards or handicaps blank if you don’t know them.</p>' : ''}
  ${parts(T).map((p, k) => table(p, 0)).join('')}
  ${edit ? `<button class="primary" data-act="scsave">Save for everyone</button><button class="ghost" data-act="sccancel">Cancel</button>`
    : canEdit(T) ? `<button class="primary" data-act="scedit">Fix this card</button><p class="hint onbg" style="color:#b9c9bf">A fix is saved for everyone who uses the app.</p>`
    : `<p class="hint onbg" style="color:#b9c9bf">${SC.pair || T.id === 'atascocita' ? 'Atascocita' : 'Liberty'} comes from the club's own scorecard and can't be changed here.</p>`}`;
}
function saveCard() {
  const T = cardTarget(), d = SC.d, out = JSON.parse(JSON.stringify(T)), errs = [];
  const nums = (arr, lo, hi) => arr.map(v => String(v).trim() === '' ? null : Number(v)).map(v => v === null ? null : Number.isInteger(v) && v >= lo && v <= hi ? v : NaN);
  const full = (a) => a.every(v => v !== null && !Number.isNaN(v)), empty = (a) => a.every(v => v === null);
  const perm = (a, n) => full(a) && [...a].sort((x, y) => x - y).join() === [...Array(n).keys()].map(i => i + 1).join();
  const tn = d.tees.map(fullName), low = tn.map(x => x.toLowerCase());
  d.tees.forEach((dt, i) => { if (!dt.name.trim()) errs.push('Every tee needs a name.');
    else if (low.indexOf(low[i]) !== i) errs.push(`Two tees are named ${tn[i]}.`); });
  if (d.n && !d.tees.length) errs.push('A course keeps at least one set of tees.');
  const dec = (v, lo, hi, step) => { const x = String(v).trim(); if (!x) return null; const n = Number(x); return n >= lo && n <= hi && (step || Number.isInteger(n)) ? Math.round(n * 10) / 10 : NaN; };
  parts(T).forEach(p => {
    const label = p.title ? p.title + ' nine' : 'the card', par = d.par[p.key], nine = p.holes === 9;
    const yds = {}, hcp = {}, rs = {};
    d.tees.forEach((dt, i) => { const v = nums(d.yds[p.key][dt.id], 50, 800), tee = tn[i] || 'New tee';
      if (full(v)) yds[dt.id] = v;
      else if (!dt.orig) errs.push(`${tee} yards on ${label}: a new tee needs every hole (50–800).`);
      else if (!empty(v)) errs.push(`${tee} yards on ${label}: fill every hole (50–800) or leave them all blank.`);
      const q = d.rs[p.key][dt.id];
      const r = q.r0 && q.r === q.r0 ? Number(q.r0) : dec(q.r, nine ? 25 : 50, nine ? 45 : 85, true), sl = q.s0 && q.s === q.s0 ? Number(q.s0) : dec(q.s, 55, 155);
      if (Number.isNaN(r)) errs.push(`${tee} rating on ${label}: ${nine ? '25–45 for a nine' : '50–85'}, like ${nine ? '35.2' : '70.4'}.`);
      if (Number.isNaN(sl)) errs.push(`${tee} slope on ${label}: a whole number 55–155.`);
      if (!dt.orig && (r === null || sl === null)) errs.push(`${tee} on ${label}: a new tee needs its rating and slope.`);
      rs[dt.id] = { rating: Number.isNaN(r) ? null : r, slope: Number.isNaN(sl) ? null : sl }; });
    ['M', 'F'].forEach(sx => { const v = nums(d.hcp[p.key][sx], 1, p.holes);
      if (perm(v, p.holes)) hcp[sx] = v; else if (!empty(v)) errs.push(`${sx === 'F' ? "Women's" : "Men's"} handicaps on ${label}: use each number 1–${p.holes} once, or leave them blank.`); });
    const teesFor = (old, withHcp) => d.tees.map((dt, i) => {   // the part's new tee list, in the draft's order
      const o = old.find(x => x.name === dt.orig);
      if (!o && !yds[dt.id]) return null;                  // an old tee this nine never had, still without yards
      const t = o ? { ...o } : { name: '', yards: 0, rating: null, slope: null, yds: null, ...(withHcp ? { hcp: null } : {}) };
      t.name = tn[i]; t.rating = rs[dt.id].rating; t.slope = rs[dt.id].slope;
      if (yds[dt.id]) { t.yds = yds[dt.id]; t.yards = t.yds.reduce((x, y) => x + y, 0); }
      return t; }).filter(Boolean);
    if (p.nine) {
      const n = out.nines.find(x => x.name === p.key); n.par = [...par];
      n.tees = teesFor(n.tees, false);
      const order = (r) => r.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      if (hcp.M) n.hm = order(hcp.M); if (hcp.F) n.hw = order(hcp.F);
    } else {
      out.par = [...par];
      const old = out.tees; out.tees = teesFor(old, true);
      const had = (sx) => (old.find(t => teeSex(t.name) === sx && t.hcp) || old.find(t => t.hcp) || {}).hcp || null;
      if (hcp.M || hcp.F) { if (!out.tees.length) out.tees.push({ name: NOTEE_NAME, yards: 0, rating: null, slope: null, yds: null, hcp: null }); }
      out.tees.forEach(t => { const h = hcp[teeSex(t.name)] || (!t.hcp && had(teeSex(t.name))) || (!t.hcp && (hcp.M || hcp.F)); if (h) t.hcp = [...h]; });
    }
  });
  if (!T.nines && !BUILT.has(T.id)) { out.name = (d.name || '').trim() || T.name; out.place = (d.place || '').trim(); }
  if (errs.length) { alert(errs.join('\n')); return false; }
  out.conf = 'player';
  shareCourse(out); loadSH();
  if (savedCourses().some(c => c.id === out.id)) saveCourse(out);
  if (!scored()) {   // the course in use picks up the fix before any score is in (a renamed tee stays picked)
    const c = course(), was = d.tees.find(x => x.orig === S.tee);
    if (c.id === out.id) S.course = out;
    else if (out.nines && c.group === out.id) S.course = clubCourse(out, c.front, c.back);
    if (course() !== c) { if (was) S.tee = fullName(was); if (!course().tees.some(t => t.name === S.tee)) S.tee = (course().tees[0] || NOTEE).name; }
  }
  const kept = d.tees.find(x => x.id === SC.tid) || d.tees[0]; if (kept) SC.tee = fullName(kept);
  SC.d = null; save(); return true;
}

function rulesView() {
  $app.innerHTML = `<div class="top"><div><h1>How it works</h1></div><button class="iconbtn" data-act="back">Back</button></div>
  <div class="card rules">
    <p><b>Each hole</b> the roller (rotating in tee order) rolls the die. A player’s number makes that player his partner.</p>
    <p><b>Rolled his own number:</b> forced Wolf with a ½ stroke and no double.</p>
    <p><b>Six players:</b> every roll names a player, so the roller never chooses. <b>Five players:</b> a 6 lets the roller pick. <b>Four players:</b> a 5 means he picks as each player hits (take or pass right after each tee shot); a 6 means he sees every tee shot, then picks.</p>
    <p><b>Picking:</b> a partner, or Wolf (doubles the bet), or “forgot to pick” (left the tee without choosing: alone, no double, no ½ stroke).</p>
    <p><b>Scoring:</b> lowest gross on each side is the best ball. Ties push.</p>
    <p><b>No-die finish (optional):</b> no die on the last 3 holes (16–18), or only the last 2 (17–18). The most-down player picks after tee shots and sets the bet: Double on 16 (five or six players) and 17, Double or Triple on 18. Tied for most down: a roll-off. One tied player calls evens or odds, one roll decides, and the winner picks that hole. Three or more tied: knockout pairs, the winner rolls the next. (Or skip it: the tied player next after the last roller picks.)</p></div>
  <div class="card"><h2>Payouts per player${payDefault() ? '' : ' (this round)'}</h2><table class="grid">
    <tr><th></th><th>3-man team or each Wolf opponent</th><th>2-man team</th></tr>
    ${TIERS.map((l, k) => `<tr><td>${tierName(k)}</td><td>${usd(S.pay[k])}</td><td>${usd(S.pay[k] * 1.5)}</td></tr>`).join('')}</table>
    <p class="hint">Losers pay what winners collect. With four, 2 vs 2 is the 2-man amount each way. With six, each of the 4 pays ${S.pay.map(usd).join('/')} and each of the 2 wins ${S.pay.map(v => usd(v * 2)).join('/')}. A Wolf wins or loses the per-opponent amount from every other player, doubled for a chosen Wolf, then Double/Triple on top. ${S.acePar ? 'Aces pay by par: a par 3 ace as an eagle, a par 4 ace as an albatross.' : 'Any hole in one pays the Hole in one amount.'}</p></div>`;
}


/* ---------------- courses ---------------- */
const STATES = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' ');
let CV = { q: '', st: 'TX', results: null, busy: false, err: '' };   // search screen (not saved)
let ED = null;                                                       // course being checked: { course, warn, isNew }

function courseView() {
  const cur = course().id, all = courseItems(), H = homeIds();
  const home = H.map(id => all.find(x => x.id === id)).filter(Boolean);
  const saved = all.filter(x => x.kind === 'saved' && !H.includes(x.id));
  const rest = all.filter(x => x.kind !== 'saved' && !H.includes(x.id)).sort((a, b) => abc(a.name).localeCompare(abc(b.name)));
  $app.innerHTML = `
  <div class="top"><div><h1>Course</h1><div class="sub">Pick one, find one, or type one in</div></div>
    <button class="iconbtn" data-act="view" data-v="setup">Back</button></div>
  <div class="card"><h2>Home courses</h2>
    ${home.length ? home.map((x, i) => row(x, cur, false, i > 0)).join('') + `<p class="hint">The top course is picked for every new round${home.length > 1 ? '. Tap ↑ to move one to the top' : ''}.</p>` : '<p class="hint" style="margin:0">None yet. Tap ☆ on any course below to keep it up here.</p>'}</div>
  ${saved.length ? `<div class="card"><h2>Added by you</h2>${saved.map(x => row(x, cur)).join('')}</div>` : ''}
  <div class="card"><h2>All courses A–Z</h2>
    <input data-nq value="${esc(NQ)}" placeholder="Filter by name or town" autocomplete="off" enterkeyhint="search">
    ${rest.map(x => row(x, cur, true)).join('')}
    <div class="nnone" ${nearbyShown() ? 'hidden' : ''}><p class="hint">No course matches.</p>
      <button class="primary" data-act="cnew" data-fill="1">Add it yourself</button></div>
    <button class="ghost nadd" data-act="cnew" style="margin-top:12px" ${nearbyShown() ? "" : "hidden"}>Course not listed? Add it yourself</button>
    <p class="hint">Tap ☆ to make a course a home course (★ = home; tap again to remove). Pars checked against each club's scorecard. Drive times are rough. Private clubs need a member.</p></div>
  <div class="card"><h2>Find a course</h2>
    <div class="srch"><input data-q value="${esc(CV.q)}" placeholder="Course name or city" autocomplete="off" enterkeyhint="search">
      <select data-st><option value="">Any</option>${STATES.map(x => `<option ${x === CV.st ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
    <button class="primary" style="margin-top:10px" data-act="csearch" ${CV.busy ? 'disabled' : ''}>${CV.busy ? 'Searching…' : 'Search'}</button>
    ${CV.err ? `<p class="warn">${esc(CV.err)}</p>` : ''}
    ${CV.results ? (CV.results.length ? CV.results.map((r, i) => `<button class="cres" data-act="cres" data-i="${i}"><b>${esc(r.name)}</b>
      <span class="hint" style="margin:0">${esc(r.place)}${r.par ? ' · par ' + r.par : ''}</span></button>`).join('')
      : '<p class="hint">No courses found. Try fewer words, another state, or type it in.</p>') : ''}
    <p class="hint">Needs signal. You check the pars before it is saved. ${CREDIT}.</p></div>
  <button class="ghost" data-act="cnew">Add a course yourself</button>`;
}

function editCourseView() {
  const c = ED.course, warn = [...ED.warn, ...checkPars(c, ED.listedPar).filter(w => c.src !== 'typed' || !w.startsWith('Every hole'))];   // typed-in starts as all 4s
  $app.innerHTML = `
  <div class="top"><div><h1>Check the course</h1><div class="sub">Tap a par to change it (3 → 4 → 5)</div></div>
    <button class="iconbtn" data-act="view" data-v="course">Back</button></div>
  <div class="card"><h2>Name</h2>
    <input data-cname value="${esc(c.name)}" placeholder="Course name" autocomplete="off" autocapitalize="words">
    <input data-cplace value="${esc(c.place)}" placeholder="City, state (optional)" autocomplete="off" style="margin-top:8px"></div>
  ${warn.length ? `<div class="card warnbox">${warn.map(w => `<p>⚠ ${esc(w)}</p>`).join('')}</div>` : ''}
  <div class="card"><h2>Pars</h2>
    <div class="pars">${c.par.map((p, i) => `<button data-act="cpar" data-i="${i}" class="p${p}"><small>${i + 1}</small>${p}</button>`).join('')}</div>
    <p class="hint">Out ${parTot(c.par, 0, 9)} · In ${parTot(c.par, 9, 18)} · Total <b>${parTot(c.par)}</b></p></div>
  <div class="card"><h2>Tees</h2><p class="hint" style="margin:0">${c.tees.length ? c.tees.map(t => esc(t.name) + (t.rating ? ` (${t.rating.toFixed(1)}/${t.slope || '?'})` : '')).join(' · ')
    : 'None. Not needed: the money only uses par.'}</p></div>
  <button class="primary" data-act="csave">Save and use this course</button>
  ${ED.isNew ? '' : '<button class="ghost" data-act="cdel">Remove from this phone</button>'}`;
}

/* Nearby (nearby.js): 18-hole courses + clubs whose nines can be paired. NQ = filter text (not saved). */
let NQ = '';
/* Home courses: the user's own pick, kept on this phone (localStorage 'wolf.home.v1') across rounds and app updates.
   Default = Liberty + Atascocita. Every course row has a star; ★ rows show first, in the order they were starred. */
const HKEY = 'wolf.home.v1';
function homeIds() { try { const h = JSON.parse(localStorage.getItem(HKEY)); return Array.isArray(h) ? h : [LIBERTY.id, 'atascocita']; } catch (e) { return [LIBERTY.id, 'atascocita']; } }
function toggleHome(id) {
  const h = homeIds(); localStorage.setItem(HKEY, JSON.stringify(h.includes(id) ? h.filter(x => x !== id) : [...h, id]));
  try { navigator.storage?.persist?.(); } catch (e) {}   // ask the browser not to clear this site's storage
}
const abc = (s) => s.replace(/^the\s+/i, '').toLowerCase();   // "The Woodlands CC" sorts under W
/* Every course the list can show: Liberty, Atascocita, courses saved on this phone, nearby courses and nines clubs. */
function courseItems() {
  const saved = savedCourses().map(c => SH[c.id] || c), mine = new Set(saved.map(c => c.id));
  return [{ id: LIBERTY.id, kind: 'liberty', name: LIBERTY.name, place: LIBERTY.place, c: LIBERTY },
          { id: 'atascocita', kind: 'atasc', name: ATASC_NAME, place: ATASC_PLACE },
          ...saved.map(c => ({ id: c.id, kind: 'saved', name: c.name, place: c.place || '', c })),
          ...NB().map(c => ({ id: c.id, kind: 'near', name: c.name, place: c.place, c })),
          ...CL().map(c => ({ id: c.id, kind: 'club', name: c.name, place: c.place, c })),
          ...ADDED().filter(c => !mine.has(c.id)).map(c => ({ id: c.id, kind: 'added', name: c.name, place: c.place || '', c }))];
}
/* Shared courses (leaderboard.js): the newest version of every course a player edited or added, for everyone. SH = by id. */
let SH = {};
const loadSH = () => { SH = Object.fromEntries(sharedCourses().map(c => [c.id, c])); };
loadSH();
const NB = () => NEARBY.map(c => SH[c.id] || c);
const CL = () => NEARBY_CLUBS.map(c => SH[c.id] || c);
const BUILT = new Set([...NEARBY, ...NEARBY_CLUBS].map(c => c.id));
const ADDED = () => Object.values(SH).filter(c => !BUILT.has(c.id) && !c.nines && Array.isArray(c.par));
const star = (x, top) => { const on = homeIds().includes(x.id);
  return (top ? `<button class="star" data-act="htop" data-id="${esc(x.id)}" aria-label="Move to the top: the default course">↑</button>` : '') + `<button class="star ${on ? 'on' : ''}" data-act="home" data-id="${esc(x.id)}" aria-label="${on ? 'Remove from' : 'Add to'} home courses">${on ? '★' : '☆'}</button>`; };
function row(x, cur, filt, top) {
  const k = filt ? ` data-k="${esc((x.name + ' ' + x.place).toLowerCase())}"` : '', q = NQ.trim().toLowerCase();
  const hid = filt && q && !(x.name + ' ' + x.place).toLowerCase().includes(q) ? ' hidden' : '', cls = filt ? ' nrow' : '';
  if (x.kind === 'atasc') return atascRow(cls, k + hid, star(x, top));
  if (x.kind === 'club') { const c = x.c;
    return `<div class="crow${cls} ${cur.startsWith(c.id + '~') ? 'on' : ''}"${k}${hid}><button class="cpick" data-act="nclub" data-id="${esc(c.id)}">
      <b>${esc(c.name)}</b><span class="hint" style="margin:0">${esc(nhint(c))} · ${c.nines.length} nines: pick front and back</span></button>${star(x, top)}<span class="chev">›</span></div>`; }
  const c = x.c, on = c.id === cur;
  return `<div class="crow${cls} ${on ? 'on' : ''}"${k}${hid}><button class="cpick" data-act="cpick" data-id="${esc(c.id)}">
      <b>${esc(c.name)}</b><span class="hint" style="margin:0">${esc(x.kind === 'near' ? nhint(c) : [c.place, x.kind === 'added' ? 'added by a player' : ''].filter(Boolean).join(' · '))}${x.kind === 'near' || c.place || x.kind === 'added' ? ' · ' : ''}Par ${parTot(c.par)}${on ? ' · in use' : ''}</span></button>
      <button class="mini" data-act="scard" data-id="${esc(c.id)}">Card</button>${star(x, top)}</div>`;
}
const nearbyRows = () => courseItems().filter(x => x.kind !== 'saved' && !homeIds().includes(x.id));
const nhint = (x) => [x.place, x.access && x.access !== 'public' ? x.access : '', '~' + x.mins + ' min', x.conf === 'low' ? 'pars not confirmed: tap Card to check' : x.conf === 'player' ? 'card checked by a player' : ''].filter(Boolean).join(' · ');
const nearbyShown = () => !NQ.trim() || nearbyRows().some(x => (x.name + ' ' + x.place).toLowerCase().includes(NQ.trim().toLowerCase()));
function filterNearby() {   // hide rows in place: re-rendering would close the phone keyboard
  const q = NQ.trim().toLowerCase();
  document.querySelectorAll('.nrow').forEach(r => { r.hidden = !!q && !r.dataset.k.includes(q); });
  const none = document.querySelector('.nnone'); if (none) none.hidden = nearbyShown();
  const add = document.querySelector('.nadd'); if (add) add.hidden = !nearbyShown();   // one Add button at a time
}
/* Any front nine + any back nine of a nearby club (same rules as atascocita.js). NC = { club id, f, b }. */
let NC = null;
function clubCourse(cl, f, b) {
  const F = cl.nines.find(n => n.name === f), B = cl.nines.find(n => n.name === b);
  const tees = F.tees.filter(t => B.tees.some(u => u.name === t.name)).map(t => {
    const u = B.tees.find(x => x.name === t.name), w = /women/i.test(t.name);
    const hf = (w && F.hw) || F.hm, hb = (w && B.hw) || B.hm, hcp = hf && hb ? Array(18).fill(0) : null;
    if (hcp) { hf.forEach((i, r) => { hcp[i] = 2 * r + 1; }); hb.forEach((i, r) => { hcp[9 + i] = 2 * r + 2; }); }
    const yds = t.yds && u.yds ? [...t.yds, ...u.yds] : null;
    return { name: t.name, yards: yds ? yds.reduce((a, c) => a + c, 0) : (t.yards && u.yards ? t.yards + u.yards : 0),
             rating: t.rating && u.rating && t.rating < 50 ? Math.round((t.rating + u.rating) * 10) / 10 : null,
             slope: t.slope && u.slope ? Math.round((t.slope + u.slope) / 2) : null, yds, hcp };
  });
  return { id: `${cl.id}~${slugN(f)}-${slugN(b)}`, group: cl.id, front: f, back: b, name: `${cl.name} – ${f}/${b}`,
           place: cl.place, par: [...F.par, ...B.par], tees, src: 'built-in' };
}
const slugN = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
function clubView() {
  const cl = CL().find(x => x.id === NC.id), c = clubCourse(cl, NC.f, NC.b);
  const row = (side, pick) => `<div class="nines">${cl.nines.map(n =>
    `<button class="nine ${n.name === pick ? 'on' : ''}" data-act="${side}" data-n="${esc(n.name)}"><b>${esc(n.name)}</b><small>Par ${parTot(n.par)}</small></button>`).join('')}</div>`;
  $app.innerHTML = `
  <div class="top"><div><h1>${esc(cl.name)}</h1><div class="sub">Pick the nine you start on and the nine you finish on</div></div>
    <button class="iconbtn" data-act="view" data-v="course">Back</button></div>
  <div class="card"><h2>Front nine · holes 1–9</h2>${row('nfront', NC.f)}</div>
  <div class="card"><h2>Back nine · holes 10–18</h2>${row('nback', NC.b)}</div>
  <div class="card"><div class="cname">${esc(NC.f)} / ${esc(NC.b)}</div>
    <p class="hint">Par ${parTot(c.par)} · Out ${parTot(c.par, 0, 9)} · In ${parTot(c.par, 9, 18)}${NC.f === NC.b ? ` · ${esc(NC.f)} played twice` : ''}</p>
    ${c.tees.some(t => t.yards) ? `<p class="hint" style="margin-top:4px">${c.tees.filter(t => t.yards && !/women/i.test(t.name)).map(t => `${esc(t.name)} ${t.yards.toLocaleString()}`).join(' · ')} yds</p>` : ''}</div>
  <button class="primary" data-act="nuse">Play ${esc(NC.f)} / ${esc(NC.b)}</button>
  <button class="ghost" data-act="scard" data-id="${esc(cl.id)}" data-club="1">▦ Scorecard: all ${cl.nines.length} nines</button>`;
}

/* Atascocita: 3 nines, any front + any back (atascocita.js). AT = the picker's choice (not saved). */
let AT = { f: 'Pinehurst', b: 'Point' };
function atascRow(cls = '', attrs = '', starBtn = '') {
  const c = course(), on = c.group === 'atascocita';
  return `<div class="crow${cls} ${on ? 'on' : ''}"${attrs}><button class="cpick" data-act="atasc">
    <b>${ATASC_NAME}</b><span class="hint" style="margin:0">${ATASC_PLACE} · 3 nines: pick front and back${on ? ` · in use: ${esc(c.front)}/${esc(c.back)}` : ''}</span></button>
    ${starBtn}<span class="chev">›</span></div>`;
}
function atascView() {
  const c = atascocita(AT.f, AT.b), row = (side, pick) => `<div class="nines">${NINE_NAMES.map(n =>
    `<button class="nine ${n === pick ? 'on' : ''}" data-act="${side}" data-n="${n}"><b>${n}</b><small>Par ${ninePar(n)}</small></button>`).join('')}</div>`;
  $app.innerHTML = `
  <div class="top"><div><h1>Atascocita</h1><div class="sub">Pick the nine you start on and the nine you finish on</div></div>
    <button class="iconbtn" data-act="view" data-v="course">Back</button></div>
  <div class="card"><h2>Front nine · holes 1–9</h2>${row('afront', AT.f)}</div>
  <div class="card"><h2>Back nine · holes 10–18</h2>${row('aback', AT.b)}</div>
  <div class="card"><div class="cname">${esc(AT.f)} / ${esc(AT.b)}</div>
    <p class="hint">Par ${parTot(c.par)} · Out ${parTot(c.par, 0, 9)} · In ${parTot(c.par, 9, 18)}${AT.f === AT.b ? ` · ${esc(AT.f)} played twice` : ''}</p>
    <p class="hint" style="margin-top:4px">${c.tees.filter(t => !/Women/.test(t.name)).map(t => `${esc(t.name)} ${t.yards.toLocaleString()}`).join(' · ')} yds</p></div>
  <button class="primary" data-act="ause">Play ${esc(AT.f)} / ${esc(AT.b)}</button>
  <button class="ghost" data-act="scard" data-id="atascocita">▦ Scorecard: ${esc(AT.f)} / ${esc(AT.b)}</button>`;
}

async function doSearch() {
  if (CV.q.trim().length < 3) { CV.err = 'Type at least 3 letters.'; return render(); }
  CV.busy = true; CV.err = ''; render();
  try { CV.results = await searchCourses(CV.q, CV.st); } catch (e) { CV.err = e.message; CV.results = null; }
  CV.busy = false; render();
}
async function openResult(i) {
  const hit = CV.results[i]; CV.busy = true; CV.err = ''; render();
  try { const { course: c, warn, listedPar } = await fetchCourse(hit); ED = { course: c, warn, listedPar, isNew: true }; S.view = 'editcourse'; window.scrollTo(0, 0); }
  catch (e) { CV.err = e.message; }
  CV.busy = false; save(); render();
}
function setCourse(c) {
  S.course = c.id === LIBERTY.id ? null : c;
  S.tee = (c.tees.find(t => t.name === S.tee) || (c.id === LIBERTY.id ? { name: 'White/Blue' } : null)   // keep the tee when switching nines
    || c.tees.find(t => /white/i.test(t.name) && !/women/i.test(t.name)) || c.tees[0] || NOTEE).name;
}
function useCourse(c) {
  if (scored()) return alert('Scores are already in. Start a new round to change course.');
  setCourse(c); S.picked = true;   // picked by hand for this round: home-list changes no longer move it
  S.view = 'setup'; window.scrollTo(0, 0);
}
/* Default course (owner 2026-12-06): "The course that shows up as the default chosen course should be the course that's at the
   top of the list for each player in their home courses list." A round with no scores that the player has not picked a course
   for by hand follows the top home course (new round, first start, a change to the home list). Atascocita and nines clubs keep
   the pairing already in use, else their first pairing. */
function homeCourse() {
  const all = courseItems(), c = course();
  for (const id of homeIds()) {
    const x = all.find(y => y.id === id);
    if (!x) continue;
    if (x.kind === 'liberty') return LIBERTY;
    if (x.kind === 'atasc') return c.group === 'atascocita' ? c : atascocita('Pinehurst', 'Point');
    if (x.kind === 'club') return c.group === x.c.id ? c : clubCourse(x.c, x.c.nines[0].name, x.c.nines[1].name);
    return x.c;
  }
  return LIBERTY;
}
function followHome() {
  if (S.picked || scored()) return;
  const h = homeCourse();
  if (h !== course() && h.id !== course().id) setCourse(h);
}

/* ---------------- actions ---------------- */
let back = 'hole';
function confirmBox(msg, ok) {
  const d = document.getElementById('dlg');
  document.getElementById('dlgBody').innerHTML = `<p style="margin:0;font-size:17px">${msg}</p><div class="acts"><button data-x="no">Cancel</button><button class="dang" data-x="yes">Yes</button></div>`;
  d.onclick = (e) => { const x = e.target.dataset.x; if (!x) return; d.close(); if (x === 'yes') ok(); };
  d.showModal();
}
function roll(done = setDie) {
  if (rolling) return;
  rolling = true; render();
  const el = () => document.getElementById('bigdie');
  let t = 0; const iv = setInterval(() => { if (el()) el().innerHTML = die(1 + Math.floor(Math.random() * 6)); if (++t > 9) {
    clearInterval(iv); const a = new Uint8Array(1); do crypto.getRandomValues(a); while (a[0] >= 252);
    rolling = false; done(1 + (a[0] % 6)); if (navigator.vibrate) navigator.vibrate(30); } }, 70);
}
function setDie(k) {
  const H = S.holes[S.cur]; H.die = k;
  const n = S.players.length;
  if (!(n === 4 ? k >= 5 : n === 5 ? k >= 6 : false)) H.pick = null;
  save(); render();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const a = b.dataset.act, H = S.holes[S.cur];
  const LOCKED = ['sc', 'roll', 'die', 'over', 'pick', 'bet', 'nodie', 'pay', 'payreset', 'acepar', 'skinson', 'skinmode', 'skinamt', 'skinwho', 'rocaller', 'rocall', 'rodie', 'roroll', 'roredo', 'roskip', 'start'];
  if (S.done && LOCKED.includes(a)) return confirmBox('This round is finished, so it’s locked. Reopen it to make a change?', () => { S.done = null; save(); render(); });
  const hh = () => scoreRound(round()).holes[S.cur];
  if (a === 'view') { if (['rules', 'lb'].includes(b.dataset.v)) back = S.view; if (b.dataset.v === 'setup') S.draft = [...S.players, '', '', '', '', '', ''].slice(0, 6); S.view = b.dataset.v; }
  else if (a === 'back') S.view = back === 'rules' ? 'hole' : back;
  else if (a === 'go') { const i = +b.dataset.i; if (i < 0 || i > 17) return; S.cur = i; S.view = 'hole'; window.scrollTo(0, 0);
    // a tie for most down opens the roll-off once the hole before is settled (not when it was settled by hand or skipped)
    const R = scoreRound(round()), Hn = S.holes[i];
    if (!S.done && R.holes[i].tied.length && !Hn.die && !Hn.roSkip && (i === 0 || R.holes[i - 1].winner)) S.view = 'rolloff'; }
  else if (a === 'rocaller') roStep(hh(), H, x => { if (x.caller !== +b.dataset.k) { x.caller = +b.dataset.k; x.call = null; x.roll = 0; } });
  else if (a === 'rocall') roStep(hh(), H, x => { x.call = b.dataset.v; x.roll = 0; });
  else if (a === 'rodie') roStep(hh(), H, x => { x.roll = +b.dataset.k; });
  else if (a === 'roroll') return roll(k => { roStep(hh(), S.holes[S.cur], x => { x.roll = k; }); save(); render(); });
  else if (a === 'roredo') { if (H.ro && H.die === H.ro.win) H.die = null; H.ro = null; H.roSkip = false; S.view = 'rolloff'; }
  else if (a === 'roskip') { H.roSkip = true; S.view = 'hole'; }
  else if (a === 'finish') {
    // 12-11 owner: "All the scores are entered, but it's saying there's one missing?" -> name each unsettled hole and why
    const R = scoreRound(round()), open = R.holes.filter(x => !x.winner), H2 = (x) => S.holes[x.hole - 1];
    const why = (x) => !x.allIn ? 'a score is missing' : x.picks && !H2(x).pick ? `${esc(S.players[x.roller - 1])} hasn’t picked`
      : !x.mode ? (x.last3 ? 'no pick yet' : 'no die roll entered') : !x.valid ? esc(x.label) : 'not settled';
    const fin = () => { S.done = new Date().toLocaleDateString('en-CA'); S.view = 'final'; save(); flush(); render(); window.scrollTo(0, 0); };
    if (!open.length) return confirmBox('Finish the round? Scores lock and the final money goes to the leaderboards. You can reopen it if something’s wrong.', fin);
    const d = document.getElementById('dlg'), first = open[0].hole - 1;
    document.getElementById('dlgBody').innerHTML = `<p style="margin:0 0 8px;font-size:17px"><b>${open.length === 1 ? `Hole ${open[0].hole} isn’t settled yet` : `${open.length} holes aren’t settled yet`}</b>, so ${open.length === 1 ? 'its' : 'their'} money isn’t counted:</p>
      <ul style="margin:0 0 6px;padding-left:20px;font-size:16px">${open.slice(0, 5).map(x => `<li>Hole ${x.hole}: ${why(x)}</li>`).join('')}${open.length > 5 ? `<li>…and ${open.length - 5} more</li>` : ''}</ul>
      <div class="acts"><button class="dang" data-x="go" style="background:var(--gold);color:#3a2a00">Go to hole ${first + 1}</button></div>
      <div class="acts"><button data-x="no">Cancel</button><button class="dang" data-x="yes">Finish anyway</button></div>`;
    d.onclick = (e) => { const x = e.target.dataset.x; if (!x) return; d.close();
      if (x === 'yes') fin(); else if (x === 'go') { S.cur = first; S.view = 'hole'; save(); render(); window.scrollTo(0, 0); } };
    return d.showModal();
  }
  else if (a === 'reopen') return confirmBox('Reopen the round? Scores can be changed again. A fixed score also updates the leaderboards.', () => { S.done = null; S.view = 'hole'; save(); render(); });
  else if (a === 'roll') return roll();
  else if (a === 'die') return setDie(H.die === +b.dataset.k ? null : +b.dataset.k);
  else if (a === 'over') H.die = +b.dataset.k || null;
  else if (a === 'pick') H.pick = H.pick === b.dataset.p ? null : b.dataset.p;
  else if (a === 'bet') H.bet = b.dataset.b;
  else if (a === 'nodie') S.noDie = +b.dataset.v;
  else if (a === 'pay') { const k = +b.dataset.k; S.pay[k] = Math.min(100, Math.max(1, S.pay[k] + +b.dataset.d)); }
  else if (a === 'payreset') { S.pay = [...PAY]; S.acePar = true; }
  else if (a === 'acepar') S.acePar = !S.acePar;
  else if (a === 'hc') { const i = CYCLE.indexOf(scheme()); localStorage.setItem(HKEY2, CYCLE[(i + 1) % CYCLE.length]); applyHc(); return render(); }
  else if (a === 'easyopen') { easyOpen = !easyOpen; return render(); }
  else if (a === 'skinsopen') { skinsOpen = !skinsOpen; return render(); }
  else if (a === 'skinson') S.skins.on = !S.skins.on;
  else if (a === 'skinmode') S.skins.mode = b.dataset.v;
  else if (a === 'skinwho') { const k = b.dataset.n.trim().toLowerCase(); S.skins.out = S.skins.out.includes(k) ? S.skins.out.filter(x => x !== k) : [...S.skins.out, k]; }
  else if (a === 'skinamt') { const k = S.skins.mode, st = k === 'pot' ? 5 : 1; S.skins[k] = Math.min(k === 'pot' ? 500 : 100, Math.max(st, S.skins[k] + st * +b.dataset.d)); }
  else if (a === 'schemeset') { localStorage.setItem(HKEY2, b.dataset.v); applyHc(); return render(); }
  else if (a === 'flag') { const k = 'wolf.' + b.dataset.v + '.v1'; localStorage.setItem(k, flag(b.dataset.v) ? '0' : '1'); applyHc(); return render(); }
  else if (a === 'easy' || a === 'easyset') { localStorage.setItem(EKEY, String(a === 'easy' ? (easyLvl() + 1) % 4 : +b.dataset.v)); applyEasy(); return render(); }
  else if (a === 'info') return infoBox(b.dataset.id);
  else if (a === 'green') return greenBox();
  else if (a === 'sc') {
    const i = +b.dataset.i, v = H.scores[i];
    H.scores[i] = v == null ? par()[S.cur] : v + +b.dataset.d;
    if (H.scores[i] < 1) H.scores[i] = null; if (H.scores[i] > 15) H.scores[i] = 15;
  }
  else if (a === 'up') { const i = +b.dataset.i; [S.draft[i - 1], S.draft[i]] = [S.draft[i], S.draft[i - 1]]; }
  else if (a === 'start') {
    const names = S.draft.map(s => s.trim()).filter(Boolean);
    if (names.length < 4) return alert('Enter at least four players.');
    if (new Set(names.map(s => s.toLowerCase())).size !== names.length) return alert('Each player needs a different name.');
    const old = S.players.length;
    if (S.holes.some(h => h.scores.length) && old && old !== names.length) return alert('You can rename players mid-round but not change how many. Start a new round for that.');
    renamePicks(S.players, names); S.players = names; S.view = 'hole';
  }
  else if (a === 'csearch') return doSearch();
  else if (a === 'cres') return openResult(+b.dataset.i);
  else if (a === 'atasc') { const c = course(); if (c.group === 'atascocita') AT = { f: c.front, b: c.back }; S.view = 'atasc'; window.scrollTo(0, 0); }
  else if (a === 'afront') AT.f = b.dataset.n;
  else if (a === 'aback') AT.b = b.dataset.n;
  else if (a === 'ause') useCourse(atascocita(AT.f, AT.b));
  else if (a === 'cpick') { const c = courseItems().find(x => x.id === b.dataset.id && x.c)?.c; if (c) useCourse(c); }
  else if (a === 'nclub') { const cl = CL().find(x => x.id === b.dataset.id), c = course();
    NC = c.group === cl.id ? { id: cl.id, f: c.front, b: c.back } : { id: cl.id, f: cl.nines[0].name, b: cl.nines[1].name }; S.view = 'club'; window.scrollTo(0, 0); }
  else if (a === 'home') { toggleHome(b.dataset.id); followHome(); }
  else if (a === 'htop') { localStorage.setItem(HKEY, JSON.stringify([b.dataset.id, ...homeIds().filter(x => x !== b.dataset.id)])); followHome(); }
  else if (a === 'lbdays') { LBV.days = +b.dataset.d; }
  else if (a === 'lbkind') { LBV.kind = b.dataset.k; }
  else if (a === 'scard') openCard(b.dataset);
  else if (a === 'scedit') { SC.d = draftOf(cardTarget()); SC.tid = (SC.d.tees.find(x => x.orig === SC.tee) || SC.d.tees[0] || {}).id; }
  else if (a === 'tadd') { addTee(); render(); document.querySelector('[data-tname]')?.focus(); return; }
  else if (a === 'tdel') { const dt = dtee(); if (!dt || SC.d.tees.length < 2) return;   // the last set of tees stays
    return confirmBox(`Remove ${esc(fullName(dt) || 'this tee')} from the card?`, () => { SC.d.tees = SC.d.tees.filter(x => x !== dt); SC.tid = SC.d.tees[0].id; render(); }); }
  else if (a === 'sccancel') { SC.d = null; }
  else if (a === 'scpar') { const p = SC.d.par[b.dataset.n || ''], i = +b.dataset.i; p[i] = p[i] >= 5 ? 3 : p[i] + 1; }
  else if (a === 'scsave') { if (!saveCard()) return; }
  else if (a === 'nfront') NC.f = b.dataset.n;
  else if (a === 'nback') NC.b = b.dataset.n;
  else if (a === 'nuse') useCourse(clubCourse(CL().find(x => x.id === NC.id), NC.f, NC.b));
  else if (a === 'cedit') { const c = allCourses().find(x => x.id === b.dataset.id); if (c) { ED = { course: JSON.parse(JSON.stringify(c)), warn: [], isNew: false }; S.view = 'editcourse'; window.scrollTo(0, 0); } }
  else if (a === 'cnew') { ED = { course: blankCourse(), warn: [], isNew: true }; if (b.dataset.fill) ED.course.name = NQ.trim(); S.view = 'editcourse'; window.scrollTo(0, 0); }
  else if (a === 'cpar') { const i = +b.dataset.i; ED.course.par[i] = ED.course.par[i] === 5 ? 3 : ED.course.par[i] + 1; }
  else if (a === 'csave') {
    const c = ED.course; c.name = c.name.trim(); c.place = c.place.trim();
    if (!c.name) return alert('Give the course a name.');
    saveCourse(c); shareCourse(c); loadSH(); ED = null; useCourse(c);   // a player-added course is for everyone (owner 2026-12-06)
  }
  else if (a === 'cdel') return confirmBox(`Remove ${esc(ED.course.name || 'this course')} from this phone?`, () => {
    removeCourse(ED.course.id); ED = null; S.view = 'course'; save(); render(); });
  else if (a === 'clearnames') return confirmBox('Clear all the player names?', () => {
    S.draft = ['', '', '', '', '', '']; save(); render(); document.querySelector('[data-name="0"]')?.focus(); });
  else if (a === 'newround') return confirmBox('Start a new round? This clears every score and die on this phone.', () => {
    S = { view: 'setup', players: [], draft: [...S.players, '', '', '', '', '', ''].slice(0, 6), tee: S.tee, noDie: S.noDie, pay: [...PAY], acePar: true, skins: { ...S.skins, out: [...S.skins.out] }, course: null, holes: blank(), cur: 0 }; followHome(); save(); render(); });
  save(); render();
});
function renamePicks(oldP, newP) {
  const map = {}; oldP.filter(Boolean).forEach((p, i) => { if (newP[i]) map[p] = newP[i]; });
  S.holes.forEach(h => { if (h.pick && map[h.pick]) h.pick = map[h.pick]; });
}
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.matches('[data-q]')) CV.q = t.value;
  if (t.matches('[data-nq]')) { NQ = t.value; filterNearby(); }
  if (t.dataset.sy !== undefined && SC?.d && dtee()) SC.d.yds[t.dataset.n || ''][dtee().id][+t.dataset.sy] = t.value.trim();
  if (t.dataset.sh !== undefined && SC?.d) SC.d.hcp[t.dataset.n || ''][dtee()?.F ? 'F' : 'M'][+t.dataset.sh] = t.value.trim();
  if (t.dataset.tr !== undefined && SC?.d && dtee()) SC.d.rs[t.dataset.n || ''][dtee().id].r = t.value.trim();
  if (t.dataset.ts !== undefined && SC?.d && dtee()) SC.d.rs[t.dataset.n || ''][dtee().id].s = t.value.trim();
  if (t.matches('[data-tname]') && SC?.d && dtee()) dtee().name = t.value;
  if (t.matches('[data-scname]') && SC?.d) SC.d.name = t.value;
  if (t.matches('[data-scplace]') && SC?.d) SC.d.place = t.value;
  if (t.matches('[data-cname]')) ED.course.name = t.value;
  if (t.matches('[data-cplace]')) ED.course.place = t.value;
  if (t.dataset.name !== undefined) {
    S.draft[+t.dataset.name] = t.value; save();
    const c = document.querySelector('[data-act="clearnames"]'); if (c) c.disabled = !S.draft.some(x => x.trim());
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches('[data-tee]')) { S.tee = t.value; save(); render(); }
  if (t.matches('[data-st]')) CV.st = t.value;
  if (t.matches('[data-sctee]') && SC) { SC.tee = t.value; render(); }
  if (t.matches('[data-sctid]') && SC?.d) { SC.tid = t.value; render(); }
  if (t.matches('[data-tw]') && SC?.d && dtee()) { dtee().F = t.checked; render(); }
  if (t.matches('[data-tname]') && SC?.d) render();   // names in the picker and the column heading
});

document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-q]')) { e.preventDefault(); doSearch(); } });
if (['editcourse', 'course', 'atasc'].includes(S.view)) S.view = 'setup';
if (S.view === 'rolloff' && rolling) S.view = 'hole';
if (S.view === 'lb' || S.view === 'scard') S.view = 'setup';
flush();   // send any scores or courses that were waiting for signal
savedCourses().filter(c => !SH[c.id]).forEach(c => shareCourse(c));   // courses added before sharing existed: share them now
loadSH();
refreshShared(() => { loadSH(); if (['course', 'club', 'scard'].includes(S.view)) render(); });
if (S.course && S.course.id.startsWith('atascocita-') && !S.course.group) { const [f, b] = S.course.name.split(' – ')[1].split('/'); S.course = atascocita(f, b); }   // wolf-v6 kept 3 fixed pairings   // ED/CV are not saved across reloads
if (!Array.isArray(S.pay)) S.pay = [...PAY];
if (!S.skins) S.skins = { ...SKD }; if (!S.skins.out) S.skins.out = [];   // rounds saved before skins money (12-18)
if (S.acePar === undefined) S.acePar = true;   // default on (owner 2026-12-05 "Set the adaptive toggle default to on")
if (S.pay.length < PAY.length) S.pay = [...S.pay, ...PAY.slice(S.pay.length)];   // wolf-v8 had par/birdie/eagle only
if (S.noDie === undefined) { S.noDie = S.last3 === false ? 0 : 3; delete S.last3; }   // rounds saved before the last-2 option
if (!S.draft || S.draft.length < 6) S.draft = [...(S.draft || S.players), '', '', '', '', '', ''].slice(0, 6);
followHome();   // no scores and no course picked by hand: the top home course
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
