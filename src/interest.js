// THE INTEREST (DESIGN.md §6.2). Fourth place in Nick's is playing for the
// interest the pot has earned sitting in a savings account, and that number goes
// up every day. It is computed HERE, in the browser, and not in the builder:
// reading a clock at build time would make every rebuild differ and break the
// frozen-sheet guard. Reading it at render time is what makes it tick.
//
// The vault is a ledger, not a lump sum: deposits land on their own dates and the
// bank credits interest once a month. Every credit on a statement is taken as the
// bank's word through that date; only the stretch after the last statement is
// estimated, compounding daily at `apy` on the balance the bank actually holds.
//
//   estimate = balance × ((1 + apy)^(days / 365) − 1)

const DAY = 86400000;
const at = (date) => Date.parse(`${date}T00:00:00Z`);

export function accruedInterest(hysa, now = Date.now()) {
  if (!hysa) return null;
  const opened = at(hysa.deposits[0].date);
  const payout = at(hysa.payout);
  const interestAt = (until) => {
    const credits = hysa.credits.filter((c) => at(c.date) <= until);
    const credited = credits.reduce((sum, c) => sum + c.amount, 0);
    const lastStatement = credits.length ? at(credits[credits.length - 1].date) : opened;
    // Walk from the last statement to `until`, adding any deposit as it lands.
    let balance = credited + hysa.deposits.filter((d) => at(d.date) <= lastStatement).reduce((s, d) => s + d.amount, 0);
    let from = lastStatement;
    let estimated = 0;
    const later = hysa.deposits.filter((d) => at(d.date) > lastStatement && at(d.date) <= until);
    for (const step of [...later.map((d) => ({ when: at(d.date), amount: d.amount })), { when: until, amount: 0 }]) {
      const earned = balance * ((1 + hysa.apy) ** ((step.when - from) / DAY / 365) - 1);
      estimated += earned;
      balance += earned + step.amount;
      from = step.when;
    }
    return { credited, estimated };
  };
  const clock = Math.max(opened, Math.min(now, payout));
  const current = interestAt(clock);
  const final = interestAt(payout);
  return {
    now: current.credited + current.estimated,
    credited: current.credited,
    atPayout: final.credited + final.estimated,
    days: Math.floor((clock - opened) / DAY),
    totalDays: Math.round((payout - opened) / DAY),
    apy: hysa.apy,
    principal: hysa.deposits.reduce((sum, d) => sum + d.amount, 0),
    settled: now >= payout,
  };
}

export const money = (amount) =>
  amount.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
