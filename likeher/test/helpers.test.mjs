// Unit tests for the page's helpers: stroke vs mini-stroke (TIA) rules, pronouns, the chat filter's chips, bridge URLs.
// Run: node --test likeher/test/helpers.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRule, coversTia, forPerson } from "../site/eligibility.js";
import { filterChat, removedKind } from "../site/chat-filter.js";
import { bridgeUrl } from "../site/live-sources.js";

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

test("bridge URL is the paper site's canonical lowercase path (no redirect)", () => {
  assert.equal(bridgeUrl("https://ask-the-source-papers.netlify.app/lh/PMC7726979/"), "https://ask-the-source-papers.netlify.app/lh/pmc7726979/bridge/action-bridge");
});
