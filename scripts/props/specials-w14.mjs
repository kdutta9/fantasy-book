// Week 14 specials, all three books. The last week of the regular season
// (Kunal, 2026-12-10): "playoff special props", the Tenderloin Bowl in DKEnasty,
// the clinching scenarios everywhere.
//
// Same shape as specials-w13.mjs: NOT a builder input. It prints one block per
// league to paste into content/<league>/w14.md, every assumption is in INPUTS,
// and each league's block reads only that league's own sheet, record and
// schedule (prose-no-cross-league).
//
// One regular-season week is left, so this sim is simpler and sharper than
// w13's:
//   - week 14: each seat's sheet lineup, player by player, through the sheet's
//     own variance model (compileLineup / drawTeam), the same draw as the card;
//   - seeding on wins, then points-for, with the REAL banked PF (Sleeper's
//     tiebreak and season.mjs's). This is the whole point: half the races below
//     are decided by a PF gap, and the sheet's 25k sims round a 0.03% path to 0;
//   - titles and last place are NOT re-simulated: they come straight off the
//     sheet's own boards. A fixed-form playoff sim runs favourites ~4 points
//     long against the sheet (it doesn't redraw season form), and the house
//     should quote one title price, not two.
// The validation lines print this sim's playoff and bye odds next to the
// sheet's; with one week left they should agree to within sim noise.
//
//   node scripts/props/specials-w14.mjs [dkenasty|nicks|loog]

import { readJson } from "../lib/json.mjs";
import * as P from "../lib/paths.mjs";
import { price } from "../lib/pricing.mjs";
import { compileLineup, drawTeam } from "../engine.mjs";
import { mulberry32 } from "../lib/rng.mjs";

const INPUTS = {
  sims: 400000, // long-shot PF paths live around 0.01%; 400k puts ~40 sims on them
  seed: 1414,
  week: 14,
};

const only = process.argv[2];
const variance = readJson(P.configPath("variance.json"));

function simulate(id) {
  const week = INPUTS.week;
  const s = readJson(P.bookFile(id, week));
  const league = readJson(P.leagueWeekFile(id, week));
  const games = readJson(P.leagueFile(id, "schedule")).weeks[week];
  const ids = league.rosters.map((r) => r.roster_id).sort((a, b) => a - b);
  const top = league.league.settings.playoff_teams;
  const banked = new Map(league.rosters.map((r) => [r.roster_id, { w: r.settings.wins, pf: r.settings.fpts + r.settings.fpts_decimal / 100 }]));
  const lineup = new Map(s.lineups.map((l) => [l.rosterId, compileLineup(l.players, variance)]));
  const rng = mulberry32(INPUTS.seed);
  const maxId = Math.max(...ids) + 1;
  const out = [];
  for (let i = 0; i < INPUTS.sims; i++) {
    // Typed arrays indexed by roster id: 400k sims of Maps runs out of heap.
    const sc = new Float64Array(maxId);
    const w = new Float64Array(maxId);
    const pf = new Float64Array(maxId);
    for (const r of ids) {
      sc[r] = drawTeam(lineup.get(r), rng);
      w[r] = banked.get(r).w;
      pf[r] = banked.get(r).pf + sc[r];
    }
    for (const [a, b] of games) w[sc[a] > sc[b] ? a : b] += 1;
    const order = Int8Array.from([...ids].sort((a, b) => w[b] - w[a] || pf[b] - pf[a] || a - b));
    out.push({ sc, order });
  }
  return { s, ids, out, games, top, banked };
}

const pct = (sims, pred) => {
  let n = 0;
  for (const o of sims) if (pred(o)) n++;
  return n / sims.length;
};
const seatOf = (s, r) => s.futures.standings.find((x) => x.rosterId === r);
const titleOf = (s, r) => s.futures.markets[0].rows.find((x) => x.rosterId === r)?.pct ?? 0;
const yesNo = (name, p) => `- ${name}: **Yes ${price(p) ?? "off"}** · **No ${price(1 - p) ?? "off"}**`;
const fair = (p) => `${(p * 100).toFixed(p < 0.01 ? 3 : 1)}%${p < 0.01 ? ` (${Math.round(p * INPUTS.sims)} sims)` : ""}`;

// Helpers every league uses.
function kit(sim) {
  const { out, top } = sim;
  return {
    inPO: (r) => pct(out, (o) => o.order.slice(0, top).includes(r)),
    seed: (r, k) => pct(out, (o) => o.order.indexOf(r) === k - 1),
    bye: (r) => pct(out, (o) => o.order.slice(0, 2).includes(r)),
    beats: (a, b) => pct(out, (o) => o.sc[a] > o.sc[b]),
    by: (a, b, m) => pct(out, (o) => o.sc[a] - o.sc[b] >= m),
    over: (r, x) => pct(out, (o) => o.sc[r] >= x),
    low: (r) => pct(out, (o) => sim.ids.every((k) => k === r || o.sc[k] > o.sc[r])),
    high: (r) => pct(out, (o) => sim.ids.every((k) => k === r || o.sc[k] < o.sc[r])),
    pairing: (a, b) =>
      pct(out, (o) => {
        const ia = o.order.indexOf(a), ib = o.order.indexOf(b);
        const pair = [ia, ib].sort((x, y) => x - y).join("-");
        return pair === "2-5" || pair === "3-4"; // 3v6, 4v5 (0-indexed)
      }),
  };
}


// A market is [name, p]; a bare string starts a new board (printed as a bold
// line), so one league's block pastes as several boards.
function report(title, sim, markets, notes = []) {
  const { s, ids } = sim;
  const k = kit(sim);
  console.log(`\n##### ${title}\n<!-- printed by scripts/props/specials-w14.mjs (${INPUTS.sims} sims, seed ${INPUTS.seed}; seeding wins then real PF)`);
  console.log("     VALIDATION this sim vs the sheet — playoffs · bye (title and last are the sheet's own):");
  for (const r of ids) {
    const x = seatOf(s, r);
    console.log(
      `       r${r} ${x.manager}: PO ${(k.inPO(r) * 100).toFixed(2)} vs ${x.playoffs} · bye ${(k.bye(r) * 100).toFixed(1)} vs ${x.bye}` +
        ` · title ${titleOf(s, r)} · last ${x.last}` +
        ` · seeds ${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${n}:${(k.seed(r, n) * 100).toFixed(1)}`).join(" ")}`
    );
  }
  for (const n of notes) console.log(`     ${n}`);
  for (const m of markets) console.log(typeof m === "string" ? `     [${m}]` : `     ${m[0]}: fair ${fair(m[1])}`);
  console.log("-->\n");
  for (const m of markets) console.log(typeof m === "string" ? `\n**${m}**\n` : yesNo(m[0], m[1]));
}

// --- DKEnasty ----------------------------------------------------------------
// Kunal, 2026-12-10: Chris "secures 1.01 with a loss". Rookie order is by
// record; Chris (3-10) has by far the lowest PF of the three 3-10 seats, so a
// loss keeps him worst. If he WINS he still keeps it only if Keeyan and Ethan
// both win too (all three 4-10, PF breaks it). Kunal and Chris share a lease in
// the Tenderloin; BCJ, Rohan, Burnes and Keeyan share a house, and week 14 has
// both of their head-to-heads.
if (!only || only === "dkenasty") {
  const sim = simulate("dkenasty");
  const k = kit(sim);
  const { out } = sim;
  const LANE = 1, TAL = 2, KEEYAN = 3, BURNES = 4, KUNAL = 5, BCJ = 6, LAUR = 7, GARRETT = 8, CHRIS = 9, ETHAN = 10, ROHAN = 11, BESNOY = 12;
  const won = (o, a, b) => o.sc[a] > o.sc[b];
  const tankHolds = (o) => !won(o, CHRIS, KUNAL) || (won(o, KEEYAN, BURNES) && won(o, ETHAN, LAUR));
  const po = (o, r) => o.order.slice(0, 6).includes(r);
  const pickOf = (o, r) => sim.ids.length - o.order.indexOf(r);
  const pickIs = (r, n) => pct(out, (o) => pickOf(o, r) === n);
  const pick1 = (r) => pickIs(r, 1);
  report("dkenasty", sim, [
    "THE TENDERLOIN BOWL",
    ["Chris beats Kunal and ruins his own tank", k.beats(CHRIS, KUNAL)],
    ["The tank holds: Chris ends the season with the 1.01", pct(out, tankHolds)],
    ["Chris wins AND keeps the 1.01 (Keeyan and Ethan both win too)", pct(out, (o) => won(o, CHRIS, KUNAL) && won(o, KEEYAN, BURNES) && won(o, ETHAN, LAUR))],
    ["Kunal wins by 50 or more", k.by(KUNAL, CHRIS, 50)],
    ["Kunal scores 150", k.over(KUNAL, 150)],
    ["Chris scores 100", k.over(CHRIS, 100)],
    ["Chris scores under 71.30, his week-13 total, again", pct(out, (o) => o.sc[CHRIS] < 71.3)],
    ["Chris places the parlay for the second straight week", k.low(CHRIS)],
    ["Chris runs the milk mile", seatOf(sim.s, CHRIS).last / 100],
    "THE LOMBARD BOWLS",
    ["The 3 seed: BCJ beats Rohan", k.beats(BCJ, ROHAN)],
    ["Rohan wins by 30 or more", k.by(ROHAN, BCJ, 30)],
    ["Keeyan beats Burnes", k.beats(KEEYAN, BURNES)],
    ["Both roommate underdogs win: BCJ and Keeyan", pct(out, (o) => won(o, BCJ, ROHAN) && won(o, KEEYAN, BURNES))],
    ["Every roommate favourite wins (Rohan, Burnes, Kunal)", pct(out, (o) => won(o, ROHAN, BCJ) && won(o, BURNES, KEEYAN) && won(o, KUNAL, CHRIS))],
    ["Round one is Rohan vs BCJ again", k.pairing(ROHAN, BCJ)],
    "MR. PF'S MIRACLE",
    ["Burnes makes the playoffs", k.inPO(BURNES)],
    ["Step one: Burnes beats Keeyan and Lane beats Besnoy", pct(out, (o) => won(o, BURNES, KEEYAN) && won(o, LANE, BESNOY))],
    ["Burnes outscores Besnoy by 110.48 or more", k.by(BURNES, BESNOY, 110.48)],
    ["The Rat makes the playoffs", k.inPO(GARRETT)],
    ["Any of Burnes, the Rat or Lane makes the playoffs", pct(out, (o) => [BURNES, GARRETT, LANE].some((r) => po(o, r)))],
    ["Waymo goes rogue: Besnoy scores under 100", pct(out, (o) => o.sc[BESNOY] < 100)],
    "THE SEEDING BOARD",
    ["Kunal is the 4 seed", k.seed(KUNAL, 4)],
    ["Kunal is the 6 seed", k.seed(KUNAL, 6)],
    ["Round one: Kunal vs Besnoy", k.pairing(KUNAL, BESNOY)],
    ["Round one: Kunal vs BCJ", k.pairing(KUNAL, BCJ)],
    ["Round one: Kunal vs Rohan", k.pairing(KUNAL, ROHAN)],
    ["Ethan beats Laur", k.beats(ETHAN, LAUR)],
    // Rookie draft: linear, reverse regular-season standings, wins then PF
    // (w11 receipts: 2026's 1.01 was Besnoy at 4-10; PF tiebreak confirmed by
    // Kunal 2026-12-10). o.order is exactly that standings order, so a seat's
    // pick is 12 minus its index. 2027 R1 ownership (Sleeper GET traded_picks,
    // 2026-12-10): Lane's → Besnoy · Burnes's → Rohan · Kunal's → Keeyan ·
    // Laur's → Keeyan · the Rat's → Chris. Everyone else owns his own.
    "THE DRAFT BOARD",
    ["Chris gets the 1.01", pick1(CHRIS)],
    ["Ethan gets the 1.01", pick1(ETHAN)],
    ["Keeyan gets the 1.01", pick1(KEEYAN)],
    ["Ethan picks 1.02", pickIs(ETHAN, 2)],
    ["Keeyan picks 1.03", pickIs(KEEYAN, 3)],
    ["Every tanker loses: Chris, Ethan and Keeyan all lose", pct(out, (o) => !won(o, CHRIS, KUNAL) && !won(o, ETHAN, LAUR) && !won(o, KEEYAN, BURNES))],
    ["Chris holds the 1.01 and the 1.04 (the Rat's pick)", pct(out, (o) => pickOf(o, CHRIS) === 1 && pickOf(o, GARRETT) === 4)],
    ["Rohan's pick from Burnes is the 1.04", pickIs(BURNES, 4)],
    ["Besnoy's pick from Lane is the 1.04", pickIs(LANE, 4)],
    ["The Rat's pick, owned by Chris, is the 1.06", pickIs(GARRETT, 6)],
    ["Keeyan's pick from Kunal is the 1.09", pickIs(KUNAL, 9)],
  ], [
    `DRAFT slots (pick: share): ${[CHRIS, ETHAN, KEEYAN, BURNES, GARRETT, LANE, KUNAL, BESNOY, BCJ, ROHAN].map((r) => `r${r} ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `${n}:${(pickIs(r, n) * 100).toFixed(1)}`).filter((x) => !x.endsWith(":0.0")).join(" ")}`).join(" | ")}`,
    `wk14: Laur–Ethan (7-10), Rohan–BCJ (11-6), Tal–Rat (2-8), Besnoy–Lane (12-1), Kunal–Chris (5-9), Burnes–Keeyan (4-3).`,
    `Chris 1.01 if he loses: ${fair(pct(out, (o) => !won(o, CHRIS, KUNAL)))}; if he wins, needs Keeyan AND Ethan to win.`,
    `Kunal PO given a loss: ${fair(pct(out, (o) => !won(o, KUNAL, CHRIS) && po(o, KUNAL)) / pct(out, (o) => !won(o, KUNAL, CHRIS)))}`,
  ]);
}

// --- Nick's ------------------------------------------------------------------
// Prozan scored the week-13 low (91.56) and owes karaoke; Rohan scored the high
// (136.74) and picks. Song TBD (Kunal, 2026-12-10). Prozan.AI moves to NYC next
// year. Rohan and Keeyan share a house, and play each other this week.
if (!only || only === "nicks") {
  const sim = simulate("nicks");
  const k = kit(sim);
  const { out } = sim;
  const KUNAL = 1, ROHAN = 2, BCJ = 3, ARNST = 4, CHRIS = 5, KEEYAN = 6, PROZAN = 7, KOBE = 8, OANTA = 9, BURNES = 10, FONCK = 11, HUNTER = 12;
  const won = (o, a, b) => o.sc[a] > o.sc[b];
  const po = (o, r) => o.order.slice(0, 6).includes(r);
  const bye = (o, r) => o.order.slice(0, 2).includes(r);
  const given = (pred, cond) => pct(out, (o) => cond(o) && pred(o)) / pct(out, cond);
  report("nicks", sim, [
    "THE BICOASTAL BOWL",
    ["Prozan beats Kunal on his way to New York", k.beats(PROZAN, KUNAL)],
    ["Prozan gets the bye", k.bye(PROZAN)],
    ["Kunal beats Prozan and hands Arnst the bye", pct(out, (o) => won(o, KUNAL, PROZAN) && bye(o, ARNST))],
    ["Prozan loses and keeps the bye anyway", pct(out, (o) => won(o, KUNAL, PROZAN) && bye(o, PROZAN))],
    ["Prozan sings again (week-14 low scorer)", k.low(PROZAN)],
    ["Rohan, who picks Prozan's song, scores the high again", k.high(ROHAN)],
    // Prozan.AI's week-12 tier list: Title Favorites Kobe, Prozan; Real Chance
    // Arnst, Kunal, Keeyan; Playoff Contention Fonck, Rohan, BCJ.
    ["Prozan.AI calls the field: its top five plus one Playoff Contention team", pct(out, (o) => [KOBE, PROZAN, ARNST, KUNAL, KEEYAN].every((r) => po(o, r)) && [FONCK, ROHAN, BCJ].some((r) => po(o, r)))],
    ["Prozan.AI takes a ring to New York", titleOf(sim.s, PROZAN) / 100],
    "WILD CARD CHAOS",
    ["Kunal makes the playoffs", k.inPO(KUNAL)],
    ["BCJ makes the playoffs", k.inPO(BCJ)],
    ["Rohan makes the playoffs", k.inPO(ROHAN)],
    ["Fonck makes the playoffs", k.inPO(FONCK)],
    ["Chris makes the playoffs", k.inPO(CHRIS)],
    ["Oanta makes the playoffs", k.inPO(OANTA)],
    ["The elimination game: Chris beats Fonck", k.beats(CHRIS, FONCK)],
    ["Roommate eliminates roommate: Keeyan beats Rohan and Rohan misses", pct(out, (o) => won(o, KEEYAN, ROHAN) && !po(o, ROHAN))],
    ["Kunal loses and gets in anyway", pct(out, (o) => !won(o, KUNAL, PROZAN) && po(o, KUNAL))],
    ["BCJ beats Arnst", k.beats(BCJ, ARNST)],
    ["Oanta beats Kobe, who sent him Daniels for Puka", k.beats(OANTA, KOBE)],
    "THE ROAD TO BUS STOP",
    ["The Bus Stop Bowl: Burnes beats Hunter", k.beats(BURNES, HUNTER)],
    ["Fonck goes to Bus Stop", seatOf(sim.s, FONCK).last / 100],
    ["Bus Stop is Hunter, Oanta or Burnes", (seatOf(sim.s, HUNTER).last + seatOf(sim.s, OANTA).last + seatOf(sim.s, BURNES).last) / 100],
  ], [
    `wk14: Chris–Fonck (5-11), Arnst–BCJ (4-3), Keeyan–Rohan (6-2), Kobe–Oanta (8-9), Kunal–Prozan (1-7), Burnes–Hunter (10-12).`,
    `Kunal PO | win ${fair(given((o) => po(o, KUNAL), (o) => won(o, KUNAL, PROZAN)))} · | loss ${fair(given((o) => po(o, KUNAL), (o) => !won(o, KUNAL, PROZAN)))}`,
    `Fonck PO | beats Chris ${fair(given((o) => po(o, FONCK), (o) => won(o, FONCK, CHRIS)))} · | loses ${fair(given((o) => po(o, FONCK), (o) => !won(o, FONCK, CHRIS)))}`,
    `Chris PO | beats Fonck ${fair(given((o) => po(o, CHRIS), (o) => won(o, CHRIS, FONCK)))} · | loses ${fair(given((o) => po(o, CHRIS), (o) => !won(o, CHRIS, FONCK)))}`,
    `Rohan PO | beats Keeyan ${fair(given((o) => po(o, ROHAN), (o) => won(o, ROHAN, KEEYAN)))} · | loses ${fair(given((o) => po(o, ROHAN), (o) => !won(o, ROHAN, KEEYAN)))}`,
    `BCJ PO | beats Arnst ${fair(given((o) => po(o, BCJ), (o) => won(o, BCJ, ARNST)))} · | loses ${fair(given((o) => po(o, BCJ), (o) => !won(o, BCJ, ARNST)))}`,
    `Arnst bye | Prozan loses & Arnst wins ${fair(given((o) => bye(o, ARNST), (o) => won(o, KUNAL, PROZAN) && won(o, ARNST, BCJ)))}`,
  ]);
}

// --- LoOG --------------------------------------------------------------------
// No lore, by design: a factual clinching board only.
if (!only || only === "loog") {
  const sim = simulate("loog");
  const k = kit(sim);
  const RB = 1, SHAYAZ = 2, MCLOVIN = 3, SKAT = 4, ARUNI = 5, TUSH = 6, JIRISH = 7, KUNAL = 8, MATT = 9, BMIL = 10;
  report("loog", sim, [
    "CLINCHING SCENARIOS",
    ["T-Posers are the 1 seed", k.seed(KUNAL, 1)],
    ["T-Posers get a bye", k.bye(KUNAL)],
    ["McLovin gets a bye", k.bye(MCLOVIN)],
    ["Jahmyracle on Ice gets a bye", k.bye(JIRISH)],
    ["The Warren Ukraine gets a bye", k.bye(MATT)],
    ["Step Brockers make the playoffs", k.inPO(SHAYAZ)],
    ["❄️ makes the playoffs", k.inPO(TUSH)],
    ["aruni3 makes the playoffs", k.inPO(ARUNI)],
    ["bmilgram makes the playoffs", k.inPO(BMIL)],
  ], [`wk14: McLovin–❄️ (3-6), Skat–bmilgram (4-10), Jahmyracle–Easy Breece-y (7-1), Warren–aruni3 (9-5), T-Posers–Step Brockers (8-2).`]);
}
