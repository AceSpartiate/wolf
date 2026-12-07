"""build_nearby.py - 2026-12-06. Owner: "I'd like all of these added to the Wolf app. I want Liberty and Atascocita up at
the top, but the rest should be available as well."

Reads coursedata/cards/NNN.json (scorecards collected per BRIEF.md) + coursedata/list.json (straight-line miles) and
writes ../nearby.js:
  NEARBY        18-hole courses in the app's course shape ({id, name, place, par, tees, src}) + mi, mins, access, conf
                (a true 9-hole course becomes 18 = the nine played twice)
  NEARBY_CLUBS  27/36-hole clubs stored as separate nines: the app offers any front + back (like Atascocita)
Skipped (printed): not open, no hole-by-hole pars, pars outside 3-6, duplicates, Liberty and Atascocita (built in already).
Drive minutes are rough: straight-line miles x 1.3 at 55 mph (same as courses_within_2h.md).
usage: python coursedata/build_nearby.py   (prints a report; writes nearby.js)"""
import glob, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'nearby.js')
MILES = {e['n']: e['mi'] for e in json.load(open(os.path.join(HERE, 'list.json'), encoding='utf-8'))}
SKIP_NAMES = re.compile(r'^(liberty municipal|atascocita)', re.I)   # built in with their own rows


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')[:60]


def ranks(h, n):
    """A hole-handicap list -> 0-based order (hardest first) or None if it is not a clean ranking of n holes."""
    if not isinstance(h, list) or len(h) != n or not all(isinstance(x, int) for x in h) or len(set(h)) != n:
        return None
    return sorted(range(n), key=lambda i: h[i])


def num(x):
    return x if isinstance(x, (int, float)) and x > 0 else None


def tee_list(c, holes):
    """Card tees -> app tees for one nine or 18 (yds only when complete). Women's tees get ' Women' (the app's convention)."""
    out, seen = [], set()
    for t in c.get('tees') or []:
        name = (t.get('name') or '').strip()
        if not name:
            continue
        if t.get('gender') == 'F' and 'women' not in name.lower():
            name += ' Women'
        if name in seen:
            continue
        seen.add(name)
        yds = t.get('yds') if isinstance(t.get('yds'), list) and len(t['yds']) == holes and all(isinstance(y, int) and 50 <= y <= 700 for y in t['yds']) else None
        out.append({'name': name, 'yards': num(t.get('yards')) or (sum(yds) if yds else None), 'rating': num(t.get('rating')),
                    'slope': num(t.get('slope')), 'yds': yds, 'F': t.get('gender') == 'F'})
    return out


def hcp18(order_f, order_b):
    """Two 9-hole hardest-first orders -> 18 hole handicaps (front odd, back even, the usual nine-pair convention)."""
    h = [0] * 18
    for r, i in enumerate(order_f):
        h[i] = 2 * r + 1
    for r, i in enumerate(order_b):
        h[9 + i] = 2 * r + 2
    return h


def finish_tees(tees, hm, hw):
    for t in tees:
        t['hcp'] = (hw if t['F'] and hw else hm)
        del t['F']
        if t['yards'] is None:
            t['yards'] = 0
    return tees


courses, clubs, report = [], {}, []
for path in sorted(glob.glob(os.path.join(os.environ.get('CARDS') or os.path.join(HERE, 'cards'), '*.json'))):
    try:
        card = json.load(open(path, encoding='utf-8-sig'))
    except ValueError as e:
        report.append(f'{os.path.basename(path)}: bad JSON {e}'); continue
    n = card.get('n')
    if card.get('status') != 'open':
        report.append(f"{n:>3} skip {card.get('status')}: {card.get('listed_name')}"); continue
    for c in card.get('courses') or []:
        name, par = (c.get('name') or '').strip(), c.get('par')
        name = re.sub(r'\s*\((formerly|now called|listed as)[^)]*\)', '', name).strip()   # keep the app's list short
        tag = f'{n:>3} {name}'
        if SKIP_NAMES.match(name):
            report.append(f'{tag}: built in already'); continue
        if not isinstance(par, list) or len(par) not in (9, 18) or not all(isinstance(p, int) and 3 <= p <= 6 for p in par):
            report.append(f'{tag}: no usable pars ({c.get("confidence")})'); continue
        base = {'place': c.get('place') or '', 'mi': MILES.get(n), 'access': c.get('access') or '', 'conf': c.get('confidence') or 'low'}
        if c.get('nines_club') and len(par) == 9:
            club = c['nines_club'].strip()
            k = slug(club)
            cl = clubs.setdefault(k, {'id': 'nb-' + k, 'name': club, **base, 'notes': card.get('notes') or '', 'nines': []})
            if any(x['name'] == name for x in cl['nines']):
                continue
            short = re.sub(r'\s+nine$', '', re.split(r'\s+[-–]\s+', name)[-1], flags=re.I) or name   # 'Club - Shore nine' -> 'Shore'
            cl['nines'].append({'name': short, 'par': par, 'tees': tee_list(c, 9), 'hm': ranks(c.get('hcp_men'), 9),
                                'hw': ranks(c.get('hcp_women'), 9)})
            if base['conf'] == 'low' or cl['conf'] == 'low':
                cl['conf'] = 'low'
            continue
        if len(par) == 9:   # a true 9-hole course: played twice
            t9 = tee_list(c, 9)
            for t in t9:
                t['yds'] = t['yds'] * 2 if t['yds'] else None
                t['yards'] = t['yards'] * 2 if t['yards'] else None
                if t['rating'] and t['rating'] < 50:
                    t['rating'] = round(t['rating'] * 2, 1)
            hm, hw = ranks(c.get('hcp_men'), 9), ranks(c.get('hcp_women'), 9)
            course = {'name': name + ' (9 holes, twice)', 'par': par * 2,
                      'tees': finish_tees(t9, hcp18(hm, hm) if hm else None, hcp18(hw, hw) if hw else None)}
        else:
            hm, hw = c.get('hcp_men'), c.get('hcp_women')
            ok = lambda h: h if isinstance(h, list) and sorted(h) == list(range(1, 19)) else None
            course = {'name': name, 'par': par, 'tees': finish_tees(tee_list(c, 18), ok(hm), ok(hw))}
        course.update(id='nb-' + slug(name), src='built-in', **base)
        if any(x['id'] == course['id'] for x in courses):
            report.append(f'{tag}: duplicate name, skipped'); continue
        courses.append(course)

for cl in clubs.values():
    if len(cl['nines']) < 2:   # a lone nine of a "club": treat as a 9-hole course played twice
        report.append(f"club {cl['name']}: only {len(cl['nines'])} nine(s), dropped - check the card")
clubs = [c for c in clubs.values() if len(c['nines']) >= 2]
mins = lambda mi: round((mi or 0) * 1.3 / 55 * 60)
for x in courses + clubs:
    x['mins'] = mins(x['mi'])
key = lambda x: (x['mins'], x['name'])
courses.sort(key=key); clubs.sort(key=key)

js = ('/* Built-in courses within about 2 hours of Liberty (generated by coursedata/build_nearby.py from coursedata/cards;\n'
      '   do not edit by hand: fix the card and rebuild). Pars checked against scorecards; mins = rough drive time. */\n'
      f'export const NEARBY = {json.dumps(courses, ensure_ascii=False, separators=(",", ":"))};\n'
      f'export const NEARBY_CLUBS = {json.dumps(clubs, ensure_ascii=False, separators=(",", ":"))};\n')
open(OUT, 'w', encoding='utf-8', newline='\n').write(js)
print('\n'.join(report))
print(f'{len(courses)} courses, {len(clubs)} nines clubs ({sum(len(c["nines"]) for c in clubs)} nines); '
      f'low confidence: {[x["name"] for x in courses + clubs if x["conf"] == "low"]}; nearby.js {len(js) // 1024} KB')
