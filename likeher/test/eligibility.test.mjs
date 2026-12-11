// Unit tests for the rule engine on real cases: the seed's four atrial-fibrillation trials (rules and quotes from the
// registry and the trials' open papers, verified word for word) against the three synthetic older patients of the
// baseline test, with the labels its gold file gives (likeher/eval/baseline/gold.json, read from registry + open paper text).
// Run: node --test likeher/test/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluate, checkRule, quoteIn, cockcroftGault, entryReasonsMet } from "../site/eligibility.js";

const SEED = path.join(path.dirname(fileURLToPath(import.meta.url)), "../site/seed/trials");
const trial = (nct) => JSON.parse(fs.readFileSync(path.join(SEED, nct + ".json"), "utf8"));

// baseline profiles.json, mapped to the panel's fields
const P1 = { age: 82, sex: "female", crcl: 32, egfr: 45, creatinine: 1.2, meds: ["warfarin"], conditions: ["af"] };
const P2 = { age: 86, sex: "male", crcl: 23, egfr: 28, creatinine: 2.2, meds: [], conditions: ["af"] };
const P3 = { age: 78, sex: "female", crcl: 51, egfr: 58, creatinine: 1.0, meds: ["aspirin", "p2y12", "dual_antiplatelet"], conditions: ["recent_acs"] };
// The hero: 82-year-old woman on warfarin for AF, kidney clearance 27 mL/min.
const HER = { age: 82, sex: "female", crcl: 27, egfr: 34, creatinine: 1.4, meds: ["warfarin"], conditions: ["af"] };

// gold.json labels (E = the published criteria would have excluded this patient, N = not excluded)
const GOLD = {
  NCT00412984: { P1: "N", P2: "E", P3: "E" }, // ARISTOTLE
  NCT00403767: { P1: "N", P2: "E", P3: "N" }, // ROCKET AF
  NCT00262600: { P1: "N", P2: "E", P3: "N" }, // RE-LY
  NCT00781391: { P1: "N", P2: "E", P3: "E" }, // ENGAGE AF-TIMI 48
};
const PATIENTS = { P1, P2, P3 };

for (const [nct, labels] of Object.entries(GOLD)) {
  for (const [pid, want] of Object.entries(labels)) {
    test(nct + " " + pid + " matches gold " + want, () => {
      const t = trial(nct);
      assert.equal(evaluate(t.rules, PATIENTS[pid]).verdict, want);
    });
  }
}

test("every seed quote is verified and found in its source", () => {
  for (const nct of Object.keys(GOLD)) {
    const t = trial(nct);
    for (const r of t.rules) {
      assert.equal(r.verified, true, r.quote);
      if (r.source === "registry") assert.ok(quoteIn(r.quote, t.eligibility_text), r.quote);
      else assert.ok(quoteIn(r.quote, r.context), r.quote);
    }
  }
});

test("hero: registry alone lets her into ENGAGE; the paper's kidney rule keeps her out", () => {
  const t = trial("NCT00781391");
  const reg = t.rules.filter((r) => r.source === "registry");
  assert.equal(evaluate(reg, HER).verdict, "N");
  const all = evaluate(t.rules, HER);
  assert.equal(all.verdict, "E");
  assert.equal(all.deciding[0].dim, "kidney");
  assert.equal(all.deciding[0].line, "Her kidneys (creatinine clearance): 27; this trial took no one under 30.");
});

test("hero: ARISTOTLE (no one under 25) lets her in; RE-LY (30 or under) keeps her out from the registry", () => {
  assert.equal(evaluate(trial("NCT00412984").rules, HER).verdict, "N");
  const relyReg = trial("NCT00262600").rules.filter((r) => r.source === "registry");
  assert.equal(evaluate(relyReg, HER).verdict, "E");
});

test("an unverified quote gives Unclear, never a verdict", () => {
  const r = { id: "x", dim: "kidney", kind: "exclude", field: "crcl", op: "<", value: 30, quote: "q", verified: false };
  assert.equal(checkRule(r, HER).verdict, "U");
  assert.equal(evaluate([r], HER).verdict, "U");
});

test("a missing patient value gives Unclear", () => {
  const r = { id: "x", dim: "kidney", kind: "exclude", field: "crcl", op: "<", value: 30, quote: "q", verified: true };
  assert.equal(checkRule(r, { age: 80 }).verdict, "U");
});

test("an exclusion beats an unclear rule", () => {
  const a = { id: "a", kind: "exclude", field: "crcl", op: "<", value: 30, quote: "q", verified: true };
  const b = { id: "b", kind: "exclude", field: "egfr", op: "<", value: 15, quote: "q", verified: false };
  assert.equal(evaluate([a, b], HER).verdict, "E");
});

test("include rules: an age floor keeps out only the too young", () => {
  const r = { id: "a", kind: "include", field: "age", op: ">=", value: 21, quote: "q", verified: true };
  assert.equal(checkRule(r, { age: 82 }).verdict, "N");
  assert.equal(checkRule(r, { age: 19 }).verdict, "E");
  const cap = { id: "b", kind: "include", field: "age", op: "<=", value: 75, quote: "q", verified: true };
  assert.equal(checkRule(cap, { age: 82 }).verdict, "E");
});

test("quote check survives registry escapes and unicode dashes", () => {
  assert.ok(quoteIn("creatinine clearance <=30 mL/min", "Severe renal impairment (estimated creatinine clearance \\<=30 mL/min)"));
  assert.ok(quoteIn("Cockroft-Gault", "by Cockroft\u2010Gault"));
  assert.ok(!quoteIn("creatinine clearance <25", "creatinine clearance <30"));
});

test("Cockcroft-Gault helper", () => {
  assert.equal(cockcroftGault({ age: 82, weight: 56, creatinine: 1.4, sex: "female" }), 27.4);
});

// ---------- the full catalog (likeher/site/data, written by the data builder's pipeline) ----------
const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), "../site/data");
const dataTrial = (nct) => JSON.parse(fs.readFileSync(path.join(DATA, "trials", nct + ".json"), "utf8"));
const allData = () => fs.readdirSync(path.join(DATA, "trials")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(DATA, "trials", f), "utf8")));

test("catalog: the hero is reproducible from data/ (same verdicts as the recorded seed)", () => {
  const want = { NCT00412984: "N", NCT00403767: "E", NCT00262600: "E", NCT00781391: "E" };
  for (const [nct, v] of Object.entries(want)) assert.equal(evaluate(dataTrial(nct).rules, HER).verdict, v, nct);
  // ENGAGE: green from the registry, red only after the hop to its paper; RE-LY red from the registry alone.
  const eng = dataTrial("NCT00781391");
  assert.equal(evaluate(eng.rules.filter((r) => r.source === "registry"), HER).verdict, "N");
  assert.equal(evaluate(eng.rules, HER).deciding[0].line, "Her kidneys (creatinine clearance): 27; this trial took no one under 30.");
  assert.equal(evaluate(dataTrial("NCT00262600").rules.filter((r) => r.source === "registry"), HER).verdict, "E");
});

// One known, documented disagreement with the unchanged gold (numbers.json gold_notes): ROCKET AF patient 3 (aspirin plus
// clopidogrel). Gold says let in because the open texts it used were silent on antiplatelets; an open paper found later
// (PMC4265383) says ROCKET AF excluded "concurrent antithrombotic drugs other than aspirin", so the catalog says kept out.
const GOLD_DISAGREE = { "NCT00403767 P3": "E" };
test("catalog: the 12 baseline gold cases hold on data/ too (1 documented disagreement, counted as a false alarm)", () => {
  for (const [nct, labels] of Object.entries(GOLD)) for (const [pid, want] of Object.entries(labels)) {
    const key = nct + " " + pid;
    assert.equal(evaluate(dataTrial(nct).rules, PATIENTS[pid]).verdict, GOLD_DISAGREE[key] || want, key);
  }
});

test("catalog: every rule's field is one the engine reads (none falls to 'not checked by code')", () => {
  for (const t of allData()) for (const r of t.rules) {
    const out = checkRule({ ...r, verified: true }, HER);
    assert.notEqual(out.line, "This kind of rule is not checked by code.", t.nct + " " + r.field);
    assert.ok(["E", "N", "U"].includes(out.verdict));
  }
});

test("catalog: an empty patient gets no green and no red, only Unclear", () => {
  for (const t of allData()) {
    const ev = evaluate(t.rules, {});
    if (t.rules.length) assert.equal(ev.verdict, "U", t.nct);
  }
});

test("list values: meds has [warfarin, doac] means has any of them", () => {
  const r = { id: "x", kind: "exclude", field: "meds", op: "has", value: ["warfarin", "doac"], quote: "q", verified: true };
  assert.equal(checkRule(r, { meds: ["doac"] }).verdict, "E");
  assert.equal(checkRule(r, { meds: ["warfarin", "aspirin"] }).verdict, "E");
  assert.equal(checkRule(r, { meds: ["aspirin"] }).verdict, "N");
  assert.equal(checkRule(r, {}).verdict, "U");
  assert.match(checkRule(r, { meds: [] }).line, /warfarin or a newer blood thinner/);
  const inc = { ...r, kind: "include" };
  assert.equal(checkRule(inc, { meds: ["aspirin"] }).verdict, "E");
});

test("fail-closed kidney_qualitative: Unclear when it could apply, Let in only when clearly not impaired, never Kept out", () => {
  const sev = { id: "k", kind: "exclude", field: "kidney_qualitative", op: "has", value: "severe", quote: "severe renal impairment", verified: true };
  assert.equal(checkRule(sev, { crcl: 27 }).verdict, "U");
  assert.equal(checkRule(sev, { crcl: 45, egfr: 28 }).verdict, "U"); // the lower of the two counts
  assert.equal(checkRule(sev, { crcl: 45 }).verdict, "N");
  assert.equal(checkRule(sev, {}).verdict, "U");
  const mod = { ...sev, value: "moderate" };
  assert.equal(checkRule(mod, { egfr: 45 }).verdict, "U");
  assert.equal(checkRule(mod, { egfr: 75 }).verdict, "N");
});

test("fail-closed anticoag / antiplatelet / event qualitative", () => {
  const ac = { id: "a", kind: "exclude", field: "anticoag_qualitative", op: "has", value: "any", quote: "q", verified: true };
  assert.equal(checkRule(ac, { meds: ["warfarin"] }).verdict, "U");
  assert.equal(checkRule(ac, { meds: ["aspirin"] }).verdict, "N");
  assert.equal(checkRule(ac, {}).verdict, "U");
  const ap = { ...ac, field: "antiplatelet_qualitative" };
  assert.equal(checkRule(ap, { meds: ["p2y12"] }).verdict, "U");
  assert.equal(checkRule(ap, { meds: ["warfarin"] }).verdict, "N");
  const ev = { id: "e", kind: "exclude", field: "event_qualitative", op: "has", value: "recent_stroke", within_days: 7, quote: "stroke within 7 days", verified: true };
  assert.equal(checkRule(ev, { conditions: ["recent_stroke"] }).verdict, "U");
  assert.equal(checkRule(ev, { conditions: ["af"] }).verdict, "N");
  assert.equal(checkRule(ev, {}).verdict, "U");
  assert.match(checkRule(ev, { conditions: [] }).line, /stroke in the last 7 days/);
  // An unverified quote still wins: Unclear.
  assert.equal(checkRule({ ...ev, verified: false }, { conditions: ["af"] }).verdict, "U");
});

// plain words and time-limited events
const R0 = { id: "x", dim: "other", verified: true, quote: "q", source: "registry" };
test("sex rule reads as plain words, and the line follows the person entered", () => {
  const r = { ...R0, dim: "other", kind: "include", field: "sex", op: "has", value: "female" };
  assert.equal(checkRule(r, { sex: "female" }).line, "She is a woman; this trial took only women.");
  const m = checkRule(r, { sex: "male" });
  assert.equal(m.verdict, "E"); assert.equal(m.line, "He is a man; this trial took only women.");
});
test("heart attack: days ago decide a time-limited rule; ticked without a date is Unclear; not ticked is Let in", () => {
  const r = { ...R0, kind: "exclude", field: "conditions", op: "has", value: "recent_acs", within_days: 90 };
  assert.equal(checkRule(r, { conditions: ["recent_acs"], acs_days: 70 }).verdict, "E");
  assert.equal(checkRule(r, { conditions: ["recent_acs"], acs_days: 120 }).verdict, "N");
  assert.equal(checkRule(r, { conditions: ["recent_acs"] }).verdict, "U");
  assert.equal(checkRule(r, { conditions: [] }).verdict, "N");
  assert.equal(checkRule(r, {}).verdict, "U");
  const q = { ...r, field: "event_qualitative" };
  assert.equal(checkRule(q, { conditions: ["recent_acs"], acs_days: 70 }).verdict, "E");
  assert.equal(checkRule({ ...q, within_days: undefined }, { conditions: ["recent_acs"], acs_days: 70 }).verdict, "U");
});
test("end-stage kidney disease means under 15 or dialysis", () => {
  const r = { ...R0, dim: "kidney", kind: "exclude", field: "kidney_qualitative", op: "has", value: "severe", quote: "end-stage renal disease (ESRD)" };
  assert.equal(checkRule(r, { crcl: 23, egfr: 28, conditions: [] }).verdict, "N");
  assert.equal(checkRule(r, { crcl: 12, conditions: [] }).verdict, "U");
  assert.equal(checkRule(r, { crcl: 40, conditions: ["dialysis"] }).verdict, "U");
});
test("entry rule: a listed reason is met only by a value she has entered, inside its range", () => {
  const m = { plain: "took people 80 or older …", checks: [{ field: "crcl", min: 15, max: 30, unit: "mL/min", quote: "low creatinine clearance (15-30 mL per minute)" }] };
  assert.deepEqual(entryReasonsMet(m, { crcl: 27, sex: "female" }), ["Her creatinine clearance 27 is in 15–30, one of its listed entry reasons."]);
  assert.deepEqual(entryReasonsMet(m, { crcl: 27, sex: "male" }), ["His creatinine clearance 27 is in 15–30, one of its listed entry reasons."]);
  assert.deepEqual(entryReasonsMet(m, { crcl: 15 }).length, 1);
  assert.deepEqual(entryReasonsMet(m, { crcl: 31 }), []);
  assert.deepEqual(entryReasonsMet(m, { crcl: null, egfr: 27 }), []);
  assert.deepEqual(entryReasonsMet(m, {}), []);
  assert.deepEqual(entryReasonsMet({ plain: "x" }, { crcl: 27 }), []);
  assert.deepEqual(entryReasonsMet("a string rule", { crcl: 27 }), []);
});

// Whole-clause cases (likeher/test/clause_cases.json, from the clause audit): rule.when, rule.qualifier and rule.allowance
// on the catalog's own trial files. A rule with a qualifier never gives a sure "kept out"; a rule for one sex only gives
// "unclear" when sex is not given and "not kept out" for the other sex.
const TRIALS = path.join(path.dirname(fileURLToPath(import.meta.url)), "../site/data/trials");
const CLAUSES = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "clause_cases.json"), "utf8"));
for (const c of CLAUSES) test("clause: " + c.name, () => {
  const t = JSON.parse(fs.readFileSync(path.join(TRIALS, c.nct + ".json"), "utf8"));
  const res = t.rules.map((r) => checkRule(r, c.patient));
  const v = res.some((x) => x.verdict === "E") ? "E" : res.some((x) => x.verdict === "U") ? "U" : "N";
  if (c.expect.verdict) assert.equal(v, c.expect.verdict);
  for (const [id, want] of Object.entries(c.expect.rules || {})) assert.equal(res.find((x) => x.id === id)?.verdict, want, id);
  for (const id of c.expect.absent || []) assert.ok(!t.rules.some((r) => r.id === id), id + " still present");
});
test("rule.when: sex not given gives unclear, the other sex gives not kept out", () => {
  const r = { id: "x", kind: "include", dim: "age", field: "age", op: ">=", value: 60, when: { field: "sex", value: "female" }, plain: "took only women aged 60 or older", quote: "women 60 years or older", verified: true };
  assert.equal(checkRule(r, { age: 50 }).verdict, "U");
  assert.equal(checkRule(r, { age: 50, sex: "male" }).verdict, "N");
  assert.equal(checkRule(r, { age: 50, sex: "female" }).verdict, "E");
  assert.equal(checkRule(r, { age: 70, sex: "female" }).verdict, "N");
});
test("rule.qualifier: a would-be exclusion becomes unclear with the plain line", () => {
  const r = { id: "q", kind: "exclude", dim: "event", field: "conditions", op: "has", value: "recent_stroke", qualifier: "severe, disabling", plain: "kept out people with a severe, disabling stroke", quote: "Severe disabling stroke", verified: true };
  const got = checkRule(r, { conditions: ["recent_stroke"] });
  assert.equal(got.verdict, "U");
  assert.match(JSON.stringify(got), /Her doctor can tell/);
  assert.equal(checkRule(r, { conditions: [] }).verdict, "N");
});
