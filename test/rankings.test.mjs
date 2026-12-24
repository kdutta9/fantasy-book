// The all-time rankings page (scripts/rankings.mjs) scores settled seasons off
// the committed history files. These pin the parts most likely to be read wrong:
// who finished where, and all-play arithmetic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readJson } from "../scripts/lib/json.mjs";
import * as P from "../scripts/lib/paths.mjs";
import { allPlay, equityFor, expectedEquity, finishes, placeEquity, roundsPlayed, score } from "../scripts/lib/rankings.mjs";

const file = (season) => P.leagueHistoryFile("dkenasty", season);
const have = [2024, 2025].every((s) => existsSync(file(s)));

test("DKEnasty 2024 and 2025 finishes read off the winners bracket", { skip: !have }, () => {
  const f24 = finishes(readJson(file(2024)));
  assert.equal(f24[8], "champ"); // Garrett
  assert.equal(f24[6], "final"); // Jacob
  assert.deepEqual([f24[11], f24[12]].sort(), ["semi", "semi"]);
  assert.equal(f24[2], "miss");
  const f25 = finishes(readJson(file(2025)));
  assert.equal(f25[6], "champ");
  assert.equal(f25[10], "final");
  assert.equal(f25[3], "semi"); // Keeyan: bye, then lost the semi
  assert.equal(f25[8], "r1");
});

test("every season has exactly one champion, one finalist and two semifinalists", { skip: !have }, () => {
  for (const s of [2024, 2025]) {
    const counts = Object.values(finishes(readJson(file(s)))).reduce((c, r) => ({ ...c, [r]: (c[r] ?? 0) + 1 }), {});
    assert.equal(counts.champ, 1);
    assert.equal(counts.final, 1);
    assert.equal(counts.semi, 2);
  }
});

test("all-play: each week is one win split across every opponent", { skip: !have }, () => {
  const season = readJson(file(2024));
  const ap = allPlay(season);
  const weeks = Object.keys(season.weeks).length;
  const opponents = season.rosters.length - 1;
  for (const r of Object.values(ap)) assert.equal(r.w + r.l, weeks * opponents);
  const totalWins = Object.values(ap).reduce((n, r) => n + r.w, 0);
  assert.equal(totalWins, (weeks * season.rosters.length * opponents) / 2);
});

test("a completed season's title equity sums to the stage values", () => {
  assert.equal(equityFor("champ", 6) + equityFor("final", 6) + 2 * equityFor("semi", 6), 2);
  assert.equal(equityFor("r1", 6), 1 / 6);
});

test("a team still alive cannot be scored without finishing odds", { skip: !have }, () => {
  const season = readJson(file(2025));
  for (const m of season.winners) delete m.w;
  assert.throws(() => score([season]), /no finishing odds/);
});

test("a half-played bracket settles the teams already out and leaves the rest live", { skip: !have }, () => {
  const season = readJson(file(2025));
  season.status = "in_season";
  for (const m of season.winners) if (m.r > 1) delete m.w;
  assert.equal(roundsPlayed(season), 1);
  const f = finishes(season);
  assert.equal(f[8], "r1"); // Garrett lost in round one
  assert.equal(f[5], "r1");
  assert.deepEqual([3, 2, 6, 10].map((id) => f[id]), ["live", "live", "live", "live"]);
});

test("expected equity: a certain place is worth that place, and a live team beats its floor", () => {
  assert.equal(expectedEquity([100, 0, 0, 0, 0, 0], 6), 1);
  assert.equal(expectedEquity([0, 0, 0, 0, 100, 0], 6), 1 / 6);
  // Before round one, even a 2.7% title shot is worth more than the 1/6 it has banked.
  assert.ok(expectedEquity([2.7, 4, 6, 8.6, 29.7, 49], 6) > placeEquity(6, 6));
});
