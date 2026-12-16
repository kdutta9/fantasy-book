// Week 15 specials: the first week of the playoffs and the toilet bowl
// (Kunal, 2026-12-15). NOT a builder input. It prints one block per league to
// paste into content/<league>/w15.md, and every assumption is in INPUTS or a
// comment. Each league reads only its own sheet and snapshot
// (prose-no-cross-league).
//
// Unlike w13 and w14, this does not re-implement the model. It runs the
// sheet's own buildBook at more sims and watches every simulated season through
// the props-only `onSeason` hook. So a prop here and the sheet's title or last-place
// price come from the same lineups, season form and bracket. The validation line
// prints this run's title and last-place odds next to the posted sheet's; they
// should agree to within sim noise.
//
// Bracket (asserted against Sleeper's live bracket by build-book):
//   winners  QF  s4 v s5, s3 v s6 → SF  s1 v (4/5), s2 v (3/6) → final
//   toilet   R1  s8 v s9, s7 v s10, LOSERS advance → s12 v loser(8/9),
//                s11 v loser(7/10) → the loser of the final is last.
//
//   node scripts/props/specials-w15.mjs [nicks|dkenasty]

import { readJson } from "../lib/json.mjs";
import * as P from "../lib/paths.mjs";
import { price } from "../lib/pricing.mjs";
import { buildBook } from "../build-book.mjs";

const INPUTS = {
  sims: 200000,
  week: 15,
};

const only = process.argv[2];

function simulate(id) {
  const week = INPUTS.week;
  const snap = readJson(P.leagueWeekFile(id, week));
  const sheet = readJson(P.bookFile(id, week));
  const ids = snap.rosters.map((r) => r.roster_id).sort((a, b) => a - b);
  const rec = (r) => ({
    w: (r.settings?.wins ?? 0) + 0.5 * (r.settings?.ties ?? 0),
    pf: (r.settings?.fpts ?? 0) + (r.settings?.fpts_decimal ?? 0) / 100,
  });
  const seeds = [...snap.rosters]
    .sort((a, b) => rec(b).w - rec(a).w || rec(b).pf - rec(a).pf || a.roster_id - b.roster_id)
    .map((r) => r.roster_id);
  const out = [];
  buildBook({
    leagueId: id,
    week,
    sims: INPUTS.sims,
    onSeason: (finish, rounds) => {
      // Positions → roster ids; rounds are reused buffers, so copy them.
      const sc = [0, 1, 2].map((r) => {
        const a = new Float32Array(Math.max(...ids) + 1);
        for (let t = 0; t < ids.length; t++) a[ids[t]] = rounds[r][t];
        return a;
      });
      out.push({ place: Int8Array.from(finish, (p) => ids[p]), sc });
    },
  });
  return { sheet, ids, seeds, out };
}

const pct = (sims, pred) => {
  let n = 0;
  for (const o of sims) if (pred(o)) n++;
  return n / sims.length;
};
const yesNo = (name, p) => `- ${name}: **Yes ${price(p) ?? "off"}** · **No ${price(1 - p) ?? "off"}**`;
const fair = (p) => `${(p * 100).toFixed(p < 0.01 ? 3 : 1)}%${p < 0.01 ? ` (${Math.round(p * INPUTS.sims)} sims)` : ""}`;

// Game-level helpers off the seeds. `beat(o, r, a, b)` is a strict win in round r.
function kit(sim) {
  const s = (k) => sim.seeds[k - 1];
  const beat = (o, r, a, b) => o.sc[r][a] > o.sc[r][b];
  const win = (o, r, a, b) => (beat(o, r, a, b) ? a : b);
  const lose = (o, r, a, b) => (beat(o, r, a, b) ? b : a);
  const games = (o) => {
    const qf45 = win(o, 0, s(4), s(5)), qf36 = win(o, 0, s(3), s(6));
    const sfTop = [s(1), qf45], sfBot = [s(2), qf36];
    const finalists = [win(o, 1, ...sfTop), win(o, 1, ...sfBot)];
    const tb89 = lose(o, 0, s(8), s(9)), tb710 = lose(o, 0, s(7), s(10));
    const tbSemi = [[s(12), tb89], [s(11), tb710]];
    const tbFinal = [lose(o, 1, ...tbSemi[0]), lose(o, 1, ...tbSemi[1])];
    return { sfTop, sfBot, finalists, tbSemi, tbFinal };
  };
  const meet = (pair, a, b) => pair.includes(a) && pair.includes(b);
  return {
    s,
    beat,
    games,
    meet,
    champ: (o) => o.place[0],
    last: (o) => o.place[o.place.length - 1],
    low0: (o, r) => sim.ids.every((k) => k === r || o.sc[0][k] > o.sc[0][r]),
    high0: (o, r) => sim.ids.every((k) => k === r || o.sc[0][k] < o.sc[0][r]),
  };
}

function report(title, sim, markets, notes = []) {
  const { sheet, ids, out } = sim;
  const k = kit(sim);
  const title0 = (r) => sheet.futures.markets[0].rows.find((x) => x.rosterId === r)?.pct ?? 0;
  const last0 = (r) => sheet.futures.markets[1].rows.find((x) => x.rosterId === r)?.pct ?? 0;
  console.log(`\n##### ${title}\n<!-- printed by scripts/props/specials-w15.mjs (${INPUTS.sims} sims through the sheet's own model)`);
  console.log("     VALIDATION this run vs the posted sheet — title · last:");
  for (const r of ids) {
    const t = pct(out, (o) => k.champ(o) === r) * 100, l = pct(out, (o) => k.last(o) === r) * 100;
    if (t || l || title0(r) || last0(r))
      console.log(`       r${r}: title ${t.toFixed(1)} vs ${title0(r)} · last ${l.toFixed(1)} vs ${last0(r)}`);
  }
  for (const n of notes) console.log(`     ${n}`);
  for (const m of markets) console.log(typeof m === "string" ? `     [${m}]` : `     ${m[0]}: fair ${fair(m[1])}`);
  console.log("-->\n");
  for (const m of markets) console.log(typeof m === "string" ? `\n**${m}**\n` : yesNo(m[0], m[1]));
}

// --- Nick's ------------------------------------------------------------------
// Seeds: 1 Kobe r8 · 2 Prozan r7 · 3 Arnst r4 · 4 Keeyan r6 · 5 Fonck r11 ·
// 6 Kunal r1 | toilet 7 Jacob r3 · 8 Rohan r2 · 9 Oanta r9 · 10 Chris r5 ·
// 11 Burnes r10 · 12 Hunter r12.
// Arnst on Prozan: "Fraudulent team / Tyler bass gave him the first round bye".
// Bass's only start for Prozan: week 6, 17.0, a 7.96 win over Arnst. All-play
// thru wk14: Kobe 115-39, Prozan 96-58, Arnst 91-63, Kunal 91-63, Keeyan 73-81,
// Fonck 50-104. Kobe's trades: Fonck (wk2), Oanta (wk4, reversed; wk11),
// Keeyan (wk5). Rohan, Jacob, Keeyan and Burnes live together (w14 receipts).
if (!only || only === "nicks") {
  const sim = simulate("nicks");
  const k = kit(sim);
  const { out } = sim;
  const KUNAL = 1, ROHAN = 2, JACOB = 3, ARNST = 4, CHRIS = 5, KEEYAN = 6, PROZAN = 7, KOBE = 8, OANTA = 9, BURNES = 10, FONCK = 11, HUNTER = 12;
  const champIn = (set) => pct(out, (o) => set.includes(k.champ(o)));
  const lastIn = (set) => pct(out, (o) => set.includes(k.last(o)));
  const final = (a, b) => pct(out, (o) => k.meet(k.games(o).finalists, a, b));
  const inFinal = (r) => pct(out, (o) => k.games(o).finalists.includes(r));
  report("nicks", sim, [
    "THE FRAUD TRIAL",
    ["Arnst gets his day in court: beats Kunal, plays Prozan in the semis", pct(out, (o) => k.beat(o, 0, ARNST, KUNAL))],
    ["Arnst beats Prozan in the semifinal", pct(out, (o) => k.meet(k.games(o).sfBot, ARNST, PROZAN) && k.beat(o, 1, ARNST, PROZAN))],
    ["Bicoastal Bowl II: Kunal beats Arnst and gets Prozan again", pct(out, (o) => k.beat(o, 0, KUNAL, ARNST))],
    ["The bye pays off: Prozan reaches the final", inFinal(PROZAN)],
    ["Prozan wins the title", champIn([PROZAN])],
    ["Prozan.AI's Title Favorites meet in the final: Kobe v Prozan", final(KOBE, PROZAN)],
    ["The all-play frauds: Fonck or Keeyan wins the title", champIn([FONCK, KEEYAN])],
    ["The unluckiest man in the league wins it: Kunal", champIn([KUNAL])],
    "THE KOBE TRADE TREE",
    ["Kobe wins the title", champIn([KOBE])],
    ["The champion is Kobe or someone who traded with him", champIn([KOBE, FONCK, KEEYAN])],
    ["Oanta, the trade partner who missed, goes to Bus Stop", lastIn([OANTA])],
    ["Kobe and Keeyan, who traded CeeDee and Breece, meet in the semis", pct(out, (o) => k.meet(k.games(o).sfTop, KOBE, KEEYAN))],
    ["Kobe scores the week-15 high on his bye", pct(out, (o) => k.high0(o, KOBE))],
    "THE ROAD TO BUS STOP",
    ["Oanta loses to Rohan and takes a step toward Bus Stop", pct(out, (o) => k.beat(o, 0, ROHAN, OANTA))],
    ["Chris loses to Jacob and takes a step toward Bus Stop", pct(out, (o) => k.beat(o, 0, JACOB, CHRIS))],
    ["The bye teams meet in the Bus Stop final: Hunter v Burnes", pct(out, (o) => k.meet(k.games(o).tbFinal, HUNTER, BURNES))],
    ["The roommates send someone to Bus Stop (Rohan, Jacob or Burnes)", lastIn([ROHAN, JACOB, BURNES])],
    ["Prozan.AI's Toiletbowl tier was right: Bus Stop is Hunter, Oanta or Burnes", lastIn([HUNTER, OANTA, BURNES])],
    ["Hunter, four weekly lows and a bye, goes to Bus Stop anyway", lastIn([HUNTER])],
    ["The week-15 karaoke singer also ends up at Bus Stop", pct(out, (o) => sim.ids.some((r) => k.low0(o, r) && k.last(o) === r))],
    ["A playoff team sings karaoke this week", pct(out, (o) => [KOBE, PROZAN, ARNST, KEEYAN, FONCK, KUNAL].some((r) => k.low0(o, r)))],
    ["Prozan sings on his bye week", pct(out, (o) => k.low0(o, PROZAN))],
  ], [
    `QF lines: Arnst beats Kunal ${fair(pct(out, (o) => k.beat(o, 0, ARNST, KUNAL)))} · Keeyan beats Fonck ${fair(pct(out, (o) => k.beat(o, 0, KEEYAN, FONCK)))}`,
    `Prozan reaches final | faces Arnst: ${fair(pct(out, (o) => k.meet(k.games(o).sfBot, ARNST, PROZAN) && k.games(o).finalists.includes(PROZAN)) / pct(out, (o) => k.meet(k.games(o).sfBot, ARNST, PROZAN)))} · | faces Kunal: ${fair(pct(out, (o) => k.meet(k.games(o).sfBot, KUNAL, PROZAN) && k.games(o).finalists.includes(PROZAN)) / pct(out, (o) => k.meet(k.games(o).sfBot, KUNAL, PROZAN)))}`,
  ].filter(Boolean));
}

// --- DKEnasty ----------------------------------------------------------------
// Seeds: 1 Tal r2 · 2 Laur r7 · 3 Rohan r11 · 4 Kunal r5 · 5 BCJ r6 · 6 Besnoy r12
// | toilet 7 Rat r8 · 8 Lane r1 · 9 Burnes r4 · 10 Keeyan r3 · 11 Ethan r10 · 12 Chris r9.
// History (Sleeper, previous_league_id chain, 2026-12-15):
//   2024 champ Garrett (beat BCJ, as jacobcall1); last place Tal (2-12).
//   2025 champ BCJ (beat Ethan); 1 seed Keeyan 12-2; last place Burnes.
//   Playoff appearances 2024–26: BCJ 3/3; Chris, Lane, Burnes 0/3; Laur 1/3; everyone else 2/3.
// Milk mile = this season's last place (toilet bowl). 2027 rookie order is
// reverse regular-season standings, so every first is already set.
if (!only || only === "dkenasty") {
  const sim = simulate("dkenasty");
  const k = kit(sim);
  const { out } = sim;
  const LANE = 1, TAL = 2, KEEYAN = 3, BURNES = 4, KUNAL = 5, BCJ = 6, LAUR = 7, GARRETT = 8, CHRIS = 9, ETHAN = 10, ROHAN = 11, BESNOY = 12;
  const champIn = (set) => pct(out, (o) => set.includes(k.champ(o)));
  const lastIn = (set) => pct(out, (o) => set.includes(k.last(o)));
  const final = (a, b) => pct(out, (o) => k.meet(k.games(o).finalists, a, b));
  const inFinal = (r) => pct(out, (o) => k.games(o).finalists.includes(r));
  report("dkenasty", sim, [
    "THE DYNASTY LEDGER",
    ["BCJ beats Kunal in round one", pct(out, (o) => k.beat(o, 0, BCJ, KUNAL))],
    ["BCJ reaches his third straight final", inFinal(BCJ)],
    ["BCJ repeats", champIn([BCJ])],
    ["Worst to first: Tal, last in 2024, wins the title", champIn([TAL])],
    ["The 11-3 final: Tal v Laur", final(TAL, LAUR)],
    ["A first-time champion (anyone but BCJ)", 1 - champIn([BCJ])],
    ["Kunal beats the defending champ and then Tal", pct(out, (o) => k.beat(o, 0, KUNAL, BCJ) && k.beat(o, 1, KUNAL, TAL))],
    "THE 0-FOR-3 CLUB",
    ["Someone from the 0-for-3 club runs the milk mile (Chris, Lane or Burnes)", lastIn([CHRIS, LANE, BURNES])],
    ["Burnes, 0-for-3 and last in 2025, runs it again", lastIn([BURNES])],
    ["The 2025 finalist runs it: Ethan", lastIn([ETHAN])],
    ["2025's 1 seed or runner-up runs it (Keeyan or Ethan)", lastIn([KEEYAN, ETHAN])],
    ["The milk mile alumni double: Tal wins the title AND Burnes runs it again", pct(out, (o) => k.champ(o) === TAL && k.last(o) === BURNES)],
    "THE MILK BOWL",
    ["Lane beats Burnes (and Burnes takes a step toward his second mile)", pct(out, (o) => k.beat(o, 0, LANE, BURNES))],
    ["The commissioner runs his own milk mile", lastIn([LANE])],
    ["Chris drinks the milk with the 1.01 in his pocket", lastIn([CHRIS])],
    ["The Tenderloin's other half gets the trophy: Kunal wins the title", champIn([KUNAL])],
    ["Chris v Ethan in the milk mile final (both byes lose)", pct(out, (o) => k.meet(k.games(o).tbFinal, CHRIS, ETHAN))],
    ["Chris places the parlay this week", pct(out, (o) => k.low0(o, CHRIS))],
    "THE PICK OWNERS",
    ["Laur wins the title with Jonathan Taylor (Keeyan has his 1st)", champIn([LAUR])],
    ["A team that traded its 2027 first to Keeyan wins it (Kunal or Laur)", champIn([KUNAL, LAUR])],
    ["Keeyan, who owns two of those firsts, runs the milk mile", lastIn([KEEYAN])],
    ["Besnoy, who owns Lane's first, wins the title AND Lane runs the mile", pct(out, (o) => k.champ(o) === BESNOY && k.last(o) === LANE)],
  ]);
}
