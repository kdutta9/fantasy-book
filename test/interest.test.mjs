import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { accruedInterest } from "../src/interest.js";

const { hysa } = JSON.parse(readFileSync("config/leagues/nicks.json", "utf8")).stakes;
const on = (date) => Date.parse(`${date}T00:00:00Z`);

// The panel must agree with the bank on every statement date it has a statement for.
test("THE INTEREST matches the SoFi statement on each credit date", () => {
  let running = 0;
  for (const credit of hysa.credits) {
    running += credit.amount;
    assert.equal(accruedInterest(hysa, on(credit.date)).now.toFixed(2), running.toFixed(2), credit.date);
  }
});

test("THE INTEREST is zero before the first deposit and only grows", () => {
  assert.equal(accruedInterest(hysa, on("2026-09-01")).now, 0);
  let last = 0;
  for (let t = on("2026-09-15"); t <= on(hysa.payout); t += 86400000) {
    const now = accruedInterest(hysa, t).now;
    assert.ok(now >= last - 1e-9, new Date(t).toISOString());
    last = now;
  }
});
