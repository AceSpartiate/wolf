/* Atascocita Golf Club (owner 2026-12-05: "We play over there a bunch ... It has 3, 9 holes ... When switching courses,
   let's make it so that those are fully supported"). Three nines - Pinehurst, Point, Shores - played as the three
   18-hole pairings Squabbit lists: Pinehurst/Point, Point/Shores, Shores/Pinehurst. Every number below was read from
   Squabbit's scorecards on 2026-12-05 (per-hole yards for the 4 tee colours, ratings/slopes for all 6 tee sets, hole
   handicaps per pairing; yardage totals cross-checked against Squabbit's). Hole handicaps change with the pairing
   because Squabbit gives the front nine the odd numbers, and the Green tees use their own handicap order.
   ceiling: only the three pairings Squabbit has; a reversed order (e.g. Point/Pinehurst) would need its own handicaps. */
const NINES = {
  Pinehurst: { par: [4, 4, 4, 3, 5, 4, 4, 3, 4], yds: {
    Blue: [385, 380, 368, 180, 505, 438, 415, 192, 400], White: [370, 360, 358, 168, 490, 395, 380, 180, 380],
    Green: [358, 340, 348, 155, 440, 343, 345, 153, 360], Red: [287, 320, 338, 120, 430, 318, 335, 140, 328] } },
  Point: { par: [5, 3, 4, 4, 3, 4, 5, 4, 4], yds: {
    Blue: [545, 189, 395, 380, 188, 400, 550, 403, 403], White: [480, 173, 375, 350, 165, 375, 519, 385, 385],
    Green: [440, 157, 330, 295, 150, 340, 461, 335, 350], Red: [425, 125, 290, 275, 100, 325, 389, 290, 335] } },
  Shores: { par: [5, 3, 4, 4, 4, 4, 4, 3, 4], yds: {
    Blue: [540, 168, 415, 390, 400, 390, 370, 215, 375], White: [460, 135, 400, 345, 375, 365, 350, 188, 345],
    Green: [440, 130, 365, 300, 350, 330, 310, 163, 335], Red: [385, 105, 335, 255, 300, 270, 267, 135, 287] } },
};

// [front, back, men's hole handicaps (Blue/White/Red), Green-tee hole handicaps, {tee: [rating, slope]}]
const PAIRS = [
  ['Pinehurst', 'Point',
    [1, 5, 9, 17, 15, 11, 3, 13, 7, 16, 14, 6, 4, 18, 2, 10, 12, 8],
    [7, 13, 3, 15, 1, 11, 9, 17, 5, 6, 16, 14, 12, 18, 2, 8, 4, 10],
    { Blue: [73.1, 132], White: [71.6, 130], Green: [69.6, 124], 'Green (Women)': [75.5, 133], Red: [67.4, 114], 'Red (Women)': [72.3, 125] }],
  ['Point', 'Shores',
    [15, 13, 5, 3, 17, 1, 9, 11, 7, 4, 16, 2, 6, 8, 10, 14, 18, 12],
    [5, 15, 13, 11, 17, 1, 7, 3, 9, 2, 18, 10, 8, 4, 14, 12, 16, 6],
    { Blue: [73.2, 133], White: [72.0, 131], Green: [69.8, 126], 'Green (Women)': [75.4, 132], Red: [67.0, 108], 'Red (Women)': [71.4, 127] }],
  ['Shores', 'Pinehurst',
    [3, 15, 1, 5, 7, 9, 13, 17, 11, 2, 6, 10, 18, 16, 12, 4, 14, 8],
    [1, 17, 9, 7, 3, 13, 11, 15, 5, 8, 14, 4, 16, 2, 12, 10, 18, 6],
    { Blue: [72.1, 132], White: [70.8, 130], Green: [68.4, 123], 'Green (Women)': [73.3, 126], Red: [66.4, 109], 'Red (Women)': [70.5, 122] }],
];

export const ATASCOCITA = PAIRS.map(([f, b, men, green, rs]) => ({
  id: `atascocita-${f}-${b}`.toLowerCase(),
  name: `Atascocita – ${f}/${b}`,
  place: 'Atascocita, TX',
  par: [...NINES[f].par, ...NINES[b].par],
  tees: Object.entries(rs).map(([name, [rating, slope]]) => {
    const col = name.split(' ')[0], yds = [...NINES[f].yds[col], ...NINES[b].yds[col]];
    return { name, yards: yds.reduce((a, c) => a + c, 0), rating, slope, yds, hcp: col === 'Green' ? green : men };
  }),
  src: 'built-in',
}));
