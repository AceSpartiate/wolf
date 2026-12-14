/* Courses (owner 2026-12-05: "an option for other golf courses", any course, phone app only; the Google Sheet stays
   Liberty-only). A course = { id, name, place, par[18], tees[{ name, yards, rating, slope, yds[18]|null, hcp[18]|null }], src }.
   Liberty is built in. Others come from a free search (OpenGolfAPI: OpenStreetMap-based, ODbL, no key, CORS open) or are
   typed in; either way the player checks the pars, and the course is saved on this phone only.
   ceiling: the search is name-based and its small-course data is patchy (some entries are filler such as eighteen
   par-4s), so fetched pars are always shown for checking with warnings, never used blind. */
import { TEES, COURSE } from './tees.js';
import { PAR } from './wolf.js';

export const LIBERTY = { id: 'liberty', name: COURSE, place: 'Liberty, TX', par: PAR, tees: TEES, src: 'built-in' };
// Hole guide videos (YouTube, golf channel), by course id then hole index. Liberty 2026-12-07 from
// Liberty Hole Guides/work/yt_ledger.json (current keys only, not the NN_old_v1 replacements).
export const HOLE_VIDEOS = { liberty: ["zaTxq-YjDzg", "5xzF7HNNzJ8", "ajcZdFEFcTQ", "_98Nr6V9FhU", "6Moe-30XLdw", "pNZrq7zM1KM", "3dOm5AKgCfo", "i7KT_aufHp4", "Y48DXxHqzYo", "Oj6ZHoMAij0", "ZkGbH5iYh00", "FoCeXOFZIxQ", "dLYt6IP8JzQ", "RXj2EesRtF8", "8h8n6vaKEts", "_MUnBclnQfY", "QKkVcB9eoyc", "8u__SgYs19c"],
  // Eagle Pointe 2026-12-08 (Blue-tee videos, 15-18 on the 4-4-3-5 card), from Hole Guide Pipeline/courses/eagle-pointe/work/yt_ledger.json
  "nb-eagle-pointe-golf-club": ["9QAzBiSrLPI", "BPCq3h1l1uc", "op3-AS2Qx_A", "HCNOBN_a_9M", "ZGZI7awcs68", "GCVr8kkw4Sw", "8j1pQdUoUgA", "HN8tAMw8HIc", "XMqVioQeqRA", "CuGPpPaeagE", "zZROKZ7ydws", "0TQQM5nHCqs", "XUXtYU3EphI", "aabWTCmGl0E", "KUdSMlc4n9U", "u-M4HOPLqD4", "EnsQEqTwpNk", "4pUzw1HR3c0"],
  // Highland Pines 2026-12-13 (Masters-tee videos), from Hole Guide Pipeline/courses/highland-pines/work/yt_ledger.json
  "nb-highland-pines-golf-club": ["q4XAK3jQYEQ", "bP6x-zckBL4", "jelF2jGTDEE", "YuWpEEFQOzQ", "_H7yzRY_L5E", "pyefrwT_Lho", "j3SM-xfJ37A", "V_yR9rJUKwo", "6kHIfXzWINA", "dDg2WP5GjcE", "Uf-u5jkcxW4", "pI8bM5EybVM", "V2wcYev8XUA", "NLOKqMfbbAo", "m3FN_89tBV0", "htHJNS0Yll4", "RFcVFQOiRM0", "KF9Ykv0b3iQ"] };
// Atascocita 2026-12-08, per nine (Blue-tee videos), from Atascocita Hole Guides/work/yt_ledger.json. A round's course
// is a front/back pair (atascocita.js), so hole i < 9 is the front nine's hole i+1, else the back nine's.
export const NINE_VIDEOS = {"Pinehurst": ["TGmKr2OPVZU", "Egp8Fi1bAys", "wRTox52A3ys", "rkm5qseZTFk", "fb50hVpeXoM", "mjfGn7towZI", "1GP5iXc-snU", "I6Ayw0nTm34", "KSQfn3NReCs"], "Point": ["TcSndQgU4bA", "-jBuUuovyts", "Rp5ro-OGJOA", "52fWeEC366c", "57alINMeMu4", "_itiIaK0BZo", "C_UnfScGnwE", "PAuTgUhyWoY", "qYe_mSCJIb0"], "Shores": ["ruHt6Yfvk2g", "QQ8CvU1-ASk", "S41jHhCONzw", "a10D2N5R6rs", "Y4Xh5CJODRo", "ibDhH6pmvBU", "5_BfHn3P1-U", "YIAz84xVm54", "gzKAXsc05xQ"]};
// Yardage-book cuts (2026-12-13, Highland Pines first): the same hole guide with exact numbers on screen + the book page.
export const YB_VIDEOS = {"nb-highland-pines-golf-club": ["d9KZo2x0FJ8", "8MjA6K5E3Xk", "pGf_JX9KAw8", "T4cAMH4S03o", "s4EKNJ7EeuQ", "2j4n7m4ESWE", "3tQa7Z2DbwA", "Qm6huSWa1ts", "7K7Uq8WF8Qk", "0s8YrTzTfq4", "O63ZCz8a8ew", "aKJqXp9Q1xk", "z19GRCNn92k", "N1_cMicbck8", "ZGcRwKee5-4", "xJrzzM9GAVc", "-JzHuSUqksE", "HEaMpDT4VdM"]};
export function holeYB(c, i) { return (YB_VIDEOS[c.id] || [])[i] || ''; }
export function holeVideo(c, i) {   // YouTube id for hole index i of course c, or ''
  if (c.group === 'atascocita' && c.front && c.back) return (NINE_VIDEOS[i < 9 ? c.front : c.back] || [])[i % 9] || '';
  return (HOLE_VIDEOS[c.id] || [])[i] || '';
}
// Green reads (12-09, owner: "for the holes that we have lidar data for ... you just see the green by itself (and fringe
// and bunkers that are around it) with the lidar picture"): pictures from tools/green_reads.py in greens/<course>/.
const NINE_PREFIX = { Pinehurst: 'pi', Point: 'po', Shores: 'sh' };
export function greenRead(c, i) {   // picture path for hole index i of course c, or ''
  if (c.id === 'liberty') return `greens/liberty/${i % 9 + 1}.jpg`;
  if (c.group === 'atascocita' && c.front && c.back) { const p = NINE_PREFIX[i < 9 ? c.front : c.back]; return p ? `greens/atascocita/${p}${i % 9 + 1}.jpg` : ''; }
  if (c.id === 'nb-eagle-pointe-golf-club') return `greens/nb-eagle-pointe-golf-club/h${String(i + 1).padStart(2, '0')}.jpg`;
  if (c.id === 'nb-highland-pines-golf-club') return `greens/nb-highland-pines-golf-club/h${String(i + 1).padStart(2, '0')}.jpg`;
  return '';
}
const KEY = 'wolf.courses.v1';
const API = 'https://api.opengolfapi.org/v1/courses';
export const CREDIT = 'Course search: OpenGolfAPI · data © OpenStreetMap contributors (ODbL)';

export function savedCourses() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
export function saveCourse(c) {
  const all = savedCourses().filter(x => x.id !== c.id);
  all.unshift(c);
  localStorage.setItem(KEY, JSON.stringify(all));   // no cap: a course the user added stays until they remove it (owner 2026-12-06)
  try { navigator.storage?.persist?.(); } catch (e) {}   // ask the browser not to clear this site's storage
}
export function removeCourse(id) { localStorage.setItem(KEY, JSON.stringify(savedCourses().filter(x => x.id !== id))); }
export const allCourses = () => [LIBERTY, ...savedCourses()];   // Atascocita has its own row + nine picker (atascocita.js)

async function getJSON(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(r.status === 429 ? 'Too many searches today; try again tomorrow.' : `Search failed (${r.status}).`);
    return await r.json();
  } catch (e) {
    throw new Error(e.name === 'AbortError' || e instanceof TypeError ? 'No connection to the course search. Check your signal, or type the course in.' : e.message);
  } finally { clearTimeout(t); }
}

export async function searchCourses(q, state) {
  const d = await getJSON(`${API}/search?q=${encodeURIComponent(q.trim())}${state ? `&state=${state}` : ''}`);
  return (d.courses || []).filter(c => c.name).slice(0, 25)
    .map(c => ({ id: c.id, name: c.name, place: [c.city, c.state].filter(Boolean).join(', '), par: c.par }));
}

/* Fetch one course's holes + tees and turn them into a draft course plus warnings for the player to check. */
export async function fetchCourse(hit) {
  const [h, t] = await Promise.all([getJSON(`${API}/${hit.id}/holes`), getJSON(`${API}/${hit.id}/tees`).catch(() => ({ tees: [] }))]);
  let holes = (h.holes || []).filter(x => x.number >= 1).sort((a, b) => a.number - b.number);
  const warn = [];
  if (!holes.length) warn.push('The search has no hole-by-hole pars for this course. Set each par below.');
  let nine = false;
  if (holes.length === 9) { nine = true; holes = [...holes, ...holes]; warn.push('This is a 9-hole course: the 9 are played twice. Check the back nine.'); }
  if (holes.length && holes.length !== 18) { warn.push(`The search has ${holes.length} holes, not 18. Check every par.`); holes = []; }
  const par = holes.length ? holes.map(x => [3, 4, 5].includes(x.par) ? x.par : 4) : new Array(18).fill(4);
  if (holes.some(x => ![3, 4, 5].includes(x.par))) warn.push('Some holes had no par; they are set to 4. Check them.');
  const tees = (t.tees || []).filter(x => x.tee_name).map(x => {
    const col = (x.tee_color || x.tee_name || '').toLowerCase();
    const yds = holes.length && holes.every(z => z.yardages && z.yardages[col]) ? holes.map(z => z.yardages[col]) : null;
    const hcp = holes.length && holes.every(z => z.handicap_index) ? holes.map(z => z.handicap_index) : null;
    return { name: x.tee_name + (x.gender === 'Female' ? ' (Women)' : ''), yards: (x.yardage || 0) * (nine ? 2 : 1) || null,
             rating: x.course_rating ? x.course_rating * (nine && x.course_rating < 50 ? 2 : 1) : null,
             slope: x.slope || null, yds, hcp };
  });
  const course = { id: 'oga-' + hit.id, name: hit.name, place: hit.place, par, tees, src: 'search' };
  return { course, warn, listedPar: hit.par || null };   // par checks run live in the editor, so fixes clear them
}

/* Warnings about a set of pars (fetched or typed). listedPar = the course total the search reported, if any. */
export function checkPars(c, listedPar) {
  const w = [], tot = c.par.reduce((a, b) => a + b, 0);
  if (c.par.every(p => p === c.par[0])) w.push(`Every hole is a par ${c.par[0]}. That is almost surely wrong: check the scorecard.`);
  if (listedPar && listedPar !== tot && listedPar * 2 !== tot) w.push(`The holes add up to ${tot}, but the course is listed as par ${listedPar}. One of them is off.`);
  if (tot < 60 || tot > 76) w.push(`Total par ${tot} is unusual for 18 holes. Double-check.`);
  return w;
}

export function blankCourse() {
  return { id: 'my-' + Date.now().toString(36), name: '', place: '', par: new Array(18).fill(4), tees: [], src: 'typed' };
}
