// How long Europe PMC takes to return a paper's full text, from wherever this runs (the page's live check asks the same URL).
// Run: node likeher/eval/epmc_timing.mjs <where> [concurrency]  -> likeher/eval/epmc_timing/<where>.json
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const where = process.argv[2] || "here"; const conc = +(process.argv[3] || 6); const LIMIT_MS = 60000;
const saved = JSON.parse(readFileSync(new URL("../site/data/epmc-saved.json", import.meta.url)));
const ids = Object.keys(saved.papers).sort();
const out = []; let next = 0;
async function one(id) {
  const t0 = performance.now(); const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), LIMIT_MS);
  try { const r = await fetch("https://www.ebi.ac.uk/europepmc/webservices/rest/" + id + "/fullTextXML", { signal: ac.signal }); const body = await r.text(); return { id, status: r.status, ms: Math.round(performance.now() - t0), bytes: body.length }; }
  catch (e) { return { id, status: 0, ms: Math.round(performance.now() - t0), error: ac.signal.aborted ? "no answer in " + LIMIT_MS / 1000 + " s" : String(e.message || e) }; }
  finally { clearTimeout(tm); }
}
await Promise.all(Array.from({ length: conc }, async () => { while (next < ids.length) out.push(await one(ids[next++])); }));
const ok = out.filter((x) => x.status === 200).map((x) => x.ms).sort((a, b) => a - b);
const q = (p) => ok.length ? ok[Math.min(ok.length - 1, Math.floor(p * ok.length))] : null;
const summary = { where, at: new Date().toISOString(), papers: ids.length, answered_200: ok.length, no_answer_or_error: ids.length - ok.length, min_ms: ok[0] ?? null, p50_ms: q(0.5), p90_ms: q(0.9), max_ms: ok.at(-1) ?? null, limit_ms: LIMIT_MS, concurrency: conc };
mkdirSync(new URL("./epmc_timing/", import.meta.url), { recursive: true });
writeFileSync(new URL("./epmc_timing/" + where + ".json", import.meta.url), JSON.stringify({ summary, results: out.sort((a, b) => a.id.localeCompare(b.id)) }, null, 1) + "\n");
console.log(JSON.stringify(summary));
