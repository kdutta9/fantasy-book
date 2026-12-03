// Week 13 specials, DKEnasty and Nick's. Kunal asked (2026-12-02) for "Lucky
// Week 13": Tal's Amazing Race odds against the house's in DKEnasty, and the Road
// to the Bus Stop in Nick's.
//
// Same shape as specials-w12.mjs: NOT a builder input. It prints one block per
// league to paste into content/<league>/w13.md, and every assumption is in INPUTS.
// Each league's block reads only that league's own sheet, record and schedule
// (prose-no-cross-league).
//
// Two weeks of regular season are left, and every race market here depends on
// how weeks 13 AND 14 land together, so a sheet column can't price them. This
// script runs its own small sim:
//   - week 13: each seat's sheet lineup, player by player, through the sheet's
//     own variance model (compileLineup / drawTeam), the same draw as the card;
//   - week 14 and the two ladder rounds: the sheet's restOfSeason team figure,
//     Normal with the model's team σ;
//   - seeding on wins, then points-for (Sleeper's tiebreak, and season.mjs's);
//   - last place off Sleeper's toilet bowl, through season.mjs's own
//     playToiletBowl: losers advance, the 11 and 12 seeds bye, so every seat
//     that misses the playoffs can finish last (Kunal, 2026-12-02).
// The validation lines print this sim's playoff and last-place odds next to the
// sheet's. They won't match exactly (the sheet also redraws each player's season
// form), but they should be close.
//
//   node scripts/props/specials-w13.mjs

import { readJson } from "../lib/json.mjs";
import * as P from "../lib/paths.mjs";
import { price } from "../lib/pricing.mjs";
import { compileLineup, drawTeam } from "../engine.mjs";
import { mulberry32 } from "../lib/rng.mjs";
import { playToiletBowl } from "../season.mjs";

const INPUTS = {
  sims: 50000,
  seed: 1313,
  // One team's weekly score σ, the model's own figure (CLAUDE.md: 23.2).
  teamSigma: 23.2,
  // Tal's text (DKEnasty group chat, via Kunal 2026-12-02): who sneaks into the
  // playoffs. American odds, as he sent them.
  talsBoard: [
    { who: "Snoy", rosterId: 12, odds: -120 },
    { who: "Commish", rosterId: 1, odds: 150 },
    { who: "🏳️‍🌈🐀", rosterId: 8, odds: 250 },
    { who: "Burnes", rosterId: 4, odds: 1000 },
  ],
  // Lane went to a Chargers practice "to see my RB1 in person and give him some
  // inspiration". Omarion Hampton, Lane's RB1, on Lane's sheet lineup.
  inspired: { rosterId: 1, player: "Omarion Hampton", line: 20 },
};

const variance = readJson(P.configPath("variance.json"));
const implied = (odds) => (odds < 0 ? -odds / (-odds + 100) : 100 / (odds + 100));

function gaussian(rng) {
  let u = 0;
  while (u === 0) u = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

function simulate(id, week) {
  const s = readJson(P.bookFile(id, week));
  const league = readJson(P.leagueWeekFile(id, week));
  const schedule = readJson(P.leagueFile(id, "schedule")).weeks;
  const ids = league.rosters.map((r) => r.roster_id).sort((a, b) => a - b);
  const banked = new Map(league.rosters.map((r) => [r.roster_id, { w: r.settings.wins, pf: r.settings.fpts + r.settings.fpts_decimal / 100 }]));
  const thisWeek = new Map(s.lineups.map((l) => [l.rosterId, compileLineup(l.players, variance)]));
  const ros = new Map(s.restOfSeason.map((r) => [r.rosterId, r.projected]));
  const rng = mulberry32(INPUTS.seed);
  const out = [];
  for (let i = 0; i < INPUTS.sims; i++) {
    const w = new Map(ids.map((r) => [r, banked.get(r).w]));
    const pf = new Map(ids.map((r) => [r, banked.get(r).pf]));
    const wk13 = new Map(ids.map((r) => [r, drawTeam(thisWeek.get(r), rng)]));
    const wk14 = new Map(ids.map((r) => [r, ros.get(r) + INPUTS.teamSigma * gaussian(rng)]));
    for (const [wk, sc] of [[week, wk13], [week + 1, wk14]]) {
      for (const [a, b] of schedule[wk]) {
        pf.set(a, pf.get(a) + sc.get(a));
        pf.set(b, pf.get(b) + sc.get(b));
        w.set(a, w.get(a) + (sc.get(a) > sc.get(b) ? 1 : 0));
        w.set(b, w.get(b) + (sc.get(b) > sc.get(a) ? 1 : 0));
      }
    }
    const order = [...ids].sort((a, b) => w.get(b) - w.get(a) || pf.get(b) - pf.get(a) || a - b);
    // One draw per seat per toilet-bowl round, indexed by roster id.
    const rounds = [0, 1, 2].map(() => {
      const a = new Float64Array(Math.max(...ids) + 1);
      for (const r of ids) a[r] = ros.get(r) + INPUTS.teamSigma * gaussian(rng);
      return a;
    });
    const bowl = playToiletBowl(order.slice(6), rounds);
    out.push({ order, wk13, wk14, wins: w, last: bowl.at(-1) });
  }
  return { s, ids, out, schedule };
}

const pct = (sims, pred) => sims.filter(pred).length / sims.length;
const seatOf = (s, r) => s.futures.standings.find((x) => x.rosterId === r);
const line = (name, p) => `- ${name}: **Yes ${price(p)}** · **No ${price(1 - p)}**`;

function report(title, { s, ids, out }, markets, notes = []) {
  console.log(`\n##### ${title}\n<!-- printed by scripts/props/specials-w13.mjs (${INPUTS.sims} sims, seed ${INPUTS.seed})`);
  console.log("     VALIDATION this sim vs the sheet — playoffs % · last %:");
  for (const r of ids) {
    const x = seatOf(s, r);
    const po = pct(out, (o) => o.order.slice(0, 6).includes(r)) * 100;
    const last = pct(out, (o) => o.last === r) * 100;
    console.log(`       r${r} ${x.manager}: playoffs ${po.toFixed(1)} vs ${x.playoffs} · last ${last.toFixed(1)} vs ${x.last} · toilet bowl ${(100 - po).toFixed(1)}`);
  }
  for (const n of notes) console.log(`     ${n}`);
  for (const [name, p] of markets) console.log(`     ${name}: fair ${(p * 100).toFixed(1)}%`);
  console.log("-->\n");
  for (const [name, p] of markets) console.log(line(name, p));
}

// --- DKEnasty ----------------------------------------------------------------
{
  const sim = simulate("dkenasty", 13);
  const { s, out } = sim;
  const LANE = 1, TAL = 2, BURNES = 4, JACOB = 6, LAUR = 7, GARRETT = 8, ROHAN = 11, BESNOY = 12;
  const inPO = (o, r) => o.order.slice(0, 6).includes(r);
  const four = INPUTS.talsBoard.map((t) => t.rosterId);
  const makes = (r) => pct(out, (o) => inPO(o, r));

  const notes = ["TAL'S BOARD vs THE HOUSE (makes the playoffs):"];
  let talBook = 0, houseBook = 0;
  for (const t of INPUTS.talsBoard) {
    const p = makes(t.rosterId);
    talBook += implied(t.odds);
    houseBook += p;
    notes.push(`  ${t.who} r${t.rosterId}: Tal ${t.odds > 0 ? "+" : ""}${t.odds} (${(implied(t.odds) * 100).toFixed(1)}%) · house fair ${(p * 100).toFixed(1)}% → ${price(p)}`);
  }
  notes.push(`  Tal's four add to ${(talBook * 100).toFixed(1)}%; the house's fair four add to ${(houseBook * 100).toFixed(1)}% (seats available to them: ${(houseBook).toFixed(2)})`);
  const count = (k) => pct(out, (o) => four.filter((r) => inPO(o, r)).length === k);
  notes.push(`  how many of Tal's four make it: 0 ${(count(0) * 100).toFixed(1)} · 1 ${(count(1) * 100).toFixed(1)} · 2 ${(count(2) * 100).toFixed(1)} · 3+ ${(pct(out, (o) => four.filter((r) => inPO(o, r)).length >= 3) * 100).toFixed(1)}`);
  const milk = four.reduce((t, r) => t + seatOf(s, r).last, 0);
  notes.push(`  Tal: "The 3 who don't make it may have a gallon of milk" — sheet milk mile for the four: ${four.map((r) => `r${r} ${seatOf(s, r).last}`).join(" · ")} = ${milk.toFixed(1)}%`);

  // Hampton, alone, through the same variance model as the card.
  const lane = s.lineups.find((l) => l.rosterId === INPUTS.inspired.rosterId);
  const hampton = lane.players.find((p) => p.name === INPUTS.inspired.player);
  const spec = compileLineup([hampton], variance);
  const rng = mulberry32(INPUTS.seed + 1);
  let over = 0;
  for (let i = 0; i < INPUTS.sims; i++) if (drawTeam(spec, rng) >= INPUTS.inspired.line) over++;
  notes.push(`HAMPTON: proj ${hampton.mu}, σ ${spec[0].sigma.toFixed(1)}; P(${INPUTS.inspired.line}+) = ${((over / INPUTS.sims) * 100).toFixed(1)}%`);

  const beats13 = (a, b) => pct(out, (o) => o.wk13.get(a) > o.wk13.get(b));
  const beats14 = (a, b) => pct(out, (o) => o.wk14.get(a) > o.wk14.get(b));
  report("dkenasty", sim, [
    ["The Amazing Race: Snoy makes the playoffs", makes(BESNOY)],
    ["The Amazing Race: the Commish makes the playoffs", makes(LANE)],
    ["The Amazing Race: the Rat makes the playoffs", makes(GARRETT)],
    ["The Amazing Race: Burnes makes the playoffs", makes(BURNES)],
    ["Two or more of Tal's four make the playoffs", pct(out, (o) => four.filter((r) => inPO(o, r)).length >= 2)],
    ["Commissioner Besnoy: Besnoy makes the playoffs and Lane doesn't", pct(out, (o) => inPO(o, BESNOY) && !inPO(o, LANE))],
    ["Excuse Man and Mr. PF both miss the playoffs", pct(out, (o) => !inPO(o, LANE) && !inPO(o, BURNES))],
    ["Week 14, The Commish vs Commissioner Besnoy: Lane beats Besnoy", beats14(LANE, BESNOY)],
    ["Week 14, the Rat beats Tal", beats14(GARRETT, TAL)],
    ["The Inspiration: Omarion Hampton scores 20 or more for Lane", over / INPUTS.sims],
    ["One of Tal's four runs the milk mile", milk / 100],
    ["Jacob does it again: Jacob, 7-5, wins the title", seatOf(s, JACOB).money[0].pct / 100],
  ], [
    ...notes,
    `wk13: Lane vs Burnes (4-1), Laur vs Garrett (7-8), Rohan vs Besnoy (11-12), Jacob vs Ethan (6-10). wk14 (Sleeper): 7-10 6-11 2-8 1-12 5-9 3-4.`,
    `wk13 check: Burnes beats Lane ${(beats13(BURNES, LANE) * 100).toFixed(1)} · Garrett beats Laur ${(beats13(GARRETT, LAUR) * 100).toFixed(1)} · Besnoy beats Rohan ${(beats13(BESNOY, ROHAN) * 100).toFixed(1)}`,
  ]);
}

// --- Nick's ------------------------------------------------------------------
{
  const sim = simulate("nicks", 13);
  const { s, out } = sim;
  const JACOB = 3, KOBE = 8, OANTA = 9, BURNES = 10, FONCK = 11, HUNTER = 12;
  const bowl = (r) => pct(out, (o) => !o.order.slice(0, 6).includes(r));
  const last = (r) => pct(out, (o) => o.last === r);
  const beats14 = (a, b) => pct(out, (o) => o.wk14.get(a) > o.wk14.get(b));
  report("nicks", sim, [
    ["The Bus Stop Bowl, week 14: Burnes beats Hunter", beats14(BURNES, HUNTER)],
    ["Jacob ends up in the toilet bowl", bowl(JACOB)],
    ["Fonck ends up in the toilet bowl", bowl(FONCK)],
    ["Fonck, who just broke the karaoke curse, goes to Bus Stop", seatOf(s, FONCK).last / 100],
    ["Prozan.AI was right: the bus stop is Hunter, Oanta or Burnes", last(HUNTER) + last(OANTA) + last(BURNES)],
    ["Week 14, Oanta beats Kobe, who sent him Daniels for Puka", beats14(OANTA, KOBE)],
  ], [
    `wk13: Arnst vs Chris (4-5), Keeyan vs Fonck (6-11), Oanta vs Jacob (9-3), Prozan vs Rohan (7-2), Kobe vs Burnes (8-10), Kunal vs Hunter (1-12).`,
    `wk14 (Sleeper): 5-11 3-4 2-6 8-9 1-7 10-12.`,
    `toilet bowl (misses playoffs): ${sim.ids.map((r) => `r${r} ${(bowl(r) * 100).toFixed(1)}`).join(" · ")}`,
  ]);
}
