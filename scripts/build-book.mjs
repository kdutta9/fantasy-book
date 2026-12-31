#!/usr/bin/env node
// One league, one week, one sheet (DESIGN.md §6.6). Reads ONLY:
//
//   config/leagues/<id>.json
//   config/variance.json                        config/season-variance.json
//   public/data/leagues/<id>/{weeks/w<W>,schedule,bracket}.json
//   public/data/projections/<season>/w<W>.json  (+ .overrides.json)
//   public/data/projections/<season>/season-w<W>.json  (season.json for week 1)
//   public/data/projections/<season>/ros-w<W>.json     (instead, from week 9)
//   public/data/players/<playersDate>.json      (named by the week file)
//
// plus, from week 2 on, this same league's own settled history (settle.mjs):
//
//   public/data/books/<id>/w<W-1>.json          the lines it posted last week
//   public/data/leagues/<id>/results/w<W-1>.json
//   public/data/leagues/<id>/weeks/w<W-1>.json
//
// plus, in the playoffs, the results of every playoff round already played:
//
//   public/data/leagues/<id>/results/w<playoff_week_start…W-1>.json
//
// and nothing else. No other league's data, no clock, no network. That is what
// makes check-frozen a real test rather than a ritual: rebuild, compare bytes.
//
//   npm run build-book -- --league nicks --week 1

import { readJson, readJsonIf, writeJson } from "./lib/json.mjs";
import { addWeek, registerBook } from "./lib/book-index.mjs";
import * as P from "./lib/paths.mjs";
import { seatResolver } from "./lib/seats.mjs";
import { disclosuresFor, sourcesLine } from "./lib/disclosures.mjs";
import { seedFor } from "./lib/rng.mjs";
import { latestSince } from "./lib/pricing.mjs";
import { fillFromWaivers, optimalLineup, projectedPoints, tallyExtremes } from "./engine.mjs";
import { assertSeedsMatchLiveBracket, simulateSeason } from "./season.mjs";
import { crossoverBlock, matchupBoard, punishmentBoard, seasonBoard } from "./markets.mjs";
import { settleWeek } from "./settle.mjs";
import { option } from "./lib/args.mjs";

export const SIMS = 25000; // §5.5 — below ~10k the tail markets get noisy
const CROSSOVER_THROUGH_WEEK = 1; // the last week a sheet carried a `crossover` block
// The first week an unfillable slot is priced at waiver replacement level rather
// than as a zero (engine.mjs, fillFromWaivers). Weeks 1–2 were posted with
// forfeits and stay that way.
const WAIVER_FILL_SINCE_WEEK = 3;
// The first week the rest-of-season rate is the mean of Sleeper's weekly
// projections for every later week (ros-w<W>.json) instead of the season
// endpoint over 18. The season endpoint is never updated in-season, so in week 9
// it still had Kirk Cousins, a starter projected 17.2, as a 2.2-a-game backup.
// Weeks 1–8 were posted against the season files and stay that way.
const ROS_FROM_WEEKLY_SINCE_WEEK = 9;
// Last place settles on Sleeper's toilet bowl (losers advance, 11 and 12 seeds
// bye), not the winners-advance ladder every sheet through week 12 was posted on.
// Kunal caught it in week 13 (2026-12-02); weeks 1–12 keep the prices they posted.
const TOILET_BOWL_SINCE_WEEK = 13;
// The 5th- and 7th-place games are played in the semifinal week, so from the
// final week they are banked results. Weeks 1–16 were posted simulating them in
// the last round and keep their standings.
const FIFTH_PLACE_PLAYED_SINCE_WEEK = 17;
// A seat with no game can't sing, pick or place the parlay (Kunal, 2026-12-30),
// which is how settle.mjs already graded week 15. That week was posted with
// every seat in the field and keeps it; every seat had a game in the others.
const PUNISH_ONLY_SEATS_PLAYING_SINCE_WEEK = 17;

// `onSeason` is for scripts/props only: it sees every simulated season and
// changes nothing the sheet prints. Never pass it from the pipeline.
export function buildBook({ leagueId, week, sims = SIMS, onSeason = null }) {
  const config = readJson(P.leagueConfigPath(leagueId));
  const variance = readJson(P.configPath("variance.json"));
  const seasonVariance = readJson(P.configPath("season-variance.json"));
  const snapshot = readJson(P.leagueWeekFile(leagueId, week));
  const { season, league, users, rosters, matchups, playersDate, pulledAt } = snapshot;

  const schedule = readJson(P.leagueFile(leagueId, "schedule"));
  const bracket = readJson(P.leagueFile(leagueId, "bracket"));
  const players = readJson(P.playersFile(playersDate));
  // Overrides are folded in here, never edited into the pulled file, so the
  // patch stays auditable and the pull stays a faithful record (§4.4). Each
  // override carries its own note and prior value; only `.stats` prices.
  const overrides = readJsonIf(P.projOverridesFile(season, week), {});
  const projections = { ...readJson(P.projFile(season, week)) };
  for (const id in overrides) projections[id] = overrides[id].stats;

  // Weeks after this one are priced off the rest-of-season projection reduced to
  // a per-game rate, not off this week's. Using this week's for all fourteen
  // would bake week 1's byes and scratches into the whole season: a seat whose
  // RB1 is out on Sunday would be modelled as having no RB1 until Christmas.
  // Week 1 predates the per-week split and has no season-w1.json, so it falls
  // through to the frozen season.json it was posted against. A week-scoped file
  // wins wherever one exists — same shape as `latestSince`: the change in what
  // this input means is gated, never switched on globally.
  const perGame =
    week >= ROS_FROM_WEEKLY_SINCE_WEEK
      ? readJson(P.rosProjFile(season, week))
      : perGameProjections(readJsonIf(P.seasonProjWeekFile(season, week)) ?? readJson(P.seasonProjFile(season)));

  const positionOf = (id) => players[id]?.p ?? null;
  const waiverFill = week >= WAIVER_FILL_SINCE_WEEK;
  // This league's rosters only: a player owned in another league is still a
  // free agent here (§6.6).
  const rostered = new Set(rosters.flatMap((r) => r.players));
  const lineupsFor = (source) => {
    const cache = new Map();
    const muOf = (id) => {
      if (!cache.has(id)) cache.set(id, projectedPoints(league.scoring_settings, source[id]));
      return cache.get(id);
    };
    const freeAgents = Object.keys(source).filter((id) => !rostered.has(id));
    return new Map(
      rosters.map((r) => {
        const lineup = optimalLineup({
          playerIds: r.players,
          excluded: new Set([...r.reserve, ...r.taxi]), // §5.3 — neither is lineup-eligible
          muOf,
          positionOf,
          rosterPositions: league.roster_positions,
        });
        return [r.roster_id, waiverFill ? fillFromWaivers(lineup, { freeAgents, muOf, positionOf }) : lineup];
      })
    );
  };
  const lineups = lineupsFor(projections);
  const restLineups = lineupsFor(perGame);

  const rosterIds = rosters.map((r) => r.roster_id).sort((a, b) => a - b);
  const seed = seedFor(leagueId, week);

  // From the first playoff week the card is the bracket, not Sleeper's matchup
  // rows (which still pair every seat, byes included). Nothing before week 15
  // reaches this branch, so no posted sheet moves.
  const playoffStart = league.settings.playoff_week_start;
  const playoffRound = week >= playoffStart ? week - playoffStart : null;
  let pairings = matchups;
  let roundOf = () => null;
  const playedRounds = [];
  if (playoffRound != null) {
    const record = bankedRecord(rosters);
    const order = [...rosterIds].sort(
      (a, b) => record.get(b).wins - record.get(a).wins || record.get(b).points - record.get(a).points || a - b
    );
    assertSeedsMatchLiveBracket(order, snapshot.bracket, league.settings.playoff_teams);
    const games = [
      ...snapshot.bracket.winners.map((g) => ({ ...g, label: winnersLabel(g) })),
      ...snapshot.bracket.losers.map((g) => ({ ...g, label: toiletLabel(g) })),
    ].filter((g) => g.r === playoffRound + 1 && g.t1 != null && g.t2 != null);
    pairings = games.map((g) => [g.t1, g.t2]);
    const labels = new Map(games.map((g) => [[g.t1, g.t2].sort((a, b) => a - b).join("-"), g.label]));
    roundOf = (a, b) => labels.get([a, b].sort((x, y) => x - y).join("-")) ?? null;
    for (let r = 0; r < playoffRound; r++) {
      const res = readJson(P.leagueResultsFile(leagueId, playoffStart + r));
      playedRounds.push(new Map(res.rosters.map((x) => [x.rosterId, x.points])));
    }
  }
  const throughWeek = Math.max(...Object.keys(schedule.weeks).map(Number));
  const { current: scores, acc } = simulateSeason({
    rosterIds,
    weekLineups: lineups,
    restLineups,
    variance,
    seasonVariance,
    schedule: schedule.weeks,
    record: bankedRecord(rosters),
    week,
    throughWeek,
    toiletBowl: week >= TOILET_BOWL_SINCE_WEEK,
    bracket,
    playoffTeams: league.settings.playoff_teams,
    playoffRound,
    fifthRound: week >= FIFTH_PLACE_PLAYED_SINCE_WEEK ? 1 : 2,
    playedRounds,
    onSeason,
    sims,
    seed,
  });
  const playing = new Set(pairings.flat());
  const punishable =
    week >= PUNISH_ONLY_SEATS_PLAYING_SINCE_WEEK ? rosterIds.filter((id) => playing.has(id)) : rosterIds;
  const tally = tallyExtremes(punishable, scores, sims);

  const resolve = seatResolver(config, users, week);
  const ownerOf = new Map(rosters.map((r) => [r.roster_id, r.owner_id]));
  const seatOf = (id) => resolve(id, ownerOf.get(id));
  const projectionOf = (id) => lineups.get(id).reduce((sum, p) => sum + p.mu, 0);

  const punishment = punishmentBoard({ tally, sims, seatOf, punishment: config.punishment.weekly });
  // Season-punishment copy is a timeline, read like nameOverrides: an entry in
  // `copySince` replaces the copy from its week on, so a sheet that already
  // printed the old words keeps printing them. DKEnasty week 5 is why: Lane
  // finally enforced the 2024/2025 punishments, and weeks 1-4 said he hadn't.
  const { copySince, ...seasonBase } = config.punishment.season;
  const seasonPunishment = { ...seasonBase, ...(latestSince(copySince, week) ?? {}) };
  delete seasonPunishment.since;
  const settled = settlePriorWeek({ leagueId, week, seatOf });

  return {
    id: leagueId,
    week,
    season,
    bookName: config.bookName,
    tagline: config.tagline,
    displayName: config.displayName,
    stakes: stakesBlock(config.stakes),
    // Authored season-preview prose (config/leagues/<id>.json → preview). Copy,
    // not numbers: it is written once at week 1 and cites that week's board, the
    // same way worldcup's posts.jsx copies figures off the sheet it cites rather
    // than joining them at runtime. `preview.week` records when it was written so
    // a later sheet can say so instead of pretending it is current.
    preview: config.preview ? { ...config.preview, writtenWeek: config.preview.writtenWeek ?? 1 } : null,
    meta: {
      seed,
      sims,
      sources: sourcesLine(sims),
      // Derived from the committed pull, never the wall clock — a `new Date()`
      // here would make every rebuild differ and check-frozen impossible.
      pulledAt,
      playersDate,
      scoringKeys: Object.keys(league.scoring_settings).length,
      throughWeek,
      mae: scoringMae(league.scoring_settings, projections),
      overrides: Object.values(overrides).map(({ player, was, pts, note }) => ({ player, was, pts, note })),
      disclosures: disclosuresFor({ waiverFill }),
    },
    matchups: matchupBoard({ pairings, scores, sims, seatOf, projectionOf, roundOf }),
    punishment: {
      weekly: punishment.low,
      paired: punishment.paired,
      joints: punishment.joints,
      season: { name: seasonPunishment.name, copy: seasonPunishment.copy },
    },
    futures: seasonBoard({
      rosterIds,
      acc,
      sims,
      seatOf,
      stakes: config.stakes,
      seasonPunishment,
    }),
    lineups: rosterIds.map((id) => ({
      ...seatOf(id),
      projected: Math.round(projectionOf(id) * 10) / 10,
      players: lineups.get(id).map((p) => ({
        slot: p.slot,
        name: p.id == null ? null : players[p.id]?.n ?? p.id,
        position: p.position,
        team: p.id == null ? null : players[p.id]?.t ?? null,
        mu: Math.round(p.mu * 10) / 10,
        ...(p.waiver ? { waiver: true } : {}),
      })),
      // Named on the sheet: a forfeited slot is worth ~8 points and it is the
      // single biggest thing moving this seat's line.
      emptySlots: lineups.get(id).filter((p) => p.id == null).map((p) => p.slot),
    })),
    // What a typical remaining week looks like for each seat — the input the
    // futures board is priced off, printed so it can be checked rather than
    // taken on faith. The final week has no later week to project.
    ...(Object.keys(perGame).length
      ? {
          restOfSeason: rosterIds.map((id) => ({
            ...seatOf(id),
            projected: Math.round(restLineups.get(id).reduce((sum, p) => sum + p.mu, 0) * 10) / 10,
          })),
        }
      : {}),
    // The Crossover was retired after week 1, so from week 2 on no sheet carries
    // the per-seat block it used to read. Week 1's sheets were posted with it and
    // stay exactly as posted — removing a key from a frozen artifact is still
    // rewriting it, and `crossoverBlock` survives in markets.mjs for precisely
    // this one week. Delete both together, and rebuild week 1, if that block is
    // ever genuinely in the way.
    ...(week <= CROSSOVER_THROUGH_WEEK
      ? { crossover: crossoverBlock({ rosterIds, scores, sims, seatOf, pairings: matchups, tally }) }
      : {}),
    // Spread conditionally, never as `settled: null`. Week 1 has nothing to
    // settle and its committed bytes must not acquire a key — the same rule that
    // gates every other change in meaning on a week number.
    ...(settled ? { settled } : {}),
  };
}

// Week 1 has no prior sheet; a league onboarded mid-season has no prior sheet
// either. Both are ordinary, so a missing input here means "no settlement
// block", not an error.
function settlePriorWeek({ leagueId, week, seatOf }) {
  const prior = week - 1;
  if (prior < 1) return null;
  const sheet = readJsonIf(P.bookFile(leagueId, prior));
  const results = readJsonIf(P.leagueResultsFile(leagueId, prior));
  const snapshot = readJsonIf(P.leagueWeekFile(leagueId, prior));
  if (!sheet || !results || !snapshot) return null;
  // Rosters as they stood THAT week, scored against the player map of that
  // week — a player dropped on Tuesday is still the player who was benched on
  // Sunday, and today's file may no longer carry him.
  return settleWeek({
    week: prior,
    sheet,
    results,
    snapshot,
    players: readJson(P.playersFile(snapshot.playersDate)),
    seatOf,
  });
}

// Sleeper's own standings as of the pull, which is the authority for what has
// already happened — derived here rather than re-tallied from the results files
// so the book's record and the app's record can never disagree. `fpts` is an
// integer with the hundredths in `fpts_decimal`; reassembling it wrong would
// quietly shift every points-for tiebreak in the simulated season.
//
// At week 1 every field is zero, so this changes nothing about an already-posted
// opening sheet — which is why it needs no `since` gate.
// Card labels for a bracket game. Sleeper's `p` marks a placement game; the
// losers bracket here is the toilet bowl, where the LOSER advances and its final
// decides last place.
const winnersLabel = (g) =>
  g.p === 1 ? "CHAMPIONSHIP" : g.p === 3 ? "THIRD-PLACE GAME" : g.p === 5 ? "FIFTH-PLACE GAME" : g.r === 1 ? "QUARTERFINAL" : "SEMIFINAL";
const toiletLabel = (g) =>
  g.p === 1 ? "TOILET BOWL FINAL" : g.p ? "CONSOLATION" : g.r === 1 ? "TOILET BOWL · ROUND 1" : "TOILET BOWL · SEMIFINAL";

const bankedRecord = (rosters) =>
  new Map(
    rosters.map((r) => [
      r.roster_id,
      {
        wins: (r.settings?.wins ?? 0) + 0.5 * (r.settings?.ties ?? 0),
        points: (r.settings?.fpts ?? 0) + (r.settings?.fpts_decimal ?? 0) / 100,
      },
    ])
  );

// The regression guard, carried on every sheet rather than run once: the dot
// product must reproduce Sleeper's own pts_ppr (CLAUDE.md trap 1). Nick's
// measured 0.024, DKEnasty 0.019; the test asserts < 0.05.
export function scoringMae(scoringSettings, projections) {
  let n = 0;
  let error = 0;
  for (const id in projections) {
    const stats = projections[id];
    if (stats.pts_ppr == null) continue;
    n++;
    error += Math.abs(projectedPoints(scoringSettings, stats) - stats.pts_ppr);
  }
  return n ? Math.round((error / n) * 1e4) / 1e4 : null;
}

const stakesBlock = (stakes) => ({
  buyIn: `$${stakes.buyIn}`,
  pot: `$${stakes.pot.toLocaleString("en-US")}`,
  structure: stakes.structure,
  payouts: stakes.payouts.map((p) => ({ place: p.place, label: p.label, note: p.note ?? null })),
  // Carried through so the view can accrue it against the reader's own clock —
  // fourth place is playing for the interest, and it should tick. The builder
  // cannot compute it: a wall-clock read here would make every rebuild differ.
  hysa: stakes.hysa ?? null,
});

// The rest-of-season projection is a season total; dividing it by the season's
// game count gives the typical week the season simulator needs.
//
// It must NOT be divided by the row's own `gp`. DEF rows carry `gp: 1` while
// every skill row carries 18, so a per-row divisor makes each defence worth
// ~95 points a week and inflates every team's season projection by 70 points —
// the same shape of trap as `pts_allow` (CLAUDE.md trap 1): a field that looks
// like the one you want and isn't. One divisor for the whole file, taken from
// the rows that report a plausible one.
function perGameProjections(seasonProjections) {
  const games = seasonGameCount(seasonProjections);
  const perGame = {};
  for (const id in seasonProjections) {
    const { gp, ...stats } = seasonProjections[id];
    perGame[id] = Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, v / games]));
  }
  return perGame;
}

function seasonGameCount(seasonProjections) {
  const tally = new Map();
  for (const id in seasonProjections) {
    const gp = seasonProjections[id].gp;
    if (gp >= 10) tally.set(gp, (tally.get(gp) ?? 0) + 1);
  }
  if (!tally.size) throw new Error("No season projection row reports a plausible game count");
  return [...tally].sort((a, b) => b[1] - a[1])[0][0];
}

export function writeBook(book) {
  const path = P.bookFile(book.id, book.week);
  writeJson(path, book);
  addWeek(book.id, book.week);
  registerBook({ id: book.id, name: book.displayName, bookName: book.bookName });
  return path;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const state = readJson(P.statePath);
  const leagueId = option("--league");
  const week = Number(option("--week", state.week));
  if (!leagueId) throw new Error("build-book needs --league <id>");
  const path = writeBook(buildBook({ leagueId, week }));
  console.log(`Wrote ${path}`);
}
