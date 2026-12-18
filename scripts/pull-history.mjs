#!/usr/bin/env node
// Snapshot a league's past seasons for the all-time rankings page
// (scripts/rankings.mjs). Follows `previous_league_id` back from the league in
// config and writes one slimmed file per season.
//
//   npm run history -- --league dkenasty
//
// A season Sleeper marks `complete` is written once and never fetched again: it
// is settled, so a second pull has nothing it could legitimately change (the same
// rule as results files, CLAUDE.md trap 9). The season in progress is pulled
// again every time, because its bracket is still being played.
//
// Nothing here feeds a sheet. build-book never reads these files.

import { existsSync } from "node:fs";
import { readJson, writeJson } from "./lib/json.mjs";
import * as P from "./lib/paths.mjs";
import * as sleeper from "./lib/sleeper.mjs";
import { option } from "./lib/args.mjs";

const leagueId = option("--league");
if (!leagueId) throw new Error("--league <id> is required, e.g. --league dkenasty");
const config = readJson(P.leagueConfigPath(leagueId));

const round2 = (x) => Math.round(x * 100) / 100;

async function pullSeason(sleeperId) {
  const league = await sleeper.fetchLeague(sleeperId);
  const season = Number(league.season);
  const file = P.leagueHistoryFile(leagueId, season);
  if (existsSync(file) && readJson(file).status === "complete") {
    console.log(`  ${season}  complete, already on disk — skipped`);
    return league.previous_league_id;
  }
  const playoffWeekStart = league.settings.playoff_week_start;
  const [users, rosters, winners] = await Promise.all([
    sleeper.fetchUsers(sleeperId),
    sleeper.fetchRosters(sleeperId),
    sleeper.fetchBracket(sleeperId, "winners"),
  ]);
  const handle = Object.fromEntries(users.map((u) => [u.user_id, u.display_name]));
  const weeks = {};
  for (let w = 1; w < playoffWeekStart; w++) {
    const rows = await sleeper.fetchMatchups(sleeperId, w);
    weeks[w] = rows
      .map((m) => ({ rosterId: m.roster_id, matchupId: m.matchup_id, points: m.points }))
      .sort((a, b) => a.rosterId - b.rosterId);
  }
  writeJson(file, {
    season,
    sleeperLeagueId: sleeperId,
    status: league.status,
    playoffWeekStart,
    playoffTeams: league.settings.playoff_teams,
    rosters: rosters
      .map((r) => ({
        rosterId: r.roster_id,
        ownerId: r.owner_id,
        handle: handle[r.owner_id] ?? null,
        wins: r.settings.wins,
        losses: r.settings.losses,
        ties: r.settings.ties,
        pf: round2(r.settings.fpts + (r.settings.fpts_decimal ?? 0) / 100),
      }))
      .sort((a, b) => a.rosterId - b.rosterId),
    weeks,
    winners,
  });
  console.log(`  ${season}  ${league.status}  → ${file}`);
  return league.previous_league_id;
}

console.log(`history: ${leagueId}`);
let next = config.sleeperLeagueId;
while (next && next !== "0") next = await pullSeason(next);
