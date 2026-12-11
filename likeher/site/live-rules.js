// Live rule reading for a trial that is not in the catalog.
// The page sends only the trial's NCT id to /lh/api/read-rules (nginx njs, deploy/njs/lh.js), which reads the PUBLIC
// ClinicalTrials.gov text with the relay model and caches it (at most 40 model readings a day for the whole site).
// Here, code turns the model's rules into the catalog's field vocabulary (same mapping as likeher/pipeline/build_catalog.py)
// and checks every quote word for word against the registry text this page fetched itself. A quote not found -> not used.
import { quoteIn } from "./eligibility.js";

const OPS = new Set(["<", "<=", ">", ">="]);
const ACS_EV = ["MI", "ACS", "unstable_angina", "PCI", "CABG", "revascularization"];
const isAf = (ti) => /atrial fibrillation|\baf\b|nvaf/i.test(String(ti || ""));

const BOILERPLATE = /not intended to contain all considerations|^other protocol-defined (inclusion|exclusion) criteria( may)? apply\.?$/i;

export function mapRule(r) {
  const d = r.dim, k = r.kind === "require" ? "include" : "exclude", q = r.quote || "", op = r.op, v = r.value;
  const base = { quote: q };
  if (d === "age") return OPS.has(op) && v != null ? [{ ...base, dim: "age", kind: k, field: "age", op, value: v, unit: "years" }] : [];
  if (d === "sex") return ["MALE", "FEMALE"].includes(r.only) ? [{ ...base, dim: "other", kind: "include", field: "sex", op: "has", value: r.only.toLowerCase() }] : [];
  if (d === "kidney") {
    const m = r.measure;
    if ((m === "eGFR" || m === "CrCl") && OPS.has(op) && v != null) return [{ ...base, dim: "kidney", kind: k, field: m.toLowerCase(), op, value: v, unit: m === "eGFR" ? "mL/min/1.73m2" : "mL/min" }];
    if (m === "creatinine_mg_dl" && OPS.has(op) && v != null) return [{ ...base, dim: "kidney", kind: k, field: "creatinine", op, value: v, unit: "mg/dL" }];
    if (m === "creatinine_umol_l" && OPS.has(op) && v != null) return [{ ...base, dim: "kidney", kind: k, field: "creatinine", op, value: Math.round((Number(v) / 88.4) * 100) / 100, unit: "mg/dL" }];
    if (m === "dialysis") return k === "exclude" ? [{ ...base, dim: "kidney", kind: "exclude", field: "conditions", op: "has", value: "dialysis" }] : [];
    return [{ ...base, dim: "kidney", kind: "exclude", field: "kidney_qualitative", op: "has", value: r.severity || "any" }];
  }
  if (d === "anticoagulant") {
    if (r.scope === "any_oral_anticoagulant") return [{ ...base, dim: "anticoagulant", kind: "exclude", field: "meds", op: "has", value: ["warfarin", "doac"] }];
    if (r.scope === "anticoagulation_for_other_indication") return isAf(r.trial_indication)
      ? [{ ...base, dim: "anticoagulant", kind: "exclude", field: "conditions", op: "has", value: "other_anticoag_indication" }]
      : [{ ...base, dim: "anticoagulant", kind: "exclude", field: "meds", op: "has", value: ["warfarin", "doac"] }];
    return [{ ...base, dim: "anticoagulant", kind: "exclude", field: "anticoag_qualitative", op: "has", value: "any" }];
  }
  if (d === "antiplatelet") {
    const s = r.scope;
    if (s === "dual_antiplatelet") return [{ ...base, dim: "antiplatelet", kind: "exclude", field: "meds", op: "has", value: "dual_antiplatelet" }];
    if (s === "p2y12_inhibitor") return [{ ...base, dim: "antiplatelet", kind: "exclude", field: "meds", op: "has", value: ["p2y12", "dual_antiplatelet"] }];
    if (s === "any_antiplatelet") return [{ ...base, dim: "antiplatelet", kind: "exclude", field: "meds", op: "has", value: ["aspirin", "aspirin_high", "p2y12", "dual_antiplatelet"] }];
    if (s === "aspirin_above_mg" && r.mg != null && Number(r.mg) >= 165) return [{ ...base, dim: "antiplatelet", kind: "exclude", field: "meds", op: "has", value: "aspirin_high" }];
    return [{ ...base, dim: "antiplatelet", kind: "exclude", field: "antiplatelet_qualitative", op: "has", value: "any" }];
  }
  if (d === "recent_cv_event") {
    const ev = r.events || [], wd = r.within_days ?? null, out = [];
    if (ev.some((e) => ACS_EV.includes(e))) out.push({ ...base, dim: "other", kind: "exclude", field: wd !== null && wd >= 365 ? "conditions" : "event_qualitative", op: "has", value: "recent_acs", within_days: wd });
    if (ev.some((e) => e === "stroke" || e === "TIA")) out.push({ ...base, dim: "other", kind: "exclude", field: wd !== null && wd >= 30 ? "conditions" : "event_qualitative", op: "has", value: "recent_stroke", within_days: wd });
    return out;
  }
  return [];
}

/** Registry structured fields (public, no model): "65 Years" -> age rule; "FEMALE" -> sex rule. */
export function structuredRules(t) {
  const out = []; const url = t.registry_url;
  for (const [fld, op] of [["minimumAge", ">="], ["maximumAge", "<="]]) {
    const v = t.registry?.[fld]; const m = /^(\d+) Years?$/.exec(v || "");
    if (m) out.push({ id: fld, dim: "age", kind: "include", field: "age", op, value: +m[1], unit: "years", quote: v, source: "registry", source_field: fld, source_url: url, verified: true });
  }
  if (["MALE", "FEMALE"].includes(t.registry?.sex)) out.push({ id: "sex", dim: "other", kind: "include", field: "sex", op: "has", value: t.registry.sex.toLowerCase(), quote: t.registry.sex, source: "registry", source_field: "sex", source_url: url, verified: true });
  return out;
}

/** Ask the site's endpoint for one trial's rules; returns {rules, read, note}. Only the NCT id is sent. */
export async function readLive(t) {
  let res;
  try {
    const r = await fetch(new URL("api/read-rules", location.href), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nct: t.nct }) });
    res = await r.json().catch(() => ({}));
    if (r.status === 429) return { rules: [], read: false, note: res.error === "daily_cap" ? "Today's live readings (" + res.cap + " a day for the whole site) are used up, so its rules are not read." : "Too many readings at once; try again in a minute." };
    if (!r.ok) return { rules: [], read: false, note: "The live reading failed (" + (res.error || r.status) + "), so its rules are not read." };
  } catch (e) { return { rules: [], read: false, note: "The live reading failed (" + e.message + "), so its rules are not read." }; }
  const rules = []; let dropped = 0, i = 0;
  for (const raw of res.rules || []) {
    if (/(minimumAge|maximumAge|sex)=/.test(raw.quote || "")) continue;
    for (const m of mapRule(raw)) {
      const ok = quoteIn(m.quote, t.eligibility_text);
      if (!ok) { dropped++; continue; }
      rules.push({ ...m, id: "live" + i++, source: "registry", source_url: t.registry_url, verified: true, live: true });
    }
  }
  // Partial unless the reader says every exclusion item became a checkable rule (counts from the reader when it gives them).
  // The exclusion items the reader could not turn into a rule page code checks, in the trial's own words: on the card
  // and the sheet as questions for her doctor, so a partial read is still useful. The registry's standard disclaimer is not a rule.
  const notChecked = (res.not_checked || []).map((x) => ({ quote: String(x.quote || x.text || "").trim(), plain: x.plain || "" })).filter((x) => x.quote && quoteIn(x.quote, t.eligibility_text) && !BOILERPLATE.test(x.quote));
  const when = res.at ? new Date(res.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
  return { rules, read: true, cached: !!res.cached, dropped, usedToday: res.used_today, cap: res.cap, partial: res.partial !== false, counts: res.counts || null, model: res.model || "", notChecked,
    note: "Rules read from its ClinicalTrials.gov text by an AI model (" + (res.model || "gpt-6-luna") + ") on this site's server, " + (res.cached ? "a reading made " + (when ? "on " + when : "earlier") + " and kept (no new model call)" : "read just now") + "; " + (rules.length || dropped ? rules.length + " quote" + (rules.length === 1 ? "" : "s") + " found word for word" + (dropped ? ", " + dropped + " not found and not used" : "") : "it found no rule on kidneys, these medicines or these conditions") + ". Its paper was not read." };
}
