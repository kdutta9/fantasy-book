// All-time rankings: title equity per season plus a small all-play bonus.
// Pure functions over the slimmed history files (scripts/pull-history.mjs); the
// IO and rendering live in scripts/rankings.mjs.
//
// Title equity is a winner-take-all league's own payout read backwards: the
// champion holds the pot (1.0), the beaten finalist was one coin flip from it
// (0.5), a beaten semifinalist two (0.25), and a first-round loser was one of
// `playoffTeams` live tickets (1 / playoffTeams). The third-place game is ignored,
// because it pays nothing. A season still in progress is scored at each playoff
// team's title probability from the book instead.

export const AP_WEIGHT = 0.5; // a .700 all-play season is worth +0.10, under one first-round exit

export const equityFor = (result, playoffTeams) =>
  ({ champ: 1, final: 0.5, semi: 0.25, r1: 1 / playoffTeams, miss: 0 })[result];

// Every team's regular-season score against every other team's, week by week.
// A tie on points counts half.
export function allPlay(season) {
  const out = Object.fromEntries(season.rosters.map((r) => [r.rosterId, { w: 0, l: 0 }]));
  for (const rows of Object.values(season.weeks)) {
    for (const a of rows) {
      for (const b of rows) {
        if (a === b) continue;
        if (a.points > b.points) out[a.rosterId].w++;
        else if (a.points < b.points) out[a.rosterId].l++;
        else {
          out[a.rosterId].w += 0.5;
          out[a.rosterId].l += 0.5;
        }
      }
    }
  }
  return out;
}

// Round-one teams plus the bye teams that enter in round two.
export function playoffTeams(winners) {
  const teams = new Set();
  for (const m of winners) {
    if (m.r === 1) [m.t1, m.t2].forEach((t) => t && teams.add(t));
    if (m.r === 2 && !m.p) [m.t1, m.t2].forEach((t) => t && !m.t1_from && teams.add(t));
  }
  return teams;
}

// rosterId → champ | final | semi | r1 | miss, or `live` for a playoff team in a
// season whose final has not been played.
export function finishes(season) {
  const inPlayoffs = playoffTeams(season.winners);
  const final = season.winners.find((m) => m.p === 1);
  const out = {};
  for (const r of season.rosters) out[r.rosterId] = inPlayoffs.has(r.rosterId) ? "r1" : "miss";
  if (season.status !== "complete" || !final?.w) {
    for (const id of inPlayoffs) out[id] = "live";
    return out;
  }
  // The semifinals are the last non-placement round before the final.
  const semis = season.winners.filter((m) => m.r === final.r - 1 && !m.p);
  for (const m of semis) out[m.t1] = out[m.t2] = "semi";
  out[final.w] = "champ";
  out[final.l] = "final";
  return out;
}

// seasons: history files, oldest first. liveOdds: rosterId → title probability
// (0–1) for the season in progress, or null when every season is complete.
export function score(seasons, { liveOdds = null, names = {}, teams = {} } = {}) {
  const T = {};
  for (const season of seasons) {
    const ap = allPlay(season);
    const fin = finishes(season);
    const opponents = season.rosters.length - 1;
    for (const r of season.rosters) {
      const id = r.rosterId;
      const t = (T[id] ??= {
        rid: id, name: names[id] ?? r.handle, team: teams[id] ?? r.handle, seasons: [],
        wins: 0, losses: 0, apW: 0, apL: 0, games: 0, pf: 0, apps: 0, titles: 0, finals: 0, equity: 0, bonus: 0,
      });
      const result = fin[id];
      if (result === "live" && !liveOdds) throw new Error(`${season.season} is in progress but no live title odds were given`);
      const apPct = ap[id].w / (ap[id].w + ap[id].l);
      const eq = result === "live" ? (liveOdds[id] ?? 0) : equityFor(result, season.playoffTeams);
      const bonus = (apPct - 0.5) * AP_WEIGHT;
      t.seasons.push({
        season: season.season, w: r.wins, l: r.losses, pf: r.pf, apW: ap[id].w, apL: ap[id].l, apPct,
        expW: ap[id].w / opponents, result, eq, bonus, liveOdds: result === "live" ? (liveOdds[id] ?? 0) : null,
      });
      t.wins += r.wins; t.losses += r.losses; t.pf += r.pf;
      t.apW += ap[id].w; t.apL += ap[id].l; t.games += r.wins + r.losses + r.ties;
      t.expW = (t.expW ?? 0) + ap[id].w / opponents;
      if (result !== "miss") t.apps++;
      if (result === "champ") t.titles++;
      if (result === "champ" || result === "final") t.finals++;
      t.equity += eq; t.bonus += bonus;
    }
  }
  const rows = Object.values(T).map((t) => ({
    ...t, score: t.equity + t.bonus, apPct: t.apW / (t.apW + t.apL), luck: t.wins - t.expW,
  }));
  const rankBy = (f) => Object.fromEntries([...rows].sort((a, b) => f(b) - f(a)).map((x, i) => [x.rid, i + 1]));
  const alt = {
    noBonus: rankBy((t) => t.equity + 1e-6 * t.apPct),
    bonusX4: rankBy((t) => t.equity + 4 * t.bonus),
    record: rankBy((t) => t.wins + t.pf / 1e5),
    allplay: rankBy((t) => t.apPct),
  };
  rows.sort((a, b) => b.score - a.score);
  rows.forEach((t, i) => {
    t.rank = i + 1;
    t.alt = Object.fromEntries(Object.entries(alt).map(([k, v]) => [k, v[t.rid]]));
    const live = t.seasons.find((s) => s.result === "live");
    if (live) {
      const base = t.score - live.eq;
      t.swing = { odds: live.liveOdds, floor: base + 1 / seasons.at(-1).playoffTeams, ceiling: base + 1 };
    }
  });
  // Best rank reachable with a title, every other live team at its floor.
  for (const t of rows.filter((r) => r.swing)) {
    const others = rows.filter((o) => o !== t).map((o) => o.swing?.floor ?? o.score);
    t.swing.bestRank = 1 + others.filter((x) => x > t.swing.ceiling).length;
  }
  return rows;
}

const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const ap3 = (x) => "." + String(Math.round(x * 1000)).padStart(3, "0");
const list = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const orList = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`);

// The "what the table says" paragraphs. Every claim is computed, so a rebuild
// after the final cannot ship a sentence the new numbers contradict.
export function notes(rows, { seasonCount, live }) {
  const out = [];
  const [first, second] = rows;
  const firstFinish = (t) => t.seasons.filter((s) => ["champ", "final"].includes(s.result))
    .map((s) => `${s.result === "champ" ? "the title" : "a loss"} in ${s.season}`);
  const everyYear = rows.filter((t) => t.apps === seasonCount);
  const mostFinals = Math.max(...rows.map((t) => t.finals));

  let lead = `<b>${first.name} is first`;
  if (live) {
    const floor = first.swing?.floor ?? first.score;
    const bestOther = Math.max(...rows.slice(1).map((t) => t.swing?.ceiling ?? t.score));
    lead += floor > bestOther
      ? `, and nothing this postseason can change that.</b> ${first.name}'s floor after a first-round exit is ${floor.toFixed(2)}; the best anyone else can reach by winning this year's title is ${bestOther.toFixed(2)}.`
      : `, but this postseason can still change that.</b>`;
  } else lead += ".</b>";
  if (everyYear.length === 1 && everyYear[0] === first) lead += ` ${first.name} is the only manager to make the playoffs in all ${seasonCount} seasons.`;
  if (first.finals === mostFinals && rows.filter((t) => t.finals === mostFinals).length === 1 && mostFinals > 1)
    lead += ` No one else has reached ${mostFinals} finals (${list(firstFinish(first))}).`;
  out.push(lead);

  const apRank = first.alt.allplay;
  if (apRank > 3) {
    out.push(`<b>${first.name}'s regular seasons were ordinary.</b> A ${ap3(first.apPct)} all-play is ${ordinal(apRank)} in the league, and ${first.name} has won ${first.luck.toFixed(1)} ${first.luck >= 0 ? "more" : "fewer"} games than the scores would predict. The ranking rewards what the league pays for, which is December.`);
  }

  const bestAp = rows.find((t) => t.alt.allplay === 1);
  if (bestAp.rank > 2 && bestAp.finals === 0) {
    out.push(`<b>${bestAp.name} is the clearest case of the winner-take-all rule.</b> The best all-play in the league (${ap3(bestAp.apPct)}) and a ${bestAp.wins}-${bestAp.losses} record, but no final, so ${ordinal(bestAp.rank)}. Weighting the regular season four times as heavily only lifts ${bestAp.name} to ${ordinal(bestAp.alt.bonusX4)}.`);
  }

  const secondBest = second.seasons.find((s) => s.result === "champ") ?? second.seasons.find((s) => s.result === "final");
  let s2 = `<b>${second.name} is second`;
  s2 += secondBest ? `, on the strength of ${secondBest.result === "champ" ? "the" : "a run to the"} ${secondBest.season} ${secondBest.result === "champ" ? "title" : "final"}.</b>` : ".</b>";
  if (live) {
    const catchers = rows.filter((t) => t.rank > 2 && t.swing && t.swing.ceiling > second.score).map((t) => t.name);
    s2 += catchers.length ? ` Only a title this year can pass ${second.name}, and only if it goes to ${orList(catchers)}.` : ` Nobody below can pass ${second.name} this year.`;
  }
  out.push(s2);

  const never = rows.filter((t) => t.apps === 0).map((t) => t.name);
  const luckiest = [...rows].sort((a, b) => b.luck - a.luck)[0];
  let tail = never.length ? `<b>${list(never)} ${never.length === 1 ? "has" : "have"} never made the playoffs.</b> ` : "";
  tail += `${luckiest.name} is the luckiest team in the league, ${luckiest.luck.toFixed(1)} wins ahead of what a ${ap3(luckiest.apPct)} all-play predicts${luckiest.rank > rows.length / 2 ? ". Without that luck the record would be worse still" : ""}.`;
  out.push(tail);
  return out;
}
