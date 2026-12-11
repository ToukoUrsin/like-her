import { SEARCH_URL, rankTrials } from "../../pipeline/trial_rank.mjs";
const DRUGS = ["sotagliflozin","mavacamten","tafamidis","omecamtiv mecarbil","aficamten","obicetrapib","sotatercept","aprocitentan","asundexian","baxdrostat"];
const ORIGIN = "https://hk-cognizant-agenticweb.fly.dev";
const out = [];
for (const d of DRUGS) {
  const s = await (await fetch(SEARCH_URL(d))).json();
  const ranked = rankTrials(s.studies || []);
  const top = ranked.kept.slice(0, 2);
  const dropped_ext = ranked.dropped.length;
  for (const t of top) {
    const nct = t.nct || t.id || (t.protocolSection && t.protocolSection.identificationModule.nctId);
    const t0 = Date.now();
    const r = await fetch(ORIGIN + "/lh/api/read-rules", { method: "POST", headers: { "Content-Type": "application/json", Origin: ORIGIN }, body: JSON.stringify({ nct }) });
    const ms = Date.now() - t0; let j = {}; try { j = await r.json(); } catch (e) { j = { error: "bad json" }; }
    const c = j.counts || {};
    out.push({ drug: d, nct, dropped_as_extension_etc: dropped_ext, title: t.acronym || t.title || "", http: r.status, ms, cached: !!j.cached, partial: j.partial,
      exclusions_total: c.exclusions_total, exclusions_checkable: c.exclusions_checkable, inclusions_total: c.inclusions_total, items_unanswered: c.items_unanswered,
      rules: (j.rules || []).length, rules_verified: c.rules_verified, rules_whole_item: (j.rules || []).filter(x => x.whole_item).length, error: j.error || null });
    console.log(JSON.stringify(out[out.length - 1]));
  }
}
const sum = { trials: out.length, ok: out.filter(o => o.http === 200).length, partial_true: out.filter(o => o.partial === true).length,
  rules: out.reduce((a, o) => a + (o.rules || 0), 0), rules_verified: out.reduce((a, o) => a + (o.rules_verified || 0), 0),
  exclusion_items: out.reduce((a, o) => a + (o.exclusions_total || 0), 0), exclusion_items_checkable: out.reduce((a, o) => a + (o.exclusions_checkable || 0), 0) };
console.log("SUMMARY " + JSON.stringify(sum));
(await import("node:fs")).writeFileSync("reader_live.json", JSON.stringify({ measured_at: new Date().toISOString(), endpoint: ORIGIN + "/lh/api/read-rules", summary: sum, trials: out }, null, 1));
