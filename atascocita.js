/* Atascocita Golf Club (owner 2026-12-05: "We play over there a bunch ... It has 3, 9 holes"; then "They can be played in
   more configurations than that. We'll need to support all of the various possibilities. And it needs to be intuitive.")
   Three nines - Pinehurst, Point, Shores - and the player picks any front nine and any back nine (9 ways, the same nine
   twice included). One "Atascocita Golf Club" row in the course list opens the nine picker.

   Source: Squabbit's scorecards for its three pairings (Pinehurst/Point, Point/Shores, Shores/Pinehurst), read 2026-12-05.
   - Pars and per-hole yards (Blue, White, Green, Red; the women's sets share their colour's yards) are per nine.
   - Hole handicaps: Squabbit numbers the front nine odd and the back nine even, and every nine keeps the same order in
     both spots (checked on all three nines), so each nine stores its 1-9 rank: front = 2r-1, back = 2r.
     The Green tees (and Green (Women)) use their own order; Blue/White/Red use the men's.
   - Ratings and slopes per nine were solved from the three pairings (rating = sum of the nines, slope = their average);
     every result came out a clean 0.1 / whole number and reproduces Squabbit's three pairings exactly. The other six
     orders use the same nines, so their ratings are the same arithmetic a scorecard uses.
   ceiling: if the club re-rates, re-read Squabbit's three pairings and re-solve (see LOCAL notes in HANDOFF.md). */
export const NINE_NAMES = ['Pinehurst', 'Point', 'Shores'];
const TEE_NAMES = ['Blue', 'White', 'Green', 'Green (Women)', 'Red', 'Red (Women)'];

export const NINES = {
  Pinehurst: {
    par: [4, 4, 4, 3, 5, 4, 4, 3, 4],
    rank: { men: [1, 3, 5, 9, 8, 6, 2, 7, 4], green: [4, 7, 2, 8, 1, 6, 5, 9, 3] },
    yds: { Blue: [385, 380, 368, 180, 505, 438, 415, 192, 400], White: [370, 360, 358, 168, 490, 395, 380, 180, 380],
           Green: [358, 340, 348, 155, 440, 343, 345, 153, 360], Red: [287, 320, 338, 120, 430, 318, 335, 140, 328] },
    rs: { Blue: [36.0, 131], White: [35.2, 129], Green: [34.1, 121], 'Green (Women)': [36.7, 127], Red: [33.4, 115], 'Red (Women)': [35.7, 120] },
  },
  Point: {
    par: [5, 3, 4, 4, 3, 4, 5, 4, 4],
    rank: { men: [8, 7, 3, 2, 9, 1, 5, 6, 4], green: [3, 8, 7, 6, 9, 1, 4, 2, 5] },
    yds: { Blue: [545, 189, 395, 380, 188, 400, 550, 403, 403], White: [480, 173, 375, 350, 165, 375, 519, 385, 385],
           Green: [440, 157, 330, 295, 150, 340, 461, 335, 350], Red: [425, 125, 290, 275, 100, 325, 389, 290, 335] },
    rs: { Blue: [37.1, 133], White: [36.4, 131], Green: [35.5, 127], 'Green (Women)': [38.8, 139], Red: [34.0, 113], 'Red (Women)': [36.6, 130] },
  },
  Shores: {
    par: [5, 3, 4, 4, 4, 4, 4, 3, 4],
    rank: { men: [2, 8, 1, 3, 4, 5, 7, 9, 6], green: [1, 9, 5, 4, 2, 7, 6, 8, 3] },
    yds: { Blue: [540, 168, 415, 390, 400, 390, 370, 215, 375], White: [460, 135, 400, 345, 375, 365, 350, 188, 345],
           Green: [440, 130, 365, 300, 350, 330, 310, 163, 335], Red: [385, 105, 335, 255, 300, 270, 267, 135, 287] },
    rs: { Blue: [36.1, 133], White: [35.6, 131], Green: [34.3, 125], 'Green (Women)': [36.6, 125], Red: [33.0, 103], 'Red (Women)': [34.8, 124] },
  },
};

export const ATASC_ID = 'atascocita';
export const ATASC_NAME = 'Atascocita Golf Club';
export const ATASC_PLACE = 'Atascocita, TX';
export const ninePar = (n) => NINES[n].par.reduce((a, b) => a + b, 0);

/* The 18-hole course for a front nine and a back nine (may be the same nine). */
export function atascocita(front, back) {
  const F = NINES[front], B = NINES[back];
  return {
    id: `${ATASC_ID}-${front}-${back}`.toLowerCase(), group: ATASC_ID, front, back,
    name: `Atascocita – ${front}/${back}`, place: ATASC_PLACE,
    par: [...F.par, ...B.par],
    tees: TEE_NAMES.map(name => {
      const col = name.split(' ')[0], set = col === 'Green' ? 'green' : 'men';
      const yds = [...F.yds[col], ...B.yds[col]];
      return { name, yards: yds.reduce((a, c) => a + c, 0),
               rating: Math.round((F.rs[name][0] + B.rs[name][0]) * 10) / 10,
               slope: Math.round((F.rs[name][1] + B.rs[name][1]) / 2), yds,
               hcp: [...F.rank[set].map(r => 2 * r - 1), ...B.rank[set].map(r => 2 * r)] };
    }),
    src: 'built-in',
  };
}
