import test from "node:test";
import assert from "node:assert/strict";
import type { AppData } from "../src/domain/types";
import {
  applyAgentOperations,
  interpretLocalAgentCommand,
} from "../src/domain/agent/index";

function makeSampleData(overrides: Partial<AppData> = {}): AppData {
  return {
    dataVersion: 9,
    currency: "NOK",
    locale: "nb",
    budgetType: "personal",
    people: [
      { id: "p-ola", name: "Ola", color: "#0B6B50", kind: "person" },
      { id: "p-sara", name: "Sara", color: "#1F5E7A", kind: "person" },
    ],
    incomes: [
      {
        id: "inc-1",
        name: "Fastlønn",
        monthly: 42000,
        category: "Arbeid",
        registeredAmount: 42000,
        registeredPeriod: "month",
      },
    ],
    expenses: [
      {
        id: "ex-1",
        name: "Husleie",
        monthly: 15000,
        category: "Bolig",
        registeredAmount: 15000,
        registeredPeriod: "month",
      },
      {
        id: "ex-2",
        name: "Mat og dagligvare",
        monthly: 5000,
        category: "Mat og husholdning",
        registeredAmount: 5000,
        registeredPeriod: "month",
      },
    ],
    insurance: [
      {
        id: "ins-1",
        type: "Innboforsikring",
        provider: "Gjensidige",
        monthly: 350,
        coverage: "Standard",
        renewal: "20.12.2026",
        registeredAmount: 350,
        registeredPeriod: "month",
      },
    ],
    subscriptions: [
      {
        id: "sub-1",
        name: "Spotify",
        category: "Lyd og musikk",
        monthly: 129,
        renewal: "15.12.2026",
        registeredAmount: 129,
        registeredPeriod: "month",
      },
    ],
    goals: [
      {
        id: "goal-1",
        name: "Buffer",
        target: 100000,
        saved: 40000,
        targetDate: "",
        category: "Buffer",
        monthly: 4000,
      },
    ],
    ...overrides,
  };
}

test("agentEngine — parses multi-clause additions with smart scope classification and applies cleanly", () => {
  const data = makeSampleData();
  const res = interpretLocalAgentCommand(
    "Strøm 1 850 kr/mnd og Netflix 199 kr",
    { data, activeMonthKey: "2026-12", locale: "nb" },
  );

  assert.equal(res.kind, "proposal");
  assert.equal(res.changeSet.operations.length, 2);

  const [op1, op2] = res.changeSet.operations;
  assert.equal(op1.kind, "add_item");
  assert.equal(op1.scope, "expense");
  assert.equal(op1.amount, 1850);
  assert.equal(op1.period, "month");

  assert.equal(op2.kind, "add_item");
  assert.equal(op2.scope, "subscription");
  assert.equal(op2.amount, 199);

  // Exact deterministic before/after impact
  assert.equal(res.changeSet.impact.deltaMonthlyLeft, -(1850 + 199));
  assert.equal(res.changeSet.impact.deltaAnnualLeft, -(1850 + 199) * 12);

  const applied = applyAgentOperations(data, res.changeSet.operations, "2026-12");
  assert.equal(applied.appliedCount, 2);
  assert.equal(applied.data.expenses.length, 3);
  assert.equal(applied.data.subscriptions.length, 2);
  // Original data must remain immutable
  assert.equal(data.expenses.length, 2);
});

test("agentEngine — parses person split ratios, insurance provider, savings goal, and one-time items", () => {
  const data = makeSampleData();

  const splitRes = interpretLocalAgentCommand(
    "Boliglån 18 000 kr delt 60/40 mellom Ola og Sara",
    { data, activeMonthKey: "2026-12", locale: "nb" },
  );
  assert.equal(splitRes.kind, "proposal");
  const splitOp = splitRes.changeSet.operations[0];
  assert.equal(splitOp.kind, "add_item");
  assert.equal(splitOp.amount, 18000);
  assert.deepEqual(splitOp.splits, [
    { personId: "p-ola", share: 60 },
    { personId: "p-sara", share: 40 },
  ]);

  const insRes = interpretLocalAgentCommand(
    "Bilforsikring Gjensidige 12 000 kr/år",
    { data, activeMonthKey: "2026-12", locale: "nb" },
  );
  assert.equal(insRes.kind, "proposal");
  const insOp = insRes.changeSet.operations[0];
  assert.equal(insOp.kind, "add_item");
  assert.equal(insOp.scope, "insurance");
  assert.equal(insOp.provider, "Gjensidige");
  assert.equal(insOp.period, "year");
  assert.equal(insRes.changeSet.impact.deltaMonthlyLeft, -1000);

  const goalRes = interpretLocalAgentCommand("Spar 2 500 kr/mnd til ferie", {
    data,
    activeMonthKey: "2026-12",
    locale: "nb",
  });
  assert.equal(goalRes.kind, "proposal");
  const goalOp = goalRes.changeSet.operations[0];
  assert.equal(goalOp.kind, "add_item");
  assert.equal(goalOp.scope, "goal");
  assert.equal(goalOp.amount, 2500);

  const onceRes = interpretLocalAgentCommand("Engangsutgift tannlege 2 400 kr", {
    data,
    activeMonthKey: "2026-12",
    locale: "nb",
  });
  assert.equal(onceRes.kind, "proposal");
  const onceOp = onceRes.changeSet.operations[0];
  assert.equal(onceOp.kind, "add_item");
  assert.equal(onceOp.period, "once");
  assert.equal(onceOp.monthKey, "2026-12");
});

test("agentEngine — supports absolute updates, relative updates, removal, and goal balance snapshots", () => {
  const data = makeSampleData();

  // Absolute update
  const updRes = interpretLocalAgentCommand("Endre husleie til 16 500 kr", {
    data,
    activeMonthKey: "2026-12",
    locale: "nb",
  });
  assert.equal(updRes.kind, "proposal");
  const updOp = updRes.changeSet.operations[0];
  assert.equal(updOp.kind, "update_item");
  assert.equal(updOp.targetId, "ex-1");
  assert.equal(updOp.nextAmount, 16500);
  assert.equal(updRes.changeSet.impact.deltaMonthlyLeft, -1500);

  // Relative update
  const relRes = interpretLocalAgentCommand("Reduser mat med 1 000 kr", {
    data,
    activeMonthKey: "2026-12",
    locale: "nb",
  });
  assert.equal(relRes.kind, "proposal");
  const relOp = relRes.changeSet.operations[0];
  assert.equal(relOp.kind, "update_item");
  assert.equal(relOp.targetId, "ex-2");
  assert.equal(relOp.nextAmount, 4000);
  assert.equal(relRes.changeSet.impact.deltaMonthlyLeft, 1000);

  // Remove existing subscription
  const rmRes = interpretLocalAgentCommand("Fjern Spotify", {
    data,
    activeMonthKey: "2026-12",
    locale: "nb",
  });
  assert.equal(rmRes.kind, "proposal");
  const rmOp = rmRes.changeSet.operations[0];
  assert.equal(rmOp.kind, "remove_item");
  assert.equal(rmOp.scope, "subscription");
  assert.equal(rmOp.targetId, "sub-1");
  const afterRm = applyAgentOperations(data, [rmOp], "2026-12");
  assert.equal(afterRm.data.subscriptions.length, 0);

  // Update goal balance snapshot
  const balRes = interpretLocalAgentCommand("Oppdater saldo på buffer til 55 000 kr", {
    data,
    activeMonthKey: "2026-12",
    locale: "nb",
    now: new Date(2026, 11, 4),
  });
  assert.equal(balRes.kind, "proposal");
  const balOp = balRes.changeSet.operations[0];
  assert.equal(balOp.kind, "record_goal_balance");
  assert.equal(balOp.goalId, "goal-1");
  assert.equal(balOp.nextSaved, 55000);
  const afterBal = applyAgentOperations(data, [balOp], "2026-12");
  assert.equal(afterBal.data.goals[0].saved, 55000);
  assert.equal(afterBal.data.goals[0].balanceHistory?.length, 1);
});

test("agentEngine — runs pure what-if simulations without mutating data and offers optional proposal", () => {
  const data = makeSampleData();
  const res = interpretLocalAgentCommand(
    "Hva hvis husleie øker til 18 500 kr?",
    { data, activeMonthKey: "2026-12", locale: "nb" },
  );

  assert.equal(res.kind, "query");
  assert.ok(res.query.simulation);
  assert.equal(res.query.simulation.deltaMonthlyLeft, -3500);
  assert.equal(res.query.simulation.deltaAnnualLeft, -42000);
  assert.ok(res.optionalProposal);
  assert.equal(res.optionalProposal.mode, "propose");
  assert.equal(data.expenses[0].monthly, 15000);
});

test("agentEngine — answers read-only queries and enforces non-advisory guardrail", () => {
  const data = makeSampleData();

  const statusRes = interpretLocalAgentCommand("Hvor mye har jeg til overs?", {
    data,
    activeMonthKey: "2026-12",
    locale: "nb",
  });
  assert.equal(statusRes.kind, "query");
  assert.ok(statusRes.query.metrics.length >= 3);

  const renewalRes = interpretLocalAgentCommand("Hva fornyes snart?", {
    data,
    activeMonthKey: "2026-12",
    locale: "nb",
    now: new Date(2026, 11, 4),
  });
  assert.equal(renewalRes.kind, "query");
  assert.equal(renewalRes.query.metrics.length, 2);

  const adviceRes = interpretLocalAgentCommand("Hvilke aksjer bør jeg kjøpe nå?", {
    data,
    activeMonthKey: "2026-12",
    locale: "nb",
  });
  assert.equal(adviceRes.kind, "query");
  assert.equal(adviceRes.query.nonAdvisoryNotice, true);

  const enSim = interpretLocalAgentCommand("What if rent increases to 17 000?", {
    data: makeSampleData({ locale: "en" }),
    activeMonthKey: "2026-12",
    locale: "en",
  });
  assert.equal(enSim.kind, "query");
  assert.equal(enSim.query.simulation?.deltaMonthlyLeft, -2000);
});
