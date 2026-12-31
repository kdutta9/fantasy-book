// Shared by the one-off prop scripts from week 17 on. Weeks 15 and 16 each carry
// their own copy and stay as they were run; this is the third call site.
//
// field(): every starter on one posted sheet as a column of N draws, off the
// printed projection (mu, rounded to 0.1) and config/variance.json. Players are
// independent, exactly as the sheet assumes, so a seat's score is the sum of its
// columns and any prop can mix players, seats and days. Only valid for a week
// that settles by itself, which the final week does: no later round to simulate.
// NOT a builder input.

import { readJson, readJsonIf } from "../lib/json.mjs";
import * as P from "../lib/paths.mjs";
import { price } from "../lib/pricing.mjs";
import { drawScore, mulberry32 } from "../lib/rng.mjs";
import { projectedPoints, sigmaFor } from "../engine.mjs";

export function field({ league, week, sims, seed, extras = [] }) {
  const sheet = readJson(P.bookFile(league, week));
  const snap = readJson(P.leagueWeekFile(league, week));
  const players = readJson(P.playersFile(snap.playersDate));
  // Same fold-in as build-book.mjs, so a scratch prices the same in both.
  const overrides = readJsonIf(P.projOverridesFile(snap.season, week), {});
  const proj = { ...readJson(P.projFile(snap.season, week)) };
  for (const id in overrides) proj[id] = overrides[id].stats;
  const variance = readJson(P.configPath("variance.json"));
  const rng = mulberry32(seed);
  const col = {};
  const mus = {};
  const add = (name, position, mu) => {
    const sigma = sigmaFor(variance, position, mu);
    mus[name] = mu;
    col[name] = Float32Array.from({ length: sims }, () => drawScore(mu, sigma, rng));
  };
  const seats = {};
  for (const s of sheet.lineups) {
    seats[s.rosterId] = s.players.filter((p) => p.name);
    for (const p of seats[s.rosterId]) add(p.name, p.position, p.mu);
  }
  // Rostered but not in the optimal lineup: same projection, same variance.
  for (const name of extras) {
    const hit = Object.keys(players).filter((k) => players[k].n === name && proj[k]);
    if (hit.length !== 1) throw new Error(`${name}: ${hit.length} matches`);
    if (!col[name]) add(name, players[hit[0]].p, projectedPoints(snap.league.scoring_settings, proj[hit[0]]));
  }
  const pts = (name) => {
    if (!col[name]) throw new Error(`${name} is not on this sheet`);
    return col[name];
  };
  const of = (r, teams) => seats[r].filter((p) => !teams || teams.includes(p.team)).map((p) => p.name);
  const columnSum = (names) => {
    const out = new Float64Array(sims);
    for (const n of names) for (let i = 0; i < sims; i++) out[i] += pts(n)[i];
    return out;
  };
  const score = Object.fromEntries(Object.keys(seats).map((r) => [r, columnSum(of(r))]));
  const pr = (pred) => {
    let n = 0;
    for (let i = 0; i < sims; i++) if (pred(i)) n++;
    return n / sims;
  };
  const worst = Math.max(
    ...sheet.matchups.map((m) => Math.abs(pr((i) => score[m.a.rosterId][i] > score[m.b.rosterId][i]) * 100 - m.moneyline.pA))
  );
  return { sheet, pts, mu: (n) => mus[n], of, columnSum, score, pr, worst };
}

const fair = (p) => `${(p * 100).toFixed(p < 0.01 ? 3 : 1)}%`;

// `sections` is { title: [[name, p], …] }: the audit comment, then paste-ready lines.
export function print({ id, worst, script, sections, notes = [] }) {
  console.log(`\n##### ${id}   VALIDATION worst moneyline gap vs the posted sheet: ${worst.toFixed(2)} points`);
  for (const n of notes) console.log(`     ${n}`);
  for (const [title, rows] of Object.entries(sections)) {
    console.log(`\n## ${title}\n\n<!-- printed by ${script}`);
    console.log(rows.map(([n, p, tag]) => `     ${n}: fair ${fair(p)}${tag ? ` (${tag})` : ""}`).join("\n") + " -->\n");
    for (const [n, p] of rows) console.log(`- ${n}: **Yes ${price(p) ?? "off"}** · **No ${price(1 - p) ?? "off"}**`);
  }
}
