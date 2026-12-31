// Week 17 specials: the finals, at New Year's (Kunal, 2026-12-30). NOT a builder
// input. Prints paste-ready blocks for content/<league>/w17.md. Each league reads
// only its own sheet (prose-no-cross-league). Everything settles this week, so
// one field of player draws prices every line; see lib.mjs.
//
// Days, off Sleeper's schedule: Thu 12-31 BAL@CIN · nothing on New Year's Day ·
// Sat 1-2 WAS@JAX, KC@LAC · Mon 1-4 HOU@GB · everything else Sunday.
//
//   node scripts/props/specials-w17.mjs [nicks|dkenasty|loog]

import { field, print } from "./lib.mjs";

const INPUTS = { week: 17, sims: 200000, seed: 20270101 };
const NYE = ["BAL", "CIN"];
const SAT = ["WAS", "JAX", "KC", "LAC"];
const MON = ["HOU", "GB"];
// Lines the model has no opinion on. House judgment, and labelled that way.
const JUDGMENT = {
  arnstCongratulates: 0.8, // weeks 15 and 16: two for two, both before the games ended
  allSongsSung: 0.25, // nine songs owed after this week, one session all season
  mileBeforeKickoff: 0.4, // needs another squad trip; the last one was Costa Rica
  chrisWaivers: 0.6,
};
const J = "house judgment, no model";
const SCRIPT = "scripts/props/specials-w17.mjs";
const only = process.argv[2];

const RUN = {
  nicks() {
    const f = field({ league: "nicks", ...INPUTS, extras: ["T.J. Hockenson", "Brian Robinson Jr.", "Ameer Abdullah"] });
    const { pts, pr, score: s, of, columnSum } = f;
    const ARNST = 4, CHRIS = 5, PROZAN = 7, KOBE = 8, OANTA = 9, BURNES = 10, FONCK = 11, HUNTER = 12;
    const live = [ARNST, CHRIS, PROZAN, KOBE, OANTA, BURNES, FONCK, HUNTER];
    const beat = (a, b) => (i) => s[a][i] > s[b][i];
    const gap = (a, b, i) => s[a][i] - s[b][i];
    const near = (a, b, x) => pr((i) => Math.abs(gap(a, b, i)) <= x);
    // Karaoke is only for the eight with a game (Kunal, 2026-12-30), same as the sheet.
    const best = (better) => Array.from({ length: INPUTS.sims }, (_, i) => live.reduce((a, b) => (better(s[b][i], s[a][i]) ? b : a)));
    const singer = best((x, y) => x < y);
    const picker = best((x, y) => x > y);
    const mon = columnSum(of(ARNST, MON));
    const sat = columnSum(of(ARNST, SAT));
    const before = (i) => gap(ARNST, FONCK, i) - mon[i]; // Arnst's lead once Sunday is over
    const burnesNye = columnSum(of(BURNES, NYE));
    const kobe = of(KOBE);
    const any = (x) => pr((i) => [[ARNST, FONCK], [KOBE, PROZAN], [BURNES, HUNTER]].some(([a, b]) => Math.abs(gap(a, b, i)) <= x));
    print({
      id: "nicks", worst: f.worst, script: SCRIPT,
      notes: [
        `NYE ${live.map((r) => `r${r} ${of(r, NYE)}`).join(" · ")}`, `SAT ${live.map((r) => `r${r} ${of(r, SAT)}`).join(" · ")}`, `MON ${live.map((r) => `r${r} ${of(r, MON)}`).join(" · ")}`,
        `$10 on Fonck at +340, +260, +570, then the posted −110: ${(10 * 4.4 * 3.6 * 6.7 * (1 + 100 / 110)).toFixed(2)}`,
      ],
      sections: {
        "Auld Lang Goff": [
          ["The title game is decided by 2 or less, one lost fumble", near(ARNST, FONCK, 2)],
          ["Any of the three games that matter is decided by 2 or less", any(2)],
          ["Jahmyr Gibbs scores 24.4 again", pr((i) => pts("Jahmyr Gibbs")[i] >= 24.4)],
          ["Jake Bates finishes with 4 or fewer again", pr((i) => pts("Jake Bates")[i] <= 4)],
          ["Jared Goff beats the 13 he gave Burnes", pr((i) => pts("Jared Goff")[i] > 13)],
          ["The four Lions still starting for somebody combine for 65", pr((i) => pts("Jahmyr Gibbs")[i] + pts("Jake Bates")[i] + pts("Jared Goff")[i] + pts("Jameson Williams")[i] >= 65)],
        ],
        "The Countdown": [
          ["TEN: a $10 ticket turns into $2,026. Fonck wins the title", pr(beat(FONCK, ARNST))],
          ["NINE: the final is decided by 9.26 or less, their week-eight margin", near(ARNST, FONCK, 9.26)],
          ["EIGHT: all eight teams still playing score 100", pr((i) => live.every((r) => s[r][i] >= 100))],
          ["SEVEN: Fonck, who went 7-7, wins by 7 or more", pr((i) => gap(FONCK, ARNST, i) >= 7)],
          ["SIX: six Kobe starters score 15 or more, a week late", pr((i) => kobe.filter((n) => pts(n)[i] >= 15).length >= 6)],
          ["FIVE: Kobe finishes fourth and collects $5.31", pr(beat(PROZAN, KOBE))],
          ["FOUR: all four underdogs win", pr((i) => beat(FONCK, ARNST)(i) && beat(PROZAN, KOBE)(i) && beat(HUNTER, BURNES)(i) && beat(OANTA, CHRIS)(i))],
          ["THREE: the final is decided by 3 or fewer", near(ARNST, FONCK, 3)],
          ["TWO: both finalists score 150", pr((i) => s[ARNST][i] >= 150 && s[FONCK][i] >= 150)],
          ["ONE: a finalist wins by less than a point again", near(ARNST, FONCK, 0.99)],
          ["HAPPY NEW YEAR: Fonck wins it all AND Burnes gets the bar tab he asked for", pr((i) => beat(FONCK, ARNST)(i) && beat(HUNTER, BURNES)(i))],
        ],
        "New Year, New Me": [
          ["Fonck keeps his running backs: Bijan, the 1.01, scores 20", pr((i) => pts("Bijan Robinson")[i] >= 20)],
          ["Bijan outscores Gibbs, the pick right behind him", pr((i) => pts("Bijan Robinson")[i] > pts("Jahmyr Gibbs")[i])],
          ["Rashee Rice matches the 19.6 Kobe benched last week", pr((i) => pts("Rashee Rice")[i] >= 19.6)],
          ["Rice outscores T.J. Hockenson, who has his spot as of Wednesday", pr((i) => pts("Rashee Rice")[i] > pts("T.J. Hockenson")[i])],
          ["Samaje Perine scores 31.6 again for Prozan, on the field or on the bench", pr((i) => pts("Samaje Perine")[i] >= 31.6)],
          ["Perine outscores Brian Robinson, who has his spot as of Wednesday", pr((i) => pts("Samaje Perine")[i] > pts("Brian Robinson Jr.")[i])],
          ["Kenneth Walker outscores Ameer Abdullah, who has his spot as of forever", pr((i) => pts("Kenneth Walker III")[i] > pts("Ameer Abdullah")[i])],
          ["Arnst congratulates somebody before the games are over, a third straight week", JUDGMENT.arnstCongratulates, J],
          ["Christian McCaffrey, 9.7 last week, goes to the gym: 25 points", pr((i) => pts("Christian McCaffrey")[i] >= 25)],
          ["Brock Purdy scores four times what he scored last week (4.64)", pr((i) => pts("Brock Purdy")[i] >= 18.56)],
        ],
        "Last Call at Bus Stop": [
          ["Burnes gets what he asked for: loses, goes to Bus Stop", pr(beat(HUNTER, BURNES))],
          ["Hunter goes", pr(beat(BURNES, HUNTER))],
          ["Burnes beats Hunter by the 12.90 he won by in week 14", pr((i) => gap(BURNES, HUNTER, i) >= 12.9)],
          ["Decided by 1.20 or less, Burnes's margin last week", near(BURNES, HUNTER, 1.2)],
          ["Both of them score under 100, and nobody deserves a ride home", pr((i) => s[BURNES][i] < 100 && s[HUNTER][i] < 100)],
          ["Justin Tucker, signed this week, gives Hunter 12", pr((i) => pts("Justin Tucker")[i] >= 12)],
          ["All nine karaoke songs get sung before next year's draft", JUDGMENT.allSongsSung, J],
        ],
        "One More Song": [
          ["The Bus Stop double: Burnes or Hunter sings AND goes to Bus Stop", pr((i) => (s[BURNES][i] < s[HUNTER][i] ? BURNES : HUNTER) === singer[i])],
          ["Somebody with a clean tab sings: Arnst, Chris, Kobe or Burnes", pr((i) => [ARNST, CHRIS, KOBE, BURNES].includes(singer[i]))],
          ["A finalist sings, and gets paid at least $100 to do it", pr((i) => [ARNST, FONCK].includes(singer[i]))],
          ["Prozan sings and Kobe picks", pr((i) => singer[i] === PROZAN && picker[i] === KOBE)],
          ["The champion picks the song", pr((i) => picker[i] === (beat(ARNST, FONCK)(i) ? ARNST : FONCK))],
        ],
        "Your New Year's Schedule": [
          ["New Year's Eve: Justice Hill, Fonck's only player going, scores 17.3 again", pr((i) => pts("Justice Hill")[i] >= 17.3)],
          ["New Year's Eve: Hill outscores Derrick Henry, his own teammate, who starts for Burnes", pr((i) => pts("Justice Hill")[i] > pts("Derrick Henry")[i])],
          ["New Year's Eve: Burnes is still up at midnight with 45 (Higgins, Henry, Lane)", pr((i) => burnesNye[i] >= 45)],
          ["Saturday: Kelce and the Chiefs give Arnst 25", pr((i) => sat[i] >= 25)],
          ["Sunday: Fonck's Josh Allen scores 30", pr((i) => pts("Josh Allen")[i] >= 30)],
          ["Monday: Arnst trails going in and is still alive, down 20 or less with Stroud left", pr((i) => before(i) < 0 && before(i) >= -20)],
          ["Monday: C.J. Stroud wins the title for Arnst, who was losing at kickoff", pr((i) => before(i) < 0 && gap(ARNST, FONCK, i) > 0)],
        ],
      },
    });
  },

  dkenasty() {
    const f = field({ league: "dkenasty", ...INPUTS, extras: ["Derrick Henry", "Woody Marks"] });
    const { pts, pr, score: s, of, columnSum } = f;
    const TAL = 2, KEEYAN = 3, BURNES = 4, KUNAL = 5, LAUR = 7, CHRIS = 9, ETHAN = 10, ROHAN = 11;
    const live = [TAL, KEEYAN, BURNES, KUNAL, LAUR, CHRIS, ETHAN, ROHAN];
    const beat = (a, b) => (i) => s[a][i] > s[b][i];
    const gap = (a, b, i) => s[a][i] - s[b][i];
    const m = Object.fromEntries([KUNAL, ROHAN, CHRIS, ETHAN].map((r) => [r, columnSum(of(r, MON))]));
    // Chris drafted all three in 2024 and has none of them.
    const exes = (i) => pts("Christian McCaffrey")[i] + pts("Trey McBride")[i] + pts("Christian Watson")[i];
    const pre = (a, b, i) => gap(a, b, i) - m[a][i] + m[b][i];
    print({
      id: "dkenasty", worst: f.worst, script: SCRIPT,
      notes: [`NYE ${live.map((r) => `r${r} ${of(r, NYE)}`).join(" · ")}`, `SAT ${live.map((r) => `r${r} ${of(r, SAT)}`).join(" · ")}`, `MON ${live.map((r) => `r${r} ${of(r, MON)}`).join(" · ")}`],
      sections: {
        "First of the Year": [
          ["Rohan wins the title", pr(beat(ROHAN, KUNAL))],
          ["Rohan wins by 20 or more", pr((i) => gap(ROHAN, KUNAL, i) >= 20)],
          ["Kunal wins by 20 or more", pr((i) => gap(KUNAL, ROHAN, i) >= 20)],
          ["Kunal wins by 46.38, like he did in week 11", pr((i) => gap(KUNAL, ROHAN, i) >= 46.38)],
          ["The final is decided by 5 or fewer", pr((i) => Math.abs(gap(KUNAL, ROHAN, i)) <= 5)],
          ["Josh Allen outscores Trevor Lawrence by 10", pr((i) => pts("Josh Allen")[i] - pts("Trevor Lawrence")[i] >= 10)],
          ["McCaffrey outscores Bijan", pr((i) => pts("Christian McCaffrey")[i] > pts("Bijan Robinson")[i])],
          ["Bijan and London, both back, combine for 40", pr((i) => pts("Bijan Robinson")[i] + pts("Drake London")[i] >= 40)],
          ["Both finalists score 150", pr((i) => s[KUNAL][i] >= 150 && s[ROHAN][i] >= 150)],
        ],
        "All You Need Is Love": [
          ["Matthew Golden (Rohan) outscores Christian Watson (Kunal)", pr((i) => pts("Matthew Golden")[i] > pts("Christian Watson")[i])],
          ["The title game is within 10 when Monday kicks off", pr((i) => Math.abs(pre(KUNAL, ROHAN, i)) <= 10)],
          ["The lead in the title game changes hands on Monday night", pr((i) => pre(KUNAL, ROHAN, i) > 0 !== gap(KUNAL, ROHAN, i) > 0)],
          ["Jordan Love and Josh Jacobs give Ethan 40", pr((i) => m[ETHAN][i] >= 40)],
          ["Ethan is losing to Chris when Monday kicks off", pr((i) => pre(ETHAN, CHRIS, i) < 0)],
          ["Ethan is losing on Monday, and Love and Jacobs save him from the milk", pr((i) => pre(ETHAN, CHRIS, i) < 0 && gap(ETHAN, CHRIS, i) > 0)],
          ["Both finals are still losable on Monday: title within 10, milk within 30", pr((i) => Math.abs(pre(KUNAL, ROHAN, i)) <= 10 && pre(ETHAN, CHRIS, i) < 0 && pre(ETHAN, CHRIS, i) >= -30)],
        ],
        "The People v. Chris and Ethan": [
          ["Guilty: Chris runs the milk mile", pr(beat(ETHAN, CHRIS))],
          ["Guilty: Ethan runs the milk mile", pr(beat(CHRIS, ETHAN))],
          ["Chris leads by 20 or more on Sunday night and runs the mile anyway", pr((i) => pre(CHRIS, ETHAN, i) >= 20 && gap(ETHAN, CHRIS, i) > 0)],
          ["Either man loses by 20 or more, no appeal", pr((i) => Math.abs(gap(ETHAN, CHRIS, i)) >= 20)],
          ["Chris loses by 53.44 again, the week-10 score", pr((i) => gap(ETHAN, CHRIS, i) >= 53.44)],
          ["The three exes, McCaffrey, McBride and Watson, combine for 60", pr((i) => exes(i) >= 60)],
          ["The three exes outscore Chris's top three, Mendoza, Javonte Williams and Charbonnet", pr((i) => exes(i) > pts("Fernando Mendoza")[i] + pts("Javonte Williams")[i] + pts("Zach Charbonnet")[i])],
          ["Hung jury: decided by 3 or fewer", pr((i) => Math.abs(gap(ETHAN, CHRIS, i)) <= 3)],
          ["Chris scores 100, for the fifth time all year", pr((i) => s[CHRIS][i] >= 100)],
          ["Chris has the lowest score of the eight teams still playing", pr((i) => live.every((r) => r === CHRIS || s[r][i] > s[CHRIS][i]))],
        ],
        "Dry January": [
          ["The milk mile gets run before next season kicks off", JUDGMENT.mileBeforeKickoff, J],
          ["Chris loses AND runs it before next season, so somebody had to invite him", JUDGMENT.mileBeforeKickoff * pr(beat(ETHAN, CHRIS)), J],
        ],
        "The Ball Knower's Ball Drop": [
          ["Samaje Perine scores 31.6 again, now that Chris finally has him", pr((i) => pts("Samaje Perine")[i] >= 31.6)],
          ["Perine scores 20 and Lane hears about it until August", pr((i) => pts("Samaje Perine")[i] >= 20)],
          ["Perine outscores Woody Marks, who has his spot as of Wednesday", pr((i) => pts("Samaje Perine")[i] > pts("Woody Marks")[i])],
          ["Tyrone Tractor outscores Perine", pr((i) => pts("Tyrone Tracy Jr.")[i] > pts("Samaje Perine")[i])],
          ["The Tractor plows 15 or more", pr((i) => pts("Tyrone Tracy Jr.")[i] >= 15)],
          ["Perine and the Tractor combine for the 31.6 Chris missed", pr((i) => pts("Tyrone Tracy Jr.")[i] + pts("Samaje Perine")[i] >= 31.6)],
          ["Chris loses, and the waivers are mentioned by name", JUDGMENT.chrisWaivers * pr(beat(ETHAN, CHRIS)), J],
        ],
        "The Gym on January 1": [
          ["Christian McCaffrey (9.7 last week) scores 25", pr((i) => pts("Christian McCaffrey")[i] >= 25)],
          ["Brock Purdy (4.64) scores 25", pr((i) => pts("Brock Purdy")[i] >= 25)],
          ["Trey McBride (4.2) outscores Juwan Johnson this time", pr((i) => pts("Trey McBride")[i] > pts("Juwan Johnson")[i])],
          ["George Kittle (4.7) scores 15", pr((i) => pts("George Kittle")[i] >= 15)],
          ["Derrick Henry (0.4) scores 10", pr((i) => pts("Derrick Henry")[i] >= 10)],
          ["Parker Washington (1.4) scores 8.2, the exact value of the call", pr((i) => pts("Parker Washington")[i] >= 8.2)],
          ["All six of them score 10. The gym is packed", pr((i) => ["Christian McCaffrey", "Brock Purdy", "Trey McBride", "George Kittle", "Derrick Henry", "Parker Washington"].every((n) => pts(n)[i] >= 10))],
        ],
        "Your New Year's Schedule": [
          ["New Year's Eve: Evan McPherson kicks Rohan off with 10", pr((i) => pts("Evan McPherson")[i] >= 10)],
          ["New Year's Eve: Perine scores 10 for Chris before midnight", pr((i) => pts("Samaje Perine")[i] >= 10)],
          ["Saturday: Trevor Lawrence gives the house 20", pr((i) => pts("Trevor Lawrence")[i] >= 20)],
          ["Sunday: Josh Allen scores 30 for Rohan", pr((i) => pts("Josh Allen")[i] >= 30)],
          ["Sunday: James Cook, on Allen's own team, outscores him for the house", pr((i) => pts("James Cook III")[i] > pts("Josh Allen")[i])],
          ["Sunday: the 49ers defence and McCaffrey give the house 40", pr((i) => pts("San Francisco 49ers")[i] + pts("Christian McCaffrey")[i] >= 40)],
        ],
      },
    });
  },

  loog() {
    const f = field({ league: "loog", ...INPUTS });
    const { pts, pr, score: s } = f;
    const STEP = 2, SNOW = 6, JAH = 7, TPOSE = 8;
    const gap = (a, b, i) => s[a][i] - s[b][i];
    print({
      id: "loog", worst: f.worst, script: SCRIPT,
      sections: {
        "Championship Lines": [
          ["Decided by 5 or fewer", pr((i) => Math.abs(gap(JAH, TPOSE, i)) <= 5)],
          ["Jahmyracle on Ice wins by 20 or more", pr((i) => gap(JAH, TPOSE, i) >= 20)],
          ["Jahmyracle on Ice scores 150", pr((i) => s[JAH][i] >= 150)],
          ["T-Posers score 150", pr((i) => s[TPOSE][i] >= 150)],
          ["Jahmyr Gibbs is the highest-scoring starter in the final", pr((i) => f.of(JAH).concat(f.of(TPOSE)).every((n) => n === "Jahmyr Gibbs" || pts(n)[i] < pts("Jahmyr Gibbs")[i]))],
          ["Dak Prescott outscores Jared Goff", pr((i) => pts("Dak Prescott")[i] > pts("Jared Goff")[i])],
        ],
        "New Year's Eve": [
          ["Tee Higgins and the Bengals defence give T-Posers 25 on New Year's Eve", pr((i) => pts("Tee Higgins")[i] + pts("Cincinnati Bengals")[i] >= 25)],
          ["Samaje Perine gives ❄️ 10", pr((i) => pts("Samaje Perine")[i] >= 10)],
          ["The third-place game is decided by 5 or fewer", pr((i) => Math.abs(gap(STEP, SNOW, i)) <= 5)],
        ],
      },
    });
  },
};

for (const id of only ? [only] : Object.keys(RUN)) RUN[id]();
