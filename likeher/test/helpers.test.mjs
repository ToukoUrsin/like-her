// Unit tests for the page's helpers: stroke vs mini-stroke (TIA) rules, pronouns, the chat filter's chips, bridge URLs.
// Run: node --test likeher/test/helpers.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { checkRule, coversTia, forPerson } from "../site/eligibility.js";
import { filterChat, removedKind } from "../site/chat-filter.js";
import { bridgeUrl } from "../site/bridge-url.js";

const stroke = (quote) => ({ id: "s", kind: "exclude", dim: "event", field: "conditions", op: "has", value: "recent_stroke", within_days: 30, quote, verified: true });

test("a stroke rule does not apply to a mini-stroke (TIA) unless its words say so", () => {
  const onlyStroke = stroke("Stroke within 30 days before randomization");
  assert.equal(coversTia(onlyStroke), false);
  assert.equal(checkRule(onlyStroke, { conditions: ["recent_tia"], tia_days: 10 }).verdict, "N");
  const both = stroke("Stroke or TIA within 30 days");
  assert.equal(coversTia(both), true);
  assert.equal(checkRule(both, { conditions: ["recent_tia"], tia_days: 10 }).verdict, "E");
  assert.equal(checkRule(onlyStroke, { conditions: ["recent_stroke"], stroke_days: 10 }).verdict, "E");
});

test("forPerson: object 'him' vs possessive 'his'", () => {
  const he = { sex: "male" };
  assert.equal(forPerson("Nothing about her is sent", he), "Nothing about him is sent");
  assert.equal(forPerson("Questions for her doctor", he), "Questions for his doctor");
  assert.equal(forPerson("Questions for her doctor", { sex: "female" }), "Questions for her doctor");
});

test("forPerson: a sentence naming both words (her or him, she/he) stays as written", () => {
  const he = { sex: "male" };
  assert.equal(forPerson("The chat's AI model is told only which word to use, her or him.", he), "The chat's AI model is told only which word to use, her or him.");
  assert.equal(forPerson("say she or he, his/her", he), "say she or he, his/her");
  assert.equal(forPerson("Her details: her or him", he), "His details: her or him");
});

test("chat filter: removed words carry a kind; only medicines, conditions and numbers can be included", () => {
  const vocab = { medicines: ["apixaban", "warfarin"] };
  assert.equal(removedKind("apixaban", vocab), "medicine");
  assert.equal(removedKind("stroke", vocab), "condition");
  assert.equal(removedKind("82", vocab), "number");
  assert.equal(removedKind("Helsinki", vocab), "other");
  const text = "Mary from Helsinki is 82 and takes warfarin after a stroke";
  const def = filterChat(text, vocab);
  assert.doesNotMatch(def.text, /warfarin|Helsinki|Mary|82/);
  const inc = filterChat(text, { ...vocab, include: ["warfarin", "82", "Helsinki", "Mary"] });
  assert.match(inc.text, /warfarin/);
  assert.match(inc.text, /82/);
  assert.doesNotMatch(inc.text, /Helsinki|Mary/);
});

test("chat filter: common English words pass (SCOWL list); names, places, numbers, health and family words do not", () => {
  const { words, names } = JSON.parse(fs.readFileSync(new URL("../site/data/common-words.json", import.meta.url), "utf8"));
  const vocab = { drugs: ["rivaroxaban"], medicines: ["aspirin", "clopidogrel"], common: words, names };
  const q = filterChat("Did the rivaroxaban trial include people over 75, and what happened to them?", vocab);
  assert.equal(q.text, "Did the rivaroxaban trial include people over [removed], and what happened to them?");
  assert.deepEqual(q.removed_kinds, [{ word: "75", kind: "number" }]);
  assert.equal(filterChat("Did the rivaroxaban trial include people over 75?", { ...vocab, include: ["75"] }).text, "Did the rivaroxaban trial include people over 75?");
  const p = filterChat("My husband Pekka had a small stroke two months ago at Meilahti hospital and takes aspirin. Rose lives in Paris.", vocab);
  assert.doesNotMatch(p.text, /husband|Pekka|stroke|two|Meilahti|hospital|aspirin|Rose|Paris/);
  assert.match(p.text, /had a small \[removed\] months ago/);
  assert.equal(removedKind("hospital", vocab), "condition");
  assert.equal(removedKind("two", vocab), "number");
});

test("out-of-catalog: trials are grouped by the illness they studied, the best-ranked trial's illness first", async () => {
  const { rankTrials, groupByIndication } = await import("../pipeline/trial_rank.mjs");
  const st = (nct, title, conditions, n) => ({ hasResults: true, protocolSection: { identificationModule: { nctId: nct, briefTitle: title }, statusModule: { overallStatus: "COMPLETED" },
    designModule: { phases: ["PHASE3"], designInfo: { allocation: "RANDOMIZED" }, enrollmentInfo: { count: n } }, armsInterventionsModule: { armGroups: [{ type: "PLACEBO_COMPARATOR" }] }, conditionsModule: { conditions } } });
  const g = groupByIndication(rankTrials([
    st("NCT00409175", "Safety and Efficacy Study of Fx-1006A in Patients With Familial Amyloidosis", ["Familial Amyloid Polyneuropathy"], 128),
    st("NCT01994889", "Safety and Efficacy of Tafamidis in Patients With Transthyretin Cardiomyopathy", ["Transthyretin (TTR) Amyloid Cardiomyopathy"], 441),
    st("NCT00935012", "Safety And Efficacy Evaluation Of Fx-1006a In Patients With V122I Or Wild-Type TTR Amyloid Cardiomyopathy", ["ATTR-CM", "TTR-CM"], 35),
    st("NCT01435655", "The Effect Of Tafamidis For The Transthyretin Amyloid Polyneuropathy", ["Transthyretin Familial Amyloid Polyneuropathy"], 10),
  ]).kept, "tafamidis");
  assert.deepEqual(g.map((x) => [x.label, x.trials.map((t) => t.nct)]), [
    ["Transthyretin (TTR) Amyloid Cardiomyopathy", ["NCT01994889", "NCT00935012"]],
    ["Familial Amyloid Polyneuropathy", ["NCT00409175", "NCT01435655"]],
  ]);
});

test("bridge URL is the paper site's canonical lowercase path (no redirect)", () => {
  assert.equal(bridgeUrl("https://ask-the-source-papers.netlify.app/lh/PMC7726979/"), "https://ask-the-source-papers.netlify.app/lh/pmc7726979/bridge/action-bridge");
});
