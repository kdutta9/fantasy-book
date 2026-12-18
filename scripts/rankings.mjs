#!/usr/bin/env node
// Build the all-time rankings page for one league from its committed history
// (npm run history) and, while a season's playoffs are running, that league's own
// book sheet for the first playoff week.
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
import { notes, score } from "./lib/rankings.mjs";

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

// A season in progress is scored at the title odds posted before its playoffs
// began, so the page does not move with every half-played round.
let live = null;
let liveOdds = null;
if (current.status !== "complete") {
  const week = current.playoffWeekStart;
  const file = P.bookFile(leagueId, week);
  if (!existsSync(file)) throw new Error(`${current.season} is in progress and there is no week ${week} sheet to take title odds from`);
  liveOdds = Object.fromEntries(championship(readJson(file)).map((r) => [r.rosterId, r.pct / 100]));
  live = { season: current.season, week };
}

const rows = score(seasons, { liveOdds, names: rankingsConfig.names ?? {}, teams });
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

console.log(`rankings: ${leagueId} — ${live ? `${live.season} in progress, odds from week ${live.week}` : "all seasons complete"}`);
for (const t of rows) console.log(`  ${String(t.rank).padStart(2)}  ${t.name.padEnd(10)} ${t.score.toFixed(3)}`);
console.log(`→ ${out}`);
