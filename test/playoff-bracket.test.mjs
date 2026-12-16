// From the first playoff week the card is Sleeper's live bracket, and the
// season sim must seed it identically (wins, then points-for). Each committed
// playoff snapshot is checked against that order, and a mis-seeded bracket must
// throw rather than price (season.mjs, assertSeedsMatchLiveBracket).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { readJson } from "../scripts/lib/json.mjs";
import * as P from "../scripts/lib/paths.mjs";
import { assertSeedsMatchLiveBracket } from "../scripts/season.mjs";

const seedOrder = (rosters) => {
  const rec = (r) => ({
    w: (r.settings?.wins ?? 0) + 0.5 * (r.settings?.ties ?? 0),
    pf: (r.settings?.fpts ?? 0) + (r.settings?.fpts_decimal ?? 0) / 100,
  });
  return [...rosters]
    .sort((a, b) => rec(b).w - rec(a).w || rec(b).pf - rec(a).pf || a.roster_id - b.roster_id)
    .map((r) => r.roster_id);
};

const leagues = readdirSync("public/data/leagues");
for (const id of leagues) {
  for (let week = 15; week <= 17; week++) {
    if (!existsSync(P.leagueWeekFile(id, week))) continue;
    const snap = readJson(P.leagueWeekFile(id, week));
    test(`${id} w${week}: Sleeper's live bracket matches seeds on wins then points-for`, () => {
      assert.ok(snap.bracket, "a playoff-week snapshot must carry the live bracket");
      assertSeedsMatchLiveBracket(seedOrder(snap.rosters), snap.bracket, snap.league.settings.playoff_teams);
    });
    test(`${id} w${week}: a swapped seed throws instead of pricing`, () => {
      const order = seedOrder(snap.rosters);
      [order[0], order[2]] = [order[2], order[0]];
      assert.throws(() => assertSeedsMatchLiveBracket(order, snap.bracket, snap.league.settings.playoff_teams));
    });
  }
}

test("w15 card: every game is a bracket game, and no bye seat plays", () => {
  for (const id of leagues) {
    if (!existsSync(P.bookFile(id, 15))) continue;
    const snap = readJson(P.leagueWeekFile(id, 15));
    const sheet = readJson(P.bookFile(id, 15));
    const byes = [3, 4].map((m) => snap.bracket.winners.find((g) => g.m === m).t1);
    for (const m of sheet.matchups) {
      assert.ok(m.round, `${id}: every playoff-week game carries its round`);
      assert.ok(!byes.includes(m.a.rosterId) && !byes.includes(m.b.rosterId), `${id}: a bye seat is on the card`);
    }
  }
});
