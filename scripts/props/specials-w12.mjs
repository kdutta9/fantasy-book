// Week 12 specials, all three books. Kunal asked (2026-11-25) for a board of
// Thanksgiving, trade-deadline and DKEnasty civil-war props.
//
// Same shape as specials-w11.mjs: NOT a builder input. It prints one block per
// league to paste into content/<league>/w12.md, and every assumption is in
// INPUTS. Each league's block reads only that league's own sheet
// (prose-no-cross-league). There are no outside lines this week, so nothing here
// needs a key or a network.
//
// Fantasy legs from the same league are different games, so they are treated as
// independent. Two legs from the SAME game are not, and none is combined here.
// The Thanksgiving market is the one simulation: each seat's sheet-lineup
// starters on a Thursday team, drawn with the sheet's own variance model.
//
//   node scripts/props/specials-w12.mjs

import { readJson } from "../lib/json.mjs";
import * as P from "../lib/paths.mjs";
import { price } from "../lib/pricing.mjs";
import { compileLineup, drawTeam } from "../engine.mjs";
import { mulberry32 } from "../lib/rng.mjs";

const INPUTS = {
  // Thursday 11/26 slate per Sleeper's schedule: KC@BUF, PHI@DAL, CHI@DET.
  // GB@LAR was Wednesday, already underway at the pull, so it is not Thanksgiving.
  thursday: ["KC", "BUF", "PHI", "DAL", "CHI", "DET"],
  sims: 50000,
  seed: 1126,
  // One team's weekly score σ, the model's own figure (CLAUDE.md: 23.2).
  teamSigma: 23.2,
  // House judgment, not data.
  // Six of twelve have signed (Kunal, 2026-11-25): Keeyan, Chris, Laur, Besnoy,
  // Jacob, Rohan. One short of a majority, and there is no removal mechanism in
  // the league rules — it is a bit. The house is the one obvious non-signer.
  petitionReachesSeven: 0.35,
  laneCommissionerAtSeasonEnd: 0.8,
  // Chris sat the CPA on Friday 11/20. Results date unknown. He has never placed
  // a parlay since week 3 and is now in DKEnasty jail for it.
  chrisPlacesAParlayBeforeScore: 0.2,
  // Puka is on IR; Kunal: "may be out for the season".
  pukaPlaysForKobeBeforePlayoffs: 0.2,
  // Sleeper still lists Rodgers PIT / Active at the pull; Kunal says released.
  rodgersThrowsAnNflPassAgain: 0.25,
};

const normalCdf = (z) => 0.5 * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (z + 0.044715 * z ** 3)));
const all = (...ps) => ps.reduce((a, b) => a * b, 1);
const variance = readJson(P.configPath("variance.json"));

const sheet = (id) => readJson(P.bookFile(id, 12));
const win = (s, r) => {
  const m = s.matchups.find((x) => x.a.rosterId === r || x.b.rosterId === r);
  return (m.a.rosterId === r ? m.moneyline.pA : 100 - m.moneyline.pA) / 100;
};
const seat = (s, r) => s.futures.standings.find((x) => x.rosterId === r);
const proj = (s, r) => s.lineups.find((x) => x.rosterId === r).projected;
// P(A's score this week minus B's exceeds `by`), both sides σ teamSigma.
const outscores = (s, a, b, by = 0) => normalCdf((proj(s, a) - proj(s, b) - by) / (INPUTS.teamSigma * Math.SQRT2));

function turkey(s) {
  const seats = s.lineups.map((l) => {
    const players = l.players.filter((p) => INPUTS.thursday.includes(p.team));
    return { rosterId: l.rosterId, manager: l.manager, players, mu: players.reduce((t, p) => t + p.mu, 0), spec: compileLineup(players, variance) };
  });
  const rng = mulberry32(INPUTS.seed);
  const wins = new Map(seats.map((x) => [x.rosterId, 0]));
  for (let i = 0; i < INPUTS.sims; i++) {
    let best = -Infinity, who = null;
    for (const x of seats) {
      const v = x.spec.length ? drawTeam(x.spec, rng) : 0;
      if (v > best) [best, who] = [v, x.rosterId];
    }
    wins.set(who, wins.get(who) + 1);
  }
  return seats
    .map((x) => ({ ...x, p: wins.get(x.rosterId) / INPUTS.sims }))
    .sort((a, b) => b.p - a.p);
}

function print(league, s, markets, notes = []) {
  const t = turkey(s);
  console.log(`\n##### ${league}\n<!-- printed by scripts/props/specials-w12.mjs`);
  for (const m of s.matchups) console.log(`     ${m.a.manager} ${m.moneyline.pA}% vs ${m.b.manager} ${(100 - m.moneyline.pA).toFixed(1)}%`);
  console.log(`     THANKSGIVING (${INPUTS.thursday.join(" ")}), sheet-lineup starters, ${INPUTS.sims} sims:`);
  for (const x of t) console.log(`       ${x.manager} ${x.mu.toFixed(1)} proj · most ${(x.p * 100).toFixed(1)}% · ${x.players.map((p) => `${p.name} ${p.mu}`).join(", ") || "nobody"}`);
  for (const [name, p] of markets) console.log(`     ${name}: fair ${(p * 100).toFixed(1)}%`);
  for (const n of notes) console.log(`     ${n}`);
  console.log("-->\n");
  console.log("Turkey Day, most Thursday points:\n");
  for (const x of t.filter((x) => x.p >= 0.02)) console.log(`- ${x.manager}: **${price(x.p, 1.25)}**`);
  console.log("");
  for (const [name, p] of markets) console.log(`- ${name}: **Yes ${price(p)}** · **No ${price(1 - p)}**`);
}

// --- DKEnasty ----------------------------------------------------------------
{
  const s = sheet("dkenasty");
  const LANE = 1, TAL = 2, KEEYAN = 3, BURNES = 4, KUNAL = 5, JACOB = 6, LAUR = 7, GARRETT = 8, CHRIS = 9, ETHAN = 10, ROHAN = 11, BESNOY = 12;
  const SIGNERS = [KEEYAN, CHRIS, LAUR, BESNOY, JACOB, ROHAN];
  const LOYAL = [LANE, TAL, BURNES, KUNAL, GARRETT, ETHAN];
  // Laur–Chris and Jacob–Besnoy are signer against signer, so the signers bank
  // exactly two wins. The front lines are Rohan–Burnes and Keeyan–Tal.
  const rohan = win(s, ROHAN), keeyan = win(s, KEEYAN);
  const signersThree = 1 - (1 - rohan) * (1 - keeyan);
  const sweep = rohan * keeyan;
  // Six independent lineups a side, σ teamSigma each.
  const side = (ids) => ids.reduce((t, r) => t + proj(s, r), 0);
  const civilWar = normalCdf((side(SIGNERS) - side(LOYAL)) / (INPUTS.teamSigma * Math.sqrt(12)));
  print("dkenasty", s, [
    ["The Civil War: the six signers outscore the six non-signers this week", civilWar],
    ["The front lines: Rohan beats Burnes and Keeyan beats Tal", sweep],
    ["The petition's signers win three or more games this week", signersThree],
    ["The Speaker's Gavel: Keeyan beats Tal", keeyan],
    ["The Replacement: Besnoy beats Jacob, a fellow signer", win(s, BESNOY)],
    ["Friendly Fire: Chris beats Laur, a fellow signer", win(s, CHRIS)],
    ["The Commissioner holds: Lane beats Kunal", win(s, LANE)],
    ["Insider Trading: Laur and Kunal, the two men who bought from Keeyan, both win", all(win(s, LAUR), win(s, KUNAL))],
    ["The Pelosi Portfolio: Keeyan, the petition's author, finishes last and runs the milk mile", seat(s, KEEYAN).last / 100],
    ["The petition reaches seven signatures before the playoffs", INPUTS.petitionReachesSeven],
    ["Lane is still commissioner when the season ends", INPUTS.laneCommissionerAtSeasonEnd],
    ["Certified Parlay Asian: Chris places a parlay before his CPA score comes back", INPUTS.chrisPlacesAParlayBeforeScore],
  ], [`signers r${SIGNERS.join(", r")}: projected ${side(SIGNERS).toFixed(1)} · non-signers r${LOYAL.join(", r")}: ${side(LOYAL).toFixed(1)}`]);
}

// --- Nick's ------------------------------------------------------------------
{
  const s = sheet("nicks");
  const KUNAL = 1, ARNST = 4, CHRIS = 5, PROZAN = 7, KOBE = 8, OANTA = 9, FONCK = 11, BURNES = 10, HUNTER = 12;
  // PF through week 11, from leagues/nicks/weeks/w12.json: Arnst 1472.26, Prozan 1468.36.
  const PF_GAP = 1472.26 - 1468.36;
  const fav = s.punishment.weekly.rows[0];
  print("nicks", s, [
    ["Prozan.AI's Title Favorites: Kobe or Prozan wins the title", (seat(s, KOBE).money[0].pct + seat(s, PROZAN).money[0].pct) / 100],
    ["Prozan.AI's Toiletbowl: Hunter, Oanta and Burnes all miss the playoffs", all(1 - seat(s, HUNTER).playoffs / 100, 1 - seat(s, OANTA).playoffs / 100, 1 - seat(s, BURNES).playoffs / 100)],
    ["Smoking crack: Arnst is still ahead of Prozan on points after Sunday", 1 - outscores(s, PROZAN, ARNST, PF_GAP)],
    ["The Naughty List: Oanta beats Arnst", win(s, OANTA)],
    // One leg on purpose: "beats Fonck" and "outscores Oanta" both ride Prozan's own score.
    ["The Kyren Dividend: Prozan outscores Oanta, who sold him Kyren", outscores(s, PROZAN, OANTA)],
    [`The karaoke curse holds: Fonck, the favourite, doesn't sing`, 1 - fav.pct / 100],
    ["Gus's Balls makes the playoffs, honouring both of his tiers", seat(s, FONCK).playoffs / 100],
    ["Puka Nacua plays a snap for Kobe before the playoffs", INPUTS.pukaPlaysForKobeBeforePlayoffs],
    ["Aaron Rodgers, on Chris's bench, throws another NFL pass this season", INPUTS.rodgersThrowsAnNflPassAgain],
    ["The Comeback: Kunal beats Kobe", win(s, KUNAL)],
  ], [`PF gap Arnst over Prozan ${PF_GAP.toFixed(2)}; this week proj Prozan ${proj(s, PROZAN)} vs Arnst ${proj(s, ARNST)}`, `Chris r${CHRIS} rosters Rodgers (bench).`]);
}

// --- LoOG: Thanksgiving only, no lore ----------------------------------------
print("loog", sheet("loog"), []);
