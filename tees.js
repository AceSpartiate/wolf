// Liberty Municipal Golf Course, all 10 tee sets from Squabbit (2026-12-04), copied from the Wolf sheet's Tees tab.
// [name, yards, rating, slope, yards per hole x18, hole handicaps x18]. Par is the same from every tee (wolf.js PAR).
const M = [9, 3, 17, 1, 7, 13, 15, 5, 11, 8, 6, 18, 14, 2, 10, 12, 4, 16];
const W = [11, 3, 17, 1, 9, 7, 15, 13, 5, 4, 10, 18, 2, 14, 8, 16, 6, 12];
const y = (s) => s.split(' ').map(Number);
export const COURSE = 'Liberty Municipal Golf Course';
export const TEES = [
  ['Black/Black', 6620, 72.4, 138, y('380 408 140 396 372 545 181 358 534 375 405 138 402 370 539 173 364 540'), M],
  ['Blue/Black', 6459, 71.4, 136, y('364 405 129 345 367 529 157 358 489 380 408 140 396 372 545 181 360 534'), M],
  ['White/Blue', 6241, 70.4, 133, y('358 390 134 375 351 497 138 344 509 364 405 129 345 367 529 157 360 489'), M],
  ['White/Blue (Women)', 6241, 76.2, 138, y('358 390 134 375 351 497 138 344 509 364 405 129 345 367 529 157 360 489'), M],
  ['Yellow/White', 5987, 69.0, 130, y('345 365 125 338 321 499 137 301 460 358 390 134 375 351 497 138 344 509'), M],
  ['Gold/Yellow', 5709, 67.5, 126, y('333 365 122 342 319 472 118 287 460 345 365 125 338 321 499 137 301 460'), M],
  ['Gold/Yellow (Women)', 5709, 73.2, 133, y('333 365 122 342 319 472 118 287 460 345 365 125 338 321 499 137 301 460'), M],
  ['Red/Gold', 5374, 66.2, 123, y('295 303 92 324 296 442 105 265 434 333 365 122 342 319 472 118 287 460'), W],
  ['Red/Red', 5138, 64.9, 121, y('295 303 92 324 296 442 105 265 434 330 303 90 323 271 442 119 265 439'), W],
  ['Red/Red (Women)', 5138, 70.3, 121, y('295 303 92 324 296 442 105 265 434 330 303 90 323 271 442 119 265 439'), W],
].map(([name, yards, rating, slope, yds, hcp]) => ({ name, yards, rating, slope, yds, hcp }));
