#!/usr/bin/env node
// Build the all-time rankings page for one league from its committed history
// (npm run history) and, while a season's playoffs are running, that league's
// latest book sheet.
//
//   npm run rankings -- --league dkenasty
//   npm run rankings -- --league dkenasty --out /some/path.html
//
// The page is a local file. It is not part of the site build, and nothing it
// writes is read by build-book. Scoring lives in lib/rankings.mjs.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dirname } from "node:path";
import { readJson, readJsonIf } from "./lib/json.mjs";
import * as P from "./lib/paths.mjs";
import { option } from "./lib/args.mjs";
import { notes, roundsPlayed, score } from "./lib/rankings.mjs";

const leagueId = option("--league");
if (!leagueId) throw new Error("--league <id> is required, e.g. --league dkenasty");
const config = readJson(P.leagueConfigPath(leagueId));
const rankingsConfig = readJsonIf(P.configPath(join("rankings", `${leagueId}.json`)), {});
const out = option("--out", join(P.ROOT, `${config.displayName} All-Time Rankings.html`));

const historyDir = dirname(P.leagueHistoryFile(leagueId, 0));
if (!existsSync(historyDir)) throw new Error(`no history for ${leagueId} — run: npm run history -- --league ${leagueId}`);
const seasons = readdirSync(historyDir)
  .filter((f) => /^\d{4}\.json$/.test(f))
  .map((f) => readJson(join(historyDir, f)))
  .sort((a, b) => a.season - b.season);
const current = seasons.at(-1);

const championship = (sheet) => sheet.futures.markets.find((m) => m.key === "championship").rows;

// Team names as the book prints them now (overrides and renames applied).
const weeks = readdirSync(P.bookDir(leagueId))
  .filter((f) => /^w\d+\.json$/.test(f))
  .map((f) => Number(f.slice(1, -5)));
const latestSheet = readJson(P.bookFile(leagueId, Math.max(...weeks)));
const teams = Object.fromEntries(championship(latestSheet).map((r) => [r.rosterId, r.team.trim()]));

// A team still alive is scored at its expected finish from the league's latest
// sheet. That sheet has to postdate every round already played, or a team that
// has since been knocked out would still carry title odds it no longer has.
let live = null;
let liveDist = null;
if (current.status !== "complete") {
  const played = roundsPlayed(current);
  const needed = current.playoffWeekStart + played;
  const week = Math.max(...weeks);
  if (week < needed) {
    throw new Error(`${current.season}: ${played} playoff round(s) played, so odds must come from the week ${needed} sheet or later; the latest is week ${week}. Post it first.`);
  }
  liveDist = Object.fromEntries(latestSheet.futures.standings.map((r) => [r.rosterId, r.dist]));
  live = { season: current.season, week, roundsPlayed: played };
}

const rows = score(seasons, { liveDist, names: rankingsConfig.names ?? {}, teams });
const data = {
  league: config.displayName,
  seasons: seasons.map((s) => s.season),
  state: { live, playoffTeams: current.playoffTeams, regularSeasonWeeks: current.playoffWeekStart - 1 },
  rows,
  notes: notes(rows, { seasonCount: seasons.length, live: !!live }),
};

const template = readFileSync(new URL("./rankings.template.html", import.meta.url), "utf8");
const html = template
  .replace("__TITLE__", `${config.displayName} All-Time Rankings`)
  .replaceAll("__LIVE_SEASON__", live?.season ?? "")
  .replaceAll("__LIVE_WEEK__", live?.week ?? "")
  .replaceAll("__PLAYOFF_TEAMS__", current.playoffTeams)
  .replace("__DATA__", () => JSON.stringify(data));
writeFileSync(out, html);

console.log(`rankings: ${leagueId} — ${live ? `${live.season} in progress after ${live.roundsPlayed} playoff round(s), odds from week ${live.week}` : "all seasons complete"}`);
for (const t of rows) console.log(`  ${String(t.rank).padStart(2)}  ${t.name.padEnd(10)} ${t.score.toFixed(3)}`);
console.log(`→ ${out}`);
