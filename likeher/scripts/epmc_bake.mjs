// Europe PMC's own copy of every paper quoted on a card, fetched when the site is built (Dockerfile) and saved:
//  - likeher/site/data/epmc-saved.json: per paper, when it was fetched and, per quote, whether it was found word for word;
//  - with --xml-dir DIR: the fullTextXML itself (DIR/<PMCID>.xml, not committed), which the same-origin relay serves when
//    Europe PMC does not answer, so a restart never leaves the relay empty.
// A paper Europe PMC does not answer for keeps its previous entry (or the catalog's rule.europepmc check, with its date).
// Usage: node likeher/scripts/epmc_bake.mjs [--xml-dir likeher/site/epmc-saved] [--budget SECONDS] [--only PMC1,PMC2]
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { quoteIn } from "../site/eligibility.js";
import { epmcPlain, epmcUrl } from "../site/epmc.js";

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, "..", "site");
const out = join(site, "data", "epmc-saved.json");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const xmlDir = arg("--xml-dir", "");
const budget = Number(arg("--budget", "240")) * 1000;
const only = (arg("--only", "") || "").split(",").filter(Boolean);
const pmcOf = (r) => r?.pmcid || (String(r?.source_url || "").match(/PMC\d+/) || [""])[0];

// The quotes the page checks (app.js paperQuotes): paper rules, and a verified age result from a paper.
const quotes = new Map(); // pmcid -> [{key, quote, saved}]
for (const f of readdirSync(join(site, "data", "trials")).filter((x) => x.endsWith(".json"))) {
  const t = JSON.parse(readFileSync(join(site, "data", "trials", f), "utf8"));
  const add = (id, pmcid, quote, rule) => { if (!pmcid || !quote) return; if (!quotes.has(pmcid)) quotes.set(pmcid, []); quotes.get(pmcid).push({ key: t.nct + "/" + id, quote, saved: rule?.europepmc || null }); };
  for (const r of t.rules || []) if (r.source === "paper") add(r.id, pmcOf(r), r.quote, r);
  if (t.age_result?.verified && t.age_result.pmcid) add("age_result", t.age_result.pmcid, t.age_result.quote, t.age_result);
}
const prev = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : { papers: {} };
const t0 = Date.now();
async function fetchOne(pmcid) {
  const left = budget - (Date.now() - t0); if (left < 5000) throw new Error("build time budget used");
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), Math.min(left, 90000));
  try {
    const r = await fetch(epmcUrl(pmcid), { signal: ctl.signal, headers: { "user-agent": "like-her-site-build" } });
    if (r.status === 404) return { status: "no-text" };
    if (!r.ok) throw new Error("HTTP " + r.status);
    return { status: "ok", xml: await r.text() };
  } finally { clearTimeout(timer); }
}
const papers = {};
let fetched = 0, kept = 0;
const ids = [...quotes.keys()].sort();
let next = 0;
async function worker() {
  while (next < ids.length) {
    const id = ids[next++]; const qs = quotes.get(id);
    if (only.length && !only.includes(id)) { if (prev.papers[id]) { papers[id] = prev.papers[id]; kept++; } continue; }
    try {
      const r = await fetchOne(id);
      if (r.status === "no-text") { papers[id] = { pmcid: id, url: epmcUrl(id), fetched_at: new Date().toISOString(), status: "no-text", quotes: {} }; fetched++; continue; }
      const text = epmcPlain(r.xml);
      if (xmlDir) { mkdirSync(xmlDir, { recursive: true }); writeFileSync(join(xmlDir, id + ".xml"), r.xml); }
      papers[id] = { pmcid: id, url: epmcUrl(id), fetched_at: new Date().toISOString(), status: "ok", quotes: Object.fromEntries(qs.map((q) => [q.key, quoteIn(q.quote, text)])) };
      fetched++;
    } catch (e) {
      const p = prev.papers[id];
      if (p) { papers[id] = { ...p, last_error: String(e.message || e) }; kept++; continue; }
      // Nothing saved yet: the catalog's own check of each quote (from the data build), with its date.
      const sv = qs.map((q) => q.saved).filter((s) => s && typeof s.verified === "boolean" && !/did not return|time ?out|timed out|not checked/i.test(s.how || ""));
      if (sv.length) { papers[id] = { pmcid: id, url: epmcUrl(id), fetched_at: sv[0].checked_at || "", status: "ok", from: "catalog check", quotes: Object.fromEntries(qs.filter((q) => q.saved && typeof q.saved.verified === "boolean").map((q) => [q.key, q.saved.verified])) }; kept++; }
      else papers[id] = { pmcid: id, url: epmcUrl(id), fetched_at: "", tried_at: new Date().toISOString(), status: "not-fetched", last_error: String(e.message || e), quotes: {} };
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
const sorted = Object.fromEntries(Object.keys(papers).sort().map((k) => [k, papers[k]]));
writeFileSync(out, JSON.stringify({ about: "Europe PMC's own copy (fullTextXML) of each quoted paper, fetched when this site was built; per quote: found word for word (true) or not (false).", papers: sorted }, null, 1) + "\n");
const all = Object.values(sorted).flatMap((p) => Object.values(p.quotes));
console.log(JSON.stringify({ papers: ids.length, fetched_now: fetched, kept_from_before: kept, quotes: all.length, found: all.filter(Boolean).length, seconds: Math.round((Date.now() - t0) / 1000) }));
