// Unit tests for the retraction gate's pure parts (site/retraction.js): what an answer from CiteGuard Desk's audit_doi
// (another team's agent) means for a paper rule, the card's words, what the chat agent gets, and the catalog's DOIs.
// Run: node --test likeher/test/retraction.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mapAudit, retractionLine, retractionForChat, cleanDoi, doiOf, RETRACTION_TIMEOUT_MS } from "../site/retraction.js";
import { checkRule, evaluate } from "../site/eligibility.js";
import { CORE } from "../site/consent.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
// Shapes as CiteGuard Desk's bridge answered them on 17.12.2026 (third-party-agents.md, candidate 2).
const CLEAN = { ok: true, paper: { title: "Association of Different Estimates of Renal Function With Cardiovascular Mortality and Bleeding in Atrial Fibrillation", isRetracted: false, crossrefRetractionNotice: false, referencesScanned: 15, retractedReferences: [], verdict: "VERIFIED_CLEAN", sources: ["https://api.openalex.org/works/W3081539952", "https://api.crossref.org/works/10.1161/JAHA.120.017155"] } };
const WAKEFIELD = { ok: true, paper: { doi: "10.1016/S0140-6736(97)11096-0", title: "Ileal-lymphoid-nodular hyperplasia, non-specific colitis, and pervasive developmental disorder in children", isRetracted: true, verdict: "RETRACTED", severity: "critical", crossrefUpdates: [{ type: "retraction", doi: "10.1016/s0140-6736(10)60175-4" }] } };

test("clean: VERIFIED_CLEAN binds as before and the card names who checked it and how fast", () => {
  const c = mapAudit(CLEAN, { ms: 1270.4 });
  assert.equal(c.status, "clean"); assert.equal(c.verdict, "VERIFIED_CLEAN"); assert.equal(c.retracted, false); assert.equal(c.ms, 1270);
  assert.equal(retractionLine(c), "Not retracted: checked by CiteGuard Desk, another team's agent (OpenAlex + Crossref), 1270 ms");
  assert.deepEqual(retractionForChat(c), { by: c.by, verdict: "VERIFIED_CLEAN", ms: 1270 });
  assert.match(c.by, /CiteGuard Desk.*another team's agent/);
  // a retracted reference two hops away is not a retraction of the paper itself
  assert.equal(mapAudit({ ok: true, paper: { ...CLEAN.paper, verdict: "CONTAMINATED_2ND_HOP" } }).status, "clean");
  assert.equal(mapAudit({ ok: true, paper: { isRetracted: false } }).status, "clean");
});

test("retracted: the verdict, isRetracted or a Crossref notice each mark the paper retracted, and the notice is named", () => {
  const r = mapAudit(WAKEFIELD, { ms: 900 });
  assert.equal(r.status, "retracted"); assert.equal(r.retracted, true); assert.equal(r.notice, "10.1016/s0140-6736(10)60175-4");
  assert.equal(r.notice_url, "https://doi.org/10.1016/s0140-6736(10)60175-4");
  assert.match(retractionLine(r), /^Retracted, per CiteGuard Desk \(another team's agent, OpenAlex \+ Crossref\): retraction notice doi:10\.1016\/s0140-6736\(10\)60175-4\. Its rules are not used\.$/);
  assert.deepEqual(retractionForChat(r), { by: r.by, verdict: "RETRACTED", ms: 900, notice: "doi:10.1016/s0140-6736(10)60175-4", rule_used: false });
  assert.equal(mapAudit({ ok: true, paper: { isRetracted: true } }).status, "retracted");
  assert.equal(mapAudit({ ok: true, paper: { isRetracted: false, crossrefRetractionNotice: true, verdict: "VERIFIED_CLEAN" } }).status, "retracted");
  assert.equal(mapAudit({ ok: true, paper: { verdict: "retracted" } }).status, "retracted");
  assert.match(retractionLine(mapAudit({ ok: true, paper: { verdict: "RETRACTED" } })), /it named no notice/);
});

test("no answer: an error or the time limit leaves the rule binding and the card says the check did not happen", () => {
  const n = mapAudit(null, { ms: RETRACTION_TIMEOUT_MS, error: "no answer in 6 s" });
  assert.equal(n.status, "no-answer"); assert.equal(n.retracted, false);
  assert.equal(retractionLine(n), "Retraction check: CiteGuard Desk did not answer");
  assert.equal(retractionForChat(n).verdict, "no answer (not checked)");
  assert.equal(mapAudit(undefined).status, "no-answer");
  assert.equal(RETRACTION_TIMEOUT_MS, 6000);
});

test("malformed: an answer without a verdict is never read as clean or as retracted", () => {
  for (const bad of ["VERIFIED_CLEAN", 42, [], {}, { ok: true }, { ok: true, paper: {} }, { ok: true, paper: { verdict: 7 } }, { ok: false, reason: "DOI not found in OpenAlex" }, { ok: true, paper: "x" }]) {
    const m = mapAudit(bad);
    assert.equal(m.status, "malformed", JSON.stringify(bad)); assert.equal(m.retracted, false);
    assert.equal(retractionLine(m), "Retraction check: CiteGuard Desk gave no usable answer");
  }
  assert.match(mapAudit({ ok: false, reason: "DOI not found in OpenAlex" }).error, /not found/);
});

test("a rule from a retracted paper is not used: Unclear, naming the notice, never Kept out", () => {
  const rule = { id: "r", dim: "kidney", kind: "exclude", field: "crcl", op: "<", value: 30, quote: "creatinine clearance <30 mL/min", source: "paper", verified: true };
  const her = { crcl: 27 };
  assert.equal(checkRule(rule, her).verdict, "E");
  const gone = { ...rule, verified: false, retracted: { by: "CiteGuard Desk, another team's agent", notice: "10.1016/s0140-6736(10)60175-4" } };
  const r = checkRule(gone, her);
  assert.equal(r.verdict, "U"); assert.match(r.line, /retracted \(per CiteGuard Desk, another team's agent; retraction notice doi:10\.1016\/s0140-6736\(10\)60175-4\), so this rule is not used/);
  assert.equal(evaluate([gone], her).verdict, "U");
});

test("DOIs: cleaned, found per paper, and present for every catalog paper a verified rule is quoted from", () => {
  assert.equal(cleanDoi("https://doi.org/10.1161/JAHA.120.017155"), "10.1161/jaha.120.017155");
  assert.equal(cleanDoi("doi: 10.1016/S0140-6736(97)11096-0"), "10.1016/s0140-6736(97)11096-0");
  assert.equal(cleanDoi("PMC7726979"), ""); assert.equal(cleanDoi(null), "");
  assert.equal(retractionLine({ status: "no-doi" }), "No DOI on file for this paper, so it was not checked for retraction");
  assert.equal(retractionLine({ status: "not-asked" }), ""); assert.equal(retractionForChat({ status: "not-asked" }), null);
  const dir = path.join(HERE, "../site/data/trials");
  let sources = 0, withDoi = 0; const missing = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const t = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    for (const id of new Set((t.rules || []).filter((r) => r.source === "paper" && r.verified === true).map((r) => r.pmcid))) {
      sources++; if (doiOf(t, id)) withDoi++; else missing.push(t.nct + "/" + id);
    }
  }
  assert.ok(sources >= 25, "paper sources: " + sources);
  assert.deepEqual(missing, []);
  assert.equal(withDoi, sources);
});

test("consent card: CiteGuard Desk is named with plain words, and only the DOI is sent", () => {
  const c = CORE.find((x) => x.host === "citeguard-desk.netlify.app");
  assert.ok(c);
  assert.equal(c.purpose, "another team's agent: checks each paper was not retracted, by its DOI (only the DOI is sent)");
});
