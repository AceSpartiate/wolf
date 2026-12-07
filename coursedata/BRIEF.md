# Course scorecard collection brief (Wolf with Dice app, 2026-12-06)

The owner wants every golf course within about 2 hours of Liberty, TX built into a phone golf-scoring app. The app's
money depends ONLY on each hole's par, so **per-hole pars must be right**. Tees (yards, course rating, slope, per-hole
yards, hole handicaps) are shown if present and are a bonus.

## Your job
For each numbered entry in your chunk file (`coursedata/chunk_N.txt`; the list came from OpenStreetMap, so some entries
are closed courses, duplicates, sub-nines or misnamed), write ONE file `coursedata/cards/NNN.json` (NNN = the entry
number, zero-padded to 3 digits) in UTF-8 without a BOM. Write nothing else anywhere except your own scratch notes under
`coursedata/scratch/` if you need them. Do not edit app code.

## Where to look (web)
Use WebSearch and WebFetch. Good per-hole sources, best first:
1. The course's own website scorecard page or scorecard PDF/image.
2. BlueGolf (`*.bluegolf.com` course pages have a Scorecard tab with par, yards, handicap, rating/slope per tee).
3. GolfPass / GolfLink / Golfify / 18Birdies / mScorecard / greenskeeper.org scorecard pages.
4. USGA Course Rating Database (ncrdb.usga.org) for rating/slope per tee (no pars).
5. OpenGolfAPI (`https://api.opengolfapi.org/v1/courses/search?q=NAME&state=TX`, then `/v1/courses/ID/holes` and `/ID/tees`):
   OpenStreetMap-based, often junk for small Texas courses (e.g. eighteen par 4s). Only as a second source.
Never invent or guess a par. A par set counts as **high** confidence when two independent sources agree hole by hole
(or one official course scorecard whose holes add to the published total), **medium** for one third-party scorecard
whose holes add up to the published total, **low** otherwise. If you cannot find hole-by-hole pars, set `"par": null`.

## Status
- `open`: a playable course today.
- `closed`: closed/redeveloped (cite the source, e.g. news article). No scorecard needed.
- `duplicate`: the same course as another entry in the list (give `dup_of` = that entry number) or a nine/route that
  belongs to a course you describe elsewhere.
- `not_a_course`: range, mini golf, footgolf, par-3 practice area, school facility.
- `unknown`: can't tell.
Multi-course clubs: one entry may hold several `courses` (e.g. a club with two 18s); 27-hole clubs: give each NINE as a
9-hole course with `"nines_club": "<club name>"` so the app can offer any front + back (like its Atascocita picker), and say
which 18-hole pairings the club normally plays in `notes`. A true 9-hole course: `"holes": 9`, `par` = 9 values.

## File shape
```json
{
  "n": 12,
  "listed_name": "name as in the chunk file",
  "status": "open",
  "dup_of": null,
  "courses": [
    {
      "name": "Official course name (club - course if a club has several)",
      "place": "City, TX",
      "access": "public | semi-private | private | resort | military",
      "holes": 18,
      "nines_club": null,
      "par": [4,4,3,5,4,4,3,4,5, 4,4,3,5,4,4,3,4,5],
      "tees": [
        {"name": "Blue", "gender": "M", "yards": 6500, "rating": 71.2, "slope": 128, "yds": [380, "... 18 values or null"]},
        {"name": "Red", "gender": "F", "yards": 5100, "rating": 70.1, "slope": 121, "yds": null}
      ],
      "hcp_men": [ "... 18 hole handicap ranks or null" ],
      "hcp_women": null,
      "sources": ["https://..."],
      "par_check": "how you verified the pars, e.g. 'course scorecard PDF; holes total 72 = GolfPass listed par 72'",
      "confidence": "high"
    }
  ],
  "notes": ""
}
```
Ratings: a tee with no rating/slope found gets `null` for those. Women's ratings go in a separate tee object with
`"gender": "F"` (same name is fine). Keep `yds` null unless you have all 18 (or all 9) values for that tee.

## When you finish
Reply with a short table: entry number, status, course name(s), confidence, and anything odd. Keep the reply under
350 words; the files are the deliverable.
