// Last place settles on Sleeper's toilet bowl from week 13 (season.mjs,
// TOILET_BOWL_SINCE_WEEK in build-book.mjs): losers advance and the 11 and 12
// seeds take the byes, so ANY seat that misses the playoffs can finish last.
import test from "node:test";
import assert from "node:assert/strict";
import { playToiletBowl } from "../scripts/season.mjs";

// rounds[r][team] is team's score in ladder round r; positions are team ids.
const rounds = (scores) => [0, 1, 2].map(() => Float64Array.from(scores));

test("six seats: a 7 seed that loses three straight finishes last", () => {
  // positions 0..5 are seeds 7..12; seed 7 (position 0) scores worst every week.
  const finish = playToiletBowl([0, 1, 2, 3, 4, 5], rounds([1, 50, 60, 70, 80, 90]));
  assert.equal(finish.at(-1), 0);
  assert.equal(finish.length, 6);
});

test("six seats: the 12 seed byes, then still finishes last by losing twice", () => {
  const finish = playToiletBowl([0, 1, 2, 3, 4, 5], rounds([90, 80, 70, 60, 50, 1]));
  assert.equal(finish.at(-1), 5);
});

test("six seats: round one is 7v10 and 8v9, losers advance to meet 12 and 11", () => {
  // Seeds 7 (0) and 8 (1) lose round one; 11 (4) and 12 (5) are strongest, so
  // the final is 7 v 8 and the lower of those two is last.
  const finish = playToiletBowl([0, 1, 2, 3, 4, 5], rounds([10, 20, 60, 70, 80, 90]));
  assert.equal(finish.at(-1), 0);
  assert.equal(finish.at(-2), 1);
});

test("four seats: the two round-one losers play for last", () => {
  const finish = playToiletBowl([0, 1, 2, 3], rounds([5, 10, 60, 70]));
  assert.equal(finish.at(-1), 0);
  assert.equal(finish.at(-2), 1);
});
