/* Wolf with Dice: the rules engine. A line-by-line port of the "Wolf" Google Sheet's Scorecard formulas
   (2026-12-04), checked against that sheet by test/compare.mjs (kept out of this repo).
   Pure: no DOM. Used by index.html in the browser and by the test in node.

   round = { players: ['A','B','C','D'(,'E'(,'F'))],   6 players: app only, not in the sheet
             noDie: 0 | 2 | 3 (no die on the last N holes; old rounds: last3 true = 3), holes: [ {die, pick, bet, scores:[...]}, x18 ] }
     die    1-6 or null (last-3 holes: optional override = player number who picks)
     pick   null | player name | 'Wolf' | 'Wolf (forgot)'   (only asked when the die / last-3 rule says the roller picks)
     bet    'Regular' | 'Double' | 'Triple'                 (last-3 holes only)
     scores gross strokes per player, null = not in yet
   round.pay = [par, birdie, eagle, albatross, hole in one] $ per player (owner 2026-12-05: "the money should be variable";
   then "Add options for money with albatross and hole in ones ... logical progression for the defaults").
   Default par/birdie/eagle = the sheet's $2/$4/$6, then $8/$10. The sheet itself pays an albatross or ace as an eagle ($6).
   A hole in one pays the hole-in-one amount on any par, unless round.acePar (owner 2026-12-05 "a toggle that makes it
   adaptive"): then an ace pays by strokes under par - par 3 = eagle, par 4 = albatross, par 5 = the hole-in-one amount.
*/
export const PAY = [2, 4, 6, 8, 10];
export const PAR = [4, 4, 3, 4, 4, 5, 3, 4, 5, 4, 4, 3, 4, 4, 5, 3, 4, 5];

// Sheet columns -> names: U last3, V roller, W die, X mode (P partner, FW forced wolf, VW chosen wolf, FW2 forgot),
// Y partner (0 = none), AC winner (R roller side, O others, T push), AE base $, AF bet x, AG wolf x, AH pool.
export function scoreRound(round) {
  const P = round.players, n = P.length, out = [];
  const cum = new Array(n).fill(0);            // money so far, for the last-3 "most down" rule
  let prevRoller = 0;
  const pay = round.pay || PAY;
  for (let h = 1; h <= 18; h++) {
    const H = round.holes[h - 1] || {}, par = (round.par || PAR)[h - 1];   // round.par: the chosen course (2026-12-05)
    // No-die finish (owner 2026-12-04): last 3 holes (the sheet's checkbox) or sometimes only the last 2. `last3` = this hole has no die.
    const N = round.noDie ?? (round.last3 ? 3 : 0);
    const last3 = N > 0 && h > 18 - N;
    // V: roller (1-based)
    let roller, tie = false, tied = [];
    // tied (12-11): everyone level for most down on a no-die hole, in tee order; the app's roll-off screen settles it
    if (last3) { const m = Math.min(...cum); for (let s = 1; s <= n; s++) if (cum[s - 1] === m) tied.push(s); if (tied.length < 2) tied = []; }
    if (!last3) roller = ((h - 1) % n) + 1;
    else if (Number.isInteger(H.die) && H.die >= 1 && H.die <= n) roller = H.die;
    else {
      const min = Math.min(...cum), nx = (prevRoller % n) + 1;
      let best = 99;
      for (let s = 1; s <= n; s++) if (cum[s - 1] === min) {
        const d = (((s - nx) % n) + n) % n; if (d < best) { best = d; roller = s; }
      }
      tie = cum.filter(c => c === min).length > 1;
    }
    const die = last3 ? null : (Number.isInteger(H.die) ? H.die : null);           // W
    // 6 players (owner 2026-12-04): every face names a player, so no roll ever lets the roller choose.
    const picks = last3 || (die !== null && (n === 4 ? die >= 5 : n === 5 ? die >= 6 : false));   // roller chooses
    let mode = '';                                                                  // X
    if (picks) mode = !H.pick ? '' : H.pick === 'Wolf' ? 'VW' : H.pick === 'Wolf (forgot)' ? 'FW2' : 'P';
    else if (die !== null) mode = die === roller ? 'FW' : 'P';
    let partner = 0;                                                                // Y
    if (mode === 'P') partner = picks ? (P.indexOf(H.pick) + 1) : die;
    const sc = (H.scores || []).slice(0, n);
    const allIn = sc.length === n && sc.every(v => typeof v === 'number' && isFinite(v));   // Z
    let winner = '', base = null, gross = null, tier = null;
    const valid = mode !== '' && !(mode === 'P' && (partner === 0 || partner === roller));
    if (allIn && valid) {
      const mine = sc.filter((v, i) => i + 1 === roller || i + 1 === partner);
      const theirs = sc.filter((v, i) => i + 1 !== roller && i + 1 !== partner);
      const aa = Math.min(...mine) - (mode === 'FW' ? 0.5 : 0), ab = Math.min(...theirs);
      winner = aa < ab ? 'R' : ab < aa ? 'O' : 'T';
      gross = winner === 'R' ? aa + (mode === 'FW' ? 0.5 : 0) : winner === 'O' ? ab : null;
      if (gross !== null) { const d = gross - par; tier = (gross === 1 && !round.acePar) || d <= -4 ? 4 : d === -3 ? 3 : d === -2 ? 2 : d === -1 ? 1 : 0; base = pay[tier]; }
    }
    const betX = last3 ? ((H.bet === 'Double' && (h >= 17 || n >= 5)) ? 2 : (H.bet === 'Triple' && h === 18) ? 3 : 1) : 1;
    const wolfX = mode === 'VW' ? 2 : 1;
    // 6 players, 2 vs 4 (owner 2026-12-04): each of the 4 pays the per-player amount, so the pot is 4x (2-man team +$4 each on par).
    const pool = base === null ? null : partner === 0 ? (n - 1) * base * betX * wolfX : (n === 6 ? 4 : 3) * base * betX;
    const money = new Array(n).fill(null);
    if (winner) for (let p = 1; p <= n; p++) {
      if (winner === 'T') { money[p - 1] = 0; continue; }
      const onR = p === roller || p === partner;
      const sz = onR ? (partner === 0 ? 1 : 2) : (partner === 0 ? n - 1 : n - 2);
      money[p - 1] = (onR ? winner === 'R' : winner === 'O') ? pool / sz : -pool / sz;
    }
    money.forEach((m, i) => { if (m !== null) cum[i] += m; });
    out.push({ hole: h, par, last3, roller, tie, tied, die, picks, mode, partner, allIn, valid, winner, gross, base, betX, wolfX, pool, money,
      label: label(P, roller, partner, mode, winner, tier, betX, picks, die, n, last3, tie, H, gross) });
    prevRoller = roller;
  }
  const totals = P.map((_, i) => out.reduce((s, r) => s + (r.money[i] || 0), 0));
  const check = Math.round(totals.reduce((a, b) => a + b, 0) * 100) / 100;
  return { holes: out, totals, balanced: check === 0, n };
}

function label(P, roller, partner, mode, winner, tier, betX, picks, die, n, last3, tie, H, gross) {
  const R = P[roller - 1];
  if (picks && !H.pick) return last3 ? `${R} picks${tie ? ' (tie)' : ''}` : die === 5 ? 'Rolled 5: pick as they hit' : 'Rolled 6: pick';
  if (mode === 'P' && partner === roller) return "Can't pick the roller";
  if (!mode) return '';
  const team = partner === 0 ? R + (mode === 'VW' ? ' Wolf x2' : mode === 'FW' ? ' Wolf ½' : ' Wolf') : `${R}+${P[partner - 1]}`;
  if (!winner) return team + (betX > 1 ? ` (${betX === 2 ? 'Double' : 'Triple'})` : '');
  if (winner === 'T') return 'Push';
  const T = ['par', 'birdie', 'eagle', 'albatross', 'hole in one'];
  return `${winner === 'R' ? team : 'Others'} win, ${gross === 1 ? 'hole in one!' + (tier < 4 ? ` (paid as ${T[tier]})` : '') : T[tier]}`;
}

/** Bet choices the sheet offers on a last-3 hole (16: Regular/Double, 17: Regular/Double, 18: +Triple). */
export const betOptions = (h) => h === 18 ? ['Regular', 'Double', 'Triple'] : ['Regular', 'Double'];
