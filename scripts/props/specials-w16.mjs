// Week 16 specials: the semifinals, the toilet bowl semifinals and Christmas
// (Kunal, 2026-12-24). NOT a builder input. It prints one block per league to
// paste into content/<league>/w16.md. Each league reads only its own sheet and
// snapshot (prose-no-cross-league).
//
// Two sources, never mixed inside one prop:
//   bracket(): the sheet's own buildBook at more sims, watched through the
//     props-only `onSeason` hook, exactly as specials-w15 did. The validation
//     line compares its title and last-place odds with the posted sheet.
//   draws(): single players off the sheet's printed projection (mu, rounded to
//     0.1) and config/variance.json, independent of each other. The sheet makes
//     the same independence assumption, so stacks are not modelled here either.
//
// Round 1 is banked at its real scores by build-book. Live bracket:
//   Nick's    SF Kobe v Fonck, Prozan v Arnst · toilet Hunter v Oanta, Burnes v Chris
//   DKEnasty  SF Tal v Kunal, Laur v Rohan    · toilet Chris v Burnes, Ethan v Keeyan
//   LoOG      SF T-Posers v ❄️, Jahmyracle v Step Brockers · last place bmilgram v Easy Breece-y
// In the toilet bowl the LOSER advances and the loser of the final is last.
//
//   node scripts/props/specials-w16.mjs [nicks|dkenasty|loog]

import { readJson } from "../lib/json.mjs";
import * as P from "../lib/paths.mjs";
import { price } from "../lib/pricing.mjs";
import { drawScore, mulberry32 } from "../lib/rng.mjs";
import { compileLineup, drawTeam, optimalLineup, projectedPoints, sigmaFor } from "../engine.mjs";
import { buildBook } from "../build-book.mjs";

const INPUTS = {
  week: 16,
  sims: 200000,
  seed: 20261225,
  // The three Christmas Day games (Sleeper schedule, 2026-12-25).
  christmas: ["GB", "CHI", "BUF", "DEN", "LAR", "SEA"],
};
const N = INPUTS.sims;
const variance = readJson(P.configPath("variance.json"));
const only = process.argv[2];

function bracket(id) {
  const sheet = readJson(P.bookFile(id, INPUTS.week));
  const ids = readJson(P.leagueWeekFile(id, INPUTS.week)).rosters.map((r) => r.roster_id).sort((a, b) => a - b);
  const out = [];
  buildBook({
    leagueId: id,
    week: INPUTS.week,
    sims: N,
    onSeason: (finish, rounds) => {
      const sc = new Float32Array(Math.max(...ids) + 1);
      for (let t = 0; t < ids.length; t++) sc[ids[t]] = rounds[1][t];
      out.push({ place: Int8Array.from(finish, (p) => ids[p]), sc });
    },
  });
  const pr = (pred) => out.reduce((n, o) => n + (pred(o) ? 1 : 0), 0) / N;
  const n = ids.length;
  return {
    sheet,
    ids,
    pr,
    champ: (o) => o.place[0],
    last: (o) => o.place[n - 1],
    final: (o, ...set) => set.every((r) => o.place[0] === r || o.place[1] === r),
    lastFinal: (o, ...set) => set.every((r) => o.place[n - 1] === r || o.place[n - 2] === r),
    beat: (o, a, b) => o.sc[a] > o.sc[b],
    gap: (o, a, b) => o.sc[a] - o.sc[b],
    low: (o, r) => ids.every((k) => k === r || o.sc[k] > o.sc[r]),
    high: (o, r) => ids.every((k) => k === r || o.sc[k] < o.sc[r]),
  };
}

// One column of draws per starter on the sheet, keyed by name. A player starting
// for one seat only appears once, so names are unique within a league.
function draws(sheet) {
  const rng = mulberry32(INPUTS.seed);
  const col = {};
  const seats = {};
  for (const s of sheet.lineups) {
    seats[s.rosterId] = s.players.filter((p) => p.name);
    for (const p of seats[s.rosterId]) {
      const sigma = sigmaFor(variance, p.position, p.mu);
      col[p.name] = Float32Array.from({ length: N }, () => drawScore(p.mu, sigma, rng));
    }
  }
  const pts = (name) => {
    if (!col[name]) throw new Error(`${name} is not a starter on this sheet`);
    return col[name];
  };
  const pr = (pred) => {
    let n = 0;
    for (let i = 0; i < N; i++) if (pred(i)) n++;
    return n / N;
  };
  const xmas = (r) => seats[r].filter((p) => INPUTS.christmas.includes(p.team)).map((p) => p.name);
  const sum = (names, i) => names.reduce((t, name) => t + pts(name)[i], 0);
  return { pts, pr, sum, xmas, starters: (r) => seats[r].map((p) => p.name) };
}

const yesNo = (name, p) => `- ${name}: **Yes ${price(p) ?? "off"}** · **No ${price(1 - p) ?? "off"}**`;
const fair = (p) => `${(p * 100).toFixed(p < 0.01 ? 3 : 1)}%`;

function report(id, b, markets, notes = []) {
  console.log(`\n##### ${id}\n<!-- printed by scripts/props/specials-w16.mjs (${N} sims through the sheet's own model)`);
  const [title, last] = b.sheet.futures.markets;
  const posted = (m, r) => m.rows.find((x) => x.rosterId === r)?.pct ?? 0;
  let worst = 0;
  for (const r of b.ids) {
    worst = Math.max(
      worst,
      Math.abs(b.pr((o) => b.champ(o) === r) * 100 - posted(title, r)),
      Math.abs(b.pr((o) => b.last(o) === r) * 100 - posted(last, r))
    );
  }
  console.log(`     VALIDATION worst title/last gap vs the posted sheet: ${worst.toFixed(2)} points`);
  for (const n of notes) console.log(`     ${n}`);
  for (const m of markets) console.log(typeof m === "string" ? `     [${m}]` : `     ${m[0]}: fair ${fair(m[1])}`);
  console.log("-->\n");
  for (const m of markets) console.log(typeof m === "string" ? `\n**${m}**\n` : yesNo(...m));
}

// A what-if lineup: the same roster with players swapped in and out, optimised
// and drawn the way the sheet does it. Returns P(a beats b).
function whatIf(id) {
  const { league, rosters, playersDate, season } = readJson(P.leagueWeekFile(id, INPUTS.week));
  const players = readJson(P.playersFile(playersDate));
  const proj = readJson(P.projFile(season, INPUTS.week));
  const idOf = (name) => {
    const hit = Object.keys(players).filter((k) => players[k].n === name && proj[k]);
    if (hit.length !== 1) throw new Error(`${name}: ${hit.length} matches`);
    return hit[0];
  };
  const lineup = (rosterId, { add = [], drop = [] } = {}) => {
    const r = rosters.find((x) => x.roster_id === rosterId);
    const out = new Set(drop.map(idOf));
    return optimalLineup({
      playerIds: [...r.players.filter((p) => !out.has(p)), ...add.map(idOf)],
      excluded: new Set([...r.reserve, ...r.taxi]),
      muOf: (p) => projectedPoints(league.scoring_settings, proj[p]),
      positionOf: (p) => players[p]?.p ?? null,
      rosterPositions: league.roster_positions,
    });
  };
  const mu = (l) => l.reduce((t, p) => t + p.mu, 0);
  return (a, aSwap, b, bSwap) => {
    const [la, lb] = [lineup(a, aSwap), lineup(b, bSwap)];
    const [ca, cb] = [compileLineup(la, variance), compileLineup(lb, variance)];
    const rng = mulberry32(INPUTS.seed);
    let w = 0;
    for (let i = 0; i < N; i++) if (drawTeam(ca, rng) > drawTeam(cb, rng)) w++;
    return `${fair(w / N)} (${mu(la).toFixed(1)} v ${mu(lb).toFixed(1)})`;
  };
}

const RUN = {
  nicks() {
    const b = bracket("nicks");
    const d = draws(b.sheet);
    const w = whatIf("nicks");
    const ARNST = 4, CHRIS = 5, PROZAN = 7, KOBE = 8, OANTA = 9, BURNES = 10, FONCK = 11, HUNTER = 12;
    const alive = [ARNST, CHRIS, PROZAN, KOBE, OANTA, BURNES, FONCK, HUNTER];
    const nabs = (o, x, y) => Math.abs(b.gap(o, x, y));
    const kobe = d.starters(KOBE);
    report("nicks", b, [
      "THE THREE GHOSTS OF CHRISTMAS FONCK",
      ["Ghost of Christmas Past: Josh Jacobs outscores Jalen Coker", d.pr((i) => d.pts("Josh Jacobs")[i] > d.pts("Jalen Coker")[i])],
      ["Jacobs scores 20 on Christmas Day, for a team that's already out", d.pr((i) => d.pts("Josh Jacobs")[i] >= 20)],
      ["Ghost of Christmas Present: Brock Bowers outscores Jalen Coker", d.pr((i) => d.pts("Brock Bowers")[i] > d.pts("Jalen Coker")[i])],
      ["Bowers outscores Coker by 10 or more", d.pr((i) => d.pts("Brock Bowers")[i] - d.pts("Jalen Coker")[i] >= 10)],
      ["God bless us, every one: Coker outscores Bowers AND Jacobs", d.pr((i) => d.pts("Jalen Coker")[i] > Math.max(d.pts("Brock Bowers")[i], d.pts("Josh Jacobs")[i]))],
      ["Ghost of Christmas Yet to Come: Fonck reaches the final", b.pr((o) => b.final(o, FONCK))],
      ["Tiny Tim wins the whole thing: Fonck, 7-7, takes the title", b.pr((o) => b.champ(o) === FONCK)],
      "ALL ARNST WANTS FOR CHRISTMAS",
      ["Arnst beats Prozan", b.pr((o) => b.beat(o, ARNST, PROZAN))],
      ["Arnst beats the house's projection again (over 126.9)", b.pr((o) => o.sc[ARNST] > 126.9)],
      ["Arnst scores 150 again", b.pr((o) => o.sc[ARNST] >= 150)],
      ["Arnst wins by 20 or more and the house has to write an apology", b.pr((o) => b.gap(o, ARNST, PROZAN) >= 20)],
      ["Arnst wins the title", b.pr((o) => b.champ(o) === ARNST)],
      ["Prozan.AI's Title Favorites meet in the final: Kobe v Prozan", b.pr((o) => b.final(o, KOBE, PROZAN))],
      ["Decided by 7.96 or less, the Tyler Bass margin", b.pr((o) => nabs(o, ARNST, PROZAN) <= 7.96)],
      "THE TWELVE DAYS OF CHRISTMAS",
      ["Twelve drummers drumming: all twelve teams score 100", b.pr((o) => b.ids.every((r) => o.sc[r] >= 100))],
      ["Eleven pipers piping: Prozan and Arnst are within 11 points", b.pr((o) => nabs(o, ARNST, PROZAN) <= 11)],
      ["Ten lords a-leaping: Kobe's brand-new kicker, Evan McPherson, scores 10", d.pr((i) => d.pts("Evan McPherson")[i] >= 10)],
      ["Nine ladies dancing: Travis Kelce scores 9 or fewer", d.pr((i) => d.pts("Travis Kelce")[i] <= 9)],
      ["Eight maids a-milking: all eight teams still playing for something score 110", b.pr((o) => alive.every((r) => o.sc[r] >= 110))],
      ["Seven swans a-swimming: Fonck, who is 7-7, stays within 7 of Kobe or wins", b.pr((o) => b.gap(o, KOBE, FONCK) <= 7)],
      ["Six geese a-laying: a Kobe starter lays an egg, 6 points or fewer", d.pr((i) => kobe.some((n) => d.pts(n)[i] <= 6))],
      ["Five golden rings: five Kobe starters score 20 or more", d.pr((i) => kobe.filter((n) => d.pts(n)[i] >= 20).length >= 5)],
      ["Four calling birds: all four favourites with something to play for win", b.pr((o) => b.beat(o, KOBE, FONCK) && b.beat(o, PROZAN, ARNST) && b.beat(o, HUNTER, OANTA) && b.beat(o, CHRIS, BURNES))],
      ["Three French hens: Chris v Burnes is decided by 3 or fewer", b.pr((o) => nabs(o, CHRIS, BURNES) <= 3)],
      ["Two turtle doves: both semifinal underdogs win", b.pr((o) => b.beat(o, FONCK, KOBE) && b.beat(o, ARNST, PROZAN))],
      ["And a partridge in a pear tree: any of the four games that matter is decided by less than 1", b.pr((o) => [[KOBE, FONCK], [PROZAN, ARNST], [HUNTER, OANTA], [CHRIS, BURNES]].some(([x, y]) => nabs(o, x, y) < 1))],
      "THE POLAR EXPRESS TO BUS STOP",
      ["Oanta loses to Hunter and rides on to the final", b.pr((o) => b.beat(o, HUNTER, OANTA))],
      ["Chris loses to Burnes and rides on to the final", b.pr((o) => b.beat(o, BURNES, CHRIS))],
      ["Oanta v Chris in the Bus Stop final", b.pr((o) => b.lastFinal(o, OANTA, CHRIS))],
      ["Oanta v Burnes in the Bus Stop final", b.pr((o) => b.lastFinal(o, OANTA, BURNES))],
      ["Oanta sings two weeks running", b.pr((o) => b.low(o, OANTA))],
      ["Oanta sings AND Arnst picks, two weeks running", b.pr((o) => b.low(o, OANTA) && b.high(o, ARNST))],
      ["Chris goes to Bus Stop, one 0.66-point loss later", b.pr((o) => b.last(o) === CHRIS)],
      "UNDER THE TREE",
      ["Christmas Eve: C.J. Stroud, Arnst's quarterback, scores 20 in Philadelphia", d.pr((i) => d.pts("C.J. Stroud")[i] >= 20)],
      ["Christmas Eve: Nico Collins gives Kobe 15 before Fonck has played anybody", d.pr((i) => d.pts("Nico Collins")[i] >= 15)],
      ["Josh Allen scores 25 on Christmas Day", d.pr((i) => d.pts("Josh Allen")[i] >= 25)],
      ["Fonck's three Christmas presents (Allen, Bryant, Bills) total 50", d.pr((i) => d.sum(d.xmas(FONCK), i) >= 50)],
      ["Prozan's three (Smith-Njigba, Watson, Kyren Williams) outscore Fonck's three", d.pr((i) => d.sum(d.xmas(PROZAN), i) > d.sum(d.xmas(FONCK), i))],
      ["Keeyan, playing for fifth, gets 60 on Christmas from five players", d.pr((i) => d.sum(d.xmas(6), i) >= 60)],
      ["Coal: somebody's Christmas Day starter in this league scores 2 or fewer", d.pr((i) => b.ids.some((r) => d.xmas(r).some((n) => d.pts(n)[i] <= 2)))],
    ], [
      `Fonck beats Kobe as rostered ${w(FONCK, {}, KOBE, {})}`,
      `  … never dropped Jacobs ${w(FONCK, { add: ["Josh Jacobs"] }, KOBE, {})}`,
      `  … never made the Bowers/Coker trade ${w(FONCK, { add: ["Brock Bowers"], drop: ["Jalen Coker"] }, KOBE, { add: ["Jalen Coker"], drop: ["Brock Bowers"] })}`,
      `  … neither ${w(FONCK, { add: ["Brock Bowers", "Josh Jacobs"], drop: ["Jalen Coker"] }, KOBE, { add: ["Jalen Coker"], drop: ["Brock Bowers"] })}`,
      `christmas starters: ${b.ids.map((r) => `r${r} ${d.xmas(r).join("/")}`).join(" · ")}`,
    ]);
  },

  dkenasty() {
    const b = bracket("dkenasty");
    const d = draws(b.sheet);
    const w = whatIf("dkenasty");
    const LANE = 1, TAL = 2, KEEYAN = 3, BURNES = 4, KUNAL = 5, BCJ = 6, LAUR = 7, CHRIS = 9, ETHAN = 10, ROHAN = 11, BESNOY = 12;
    const last = (...set) => b.pr((o) => set.includes(b.last(o)));
    const champ = (...set) => b.pr((o) => set.includes(b.champ(o)));
    const jags = "Parker Washington";
    report("dkenasty", b, [
      "THE NAUGHTY LIST",
      ["Parker Washington scores 8.2, the exact value of the call", d.pr((i) => d.pts(jags)[i] >= 8.2)],
      ["Washington beats the 18.3 he scored in week 11 anyway", d.pr((i) => d.pts(jags)[i] > 18.3)],
      ["Burnes v Chris is decided by less than 8.2", b.pr((o) => Math.abs(b.gap(o, BURNES, CHRIS)) < 8.2)],
      ["DeVonta Smith, now starting for Besnoy, matches the 19.9 he scored on the bench", d.pr((i) => d.pts("DeVonta Smith")[i] >= 19.9)],
      ["Smith and Fannin combine for the 38.3 they scored on Besnoy's bench", d.pr((i) => d.sum(["DeVonta Smith", "Harold Fannin Jr."], i) >= 38.3)],
      ["Lane, with nothing left to play for, scores the week's high again", b.pr((o) => b.high(o, LANE))],
      ["The commissioner scores 162.84 again", b.pr((o) => o.sc[LANE] >= 162.84)],
      "WHICH NOBODY CAN DENY",
      ["Tal v Rohan in the final", b.pr((o) => b.final(o, TAL, ROHAN))],
      ["Kunal v Rohan in the final", b.pr((o) => b.final(o, KUNAL, ROHAN))],
      ["Kunal v Laur in the final", b.pr((o) => b.final(o, KUNAL, LAUR))],
      ["Tal v Laur in the final, the 11-3 final", b.pr((o) => b.final(o, TAL, LAUR))],
      ["Tal goes from last in 2024 to champion", champ(TAL)],
      ["Either semifinal is decided by 5 or fewer", b.pr((o) => Math.abs(b.gap(o, TAL, KUNAL)) <= 5 || Math.abs(b.gap(o, LAUR, ROHAN)) <= 5)],
      ["All four semifinalists score 130", b.pr((o) => [TAL, KUNAL, LAUR, ROHAN].every((r) => o.sc[r] >= 130))],
      ["Keeyan's old gifts, McCaffrey (Kunal) and Taylor (Laur), combine for 40", d.pr((i) => d.sum(["Christian McCaffrey", "Jonathan Taylor"], i) >= 40)],
      ["McCaffrey, the first pick this league ever made, outscores everybody Chris starts", d.pr((i) => d.starters(CHRIS).every((n) => d.pts(n)[i] < d.pts("Christian McCaffrey")[i]))],
      ["The Home Alone double: Laur or Rohan wins the title AND Chris or Keeyan runs the mile", b.pr((o) => [LAUR, ROHAN].includes(b.champ(o)) && [CHRIS, KEEYAN].includes(b.last(o)))],
      "MILK AND COOKIES",
      ["Home Alone 2: Chris beats Burnes again", b.pr((o) => b.beat(o, CHRIS, BURNES))],
      ["Chris wins by 20 and books his own flight", b.pr((o) => b.gap(o, CHRIS, BURNES) >= 20)],
      ["Burnes wins by 50", b.pr((o) => b.gap(o, BURNES, CHRIS) >= 50)],
      ["Chris runs the milk mile", last(CHRIS)],
      ["Burnes runs it for a second straight year", last(BURNES)],
      ["The milk mile alumni double: Tal wins the title AND Burnes runs it again", b.pr((o) => b.champ(o) === TAL && b.last(o) === BURNES)],
      ["Chris v Keeyan for the milk", b.pr((o) => b.lastFinal(o, CHRIS, KEEYAN))],
      ["Chris v Ethan for the milk", b.pr((o) => b.lastFinal(o, CHRIS, ETHAN))],
      ["Chris makes the milk mile final and gets out of it", b.pr((o) => b.beat(o, BURNES, CHRIS) && b.last(o) !== CHRIS)],
      ["Chris places the parlay", b.pr((o) => b.low(o, CHRIS))],
      "UNDER THE TREE",
      ["Christmas Eve: Nico Collins, Tal's only player going, scores 15", d.pr((i) => d.pts("Nico Collins")[i] >= 15)],
      ["Rohan opens 60 on Christmas: Allen, Golden, Burden and the Broncos", d.pr((i) => d.sum(d.xmas(ROHAN), i) >= 60)],
      ["Josh Allen outscores Bo Nix head to head in Denver", d.pr((i) => d.pts("Josh Allen")[i] > d.pts("Bo Nix")[i])],
      ["Laur's whole Christmas is the Seahawks defence, and it scores 10", d.pr((i) => d.pts("Seattle Seahawks")[i] >= 10)],
      ["Jaxon Smith-Njigba (Tal) outscores Watson (Kunal) by 10", d.pr((i) => d.pts("Jaxon Smith-Njigba")[i] - d.pts("Christian Watson")[i] >= 10)],
      ["Kunal's two, Watson and Cook, outscore Tal's two, Smith-Njigba and Bass", d.pr((i) => d.sum(d.xmas(KUNAL), i) > d.sum(d.xmas(TAL), i))],
      ["Burnes gets three running backs for Christmas and they total 50", d.pr((i) => d.sum(d.xmas(BURNES), i) >= 50)],
      ["Coal: any Christmas Day starter in this league scores 2 or fewer", d.pr((i) => b.ids.some((r) => d.xmas(r).some((n) => d.pts(n)[i] <= 2)))],
    ], [
      `christmas starters: ${b.ids.map((r) => `r${r} ${d.xmas(r).join("/")}`).join(" · ")}`,
      `Kunal beats Tal if Amon-Ra St. Brown sits: ${w(KUNAL, {}, TAL, { drop: ["Amon-Ra St. Brown"] })}; as posted ${w(KUNAL, {}, TAL, {})}`,
      `Laur beats Rohan if Bijan Robinson sits: ${w(LAUR, {}, ROHAN, { drop: ["Bijan Robinson"] })}; as posted ${w(LAUR, {}, ROHAN, {})}`,
    ]);
  },

  loog() {
    const b = bracket("loog");
    const d = draws(b.sheet);
    const EASY = 1, STEP = 2, SNOW = 6, JAH = 7, TPOSE = 8, BMIL = 10;
    report("loog", b, [
      "THE SEMIFINALS",
      ["T-Posers v Jahmyracle on Ice in the final", b.pr((o) => b.final(o, TPOSE, JAH))],
      ["T-Posers v Step Brockers in the final", b.pr((o) => b.final(o, TPOSE, STEP))],
      ["❄️ reaches the final", b.pr((o) => b.final(o, SNOW))],
      ["Both underdogs win", b.pr((o) => b.beat(o, SNOW, TPOSE) && b.beat(o, STEP, JAH))],
      ["Either semifinal is decided by 5 or fewer", b.pr((o) => Math.abs(b.gap(o, TPOSE, SNOW)) <= 5 || Math.abs(b.gap(o, JAH, STEP)) <= 5)],
      ["Jahmyracle on Ice scores 150", b.pr((o) => o.sc[JAH] >= 150)],
      "CHRISTMAS DAY",
      ...[TPOSE, SNOW, JAH, STEP].filter((r) => d.xmas(r).length).map((r) => {
        const line = Math.round(d.xmas(r).reduce((t, n) => t + b.sheet.lineups.find((s) => s.rosterId === r).players.find((p) => p.name === n).mu, 0) / 5) * 5;
        return [`${b.sheet.lineups.find((s) => s.rosterId === r).team} gets ${line} or more on Christmas Day (${d.xmas(r).join(", ")})`, d.pr((i) => d.sum(d.xmas(r), i) >= line)];
      }),
      ["Any Christmas Day starter in this league scores 30", d.pr((i) => b.ids.some((r) => d.xmas(r).some((n) => d.pts(n)[i] >= 30)))],
      "LAST PLACE",
      ["bmilgram finishes last", b.pr((o) => b.last(o) === BMIL)],
      ["Easy Breece-y finishes last", b.pr((o) => b.last(o) === EASY)],
    ], [
      `last-place rows: ${b.sheet.futures.markets[1].rows.filter((x) => x.pct).map((x) => `r${x.rosterId} ${x.pct}`).join(" ")}`,
      `title rows: ${b.sheet.futures.markets[0].rows.filter((x) => x.pct).map((x) => `r${x.rosterId} ${x.price} ${x.pct}`).join(" ")}`,
      `christmas starters: ${b.ids.map((r) => `r${r} ${d.xmas(r).join("/")}`).join(" · ")}`,
    ]);
  },
};

for (const id of only ? [only] : Object.keys(RUN)) RUN[id]();
