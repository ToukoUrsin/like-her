#!/usr/bin/env node
// Every number the project's write-up uses, re-measured from the files at the current commit, printed as one JSON object.
// Catalog keys come from site/data/trials/*.json and site/data/drugs.json (not from catalog_stats.json, which is
// compared against them); test keys from site/numbers.json; hero/run keys from site/data/runs.json; tests.engine from
// running the unit tests; timing.* ([p50, p95, n] in ms) from eval/page_timing/*.json. Optional: --click <lh-click-test.json> adds the click-test keys (requests, model posts, hop time).
// Run: node likeher/scripts/text_numbers.mjs [--click path/to/lh-click-test.json]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const LH = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const J = (p) => JSON.parse(fs.readFileSync(path.join(LH, p), "utf8"));
const out = {};
const sh = (cmd, args) => { try { return execFileSync(cmd, args, { cwd: LH, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { return (e.stdout || "") + (e.stderr || ""); } };
out.commit = sh("git", ["rev-parse", "--short", "HEAD"]).trim();
out.dirty_files = sh("git", ["status", "--porcelain", "--", "."]).split("\n").filter(Boolean).length;

// ---------- catalog ----------
const TD = path.join(LH, "site/data/trials");
const trials = fs.readdirSync(TD).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(TD, f), "utf8")));
const drugs = J("site/data/drugs.json");
const rules = trials.flatMap((t) => t.rules.map((r) => ({ ...r, nct: t.nct })));
const agentPm = new Set();
const pmOf = (u) => (u || "").match(/(PMC\d+)/)?.[1];
for (const t of trials) {
  for (const r of t.rules) if (r.agent_url) agentPm.add(pmOf(r.agent_url));
  for (const p of t.papers || []) if (p.agent_url) agentPm.add(pmOf(p.agent_url));
  if (t.paper?.agent_url) agentPm.add(pmOf(t.paper.agent_url));
  if (t.age_result?.agent_url) agentPm.add(pmOf(t.age_result.agent_url));
}
const cardKinds = {};
for (const t of trials) if (t.paper) cardKinds[t.paper.kind] = (cardKinds[t.paper.kind] || 0) + 1;
const paperRules = rules.filter((r) => r.source === "paper");
const ageKinds = {};
for (const t of trials) if (t.age_result?.verified) ageKinds[t.age_result.paper_kind] = (ageKinds[t.age_result.paper_kind] || 0) + 1;
Object.assign(out, {
  "catalog.trials": trials.length,
  "catalog.older_trials": trials.filter((t) => t.group === "older_adults").length,
  "catalog.older_drugs": drugs.filter((d) => (d.trials_older || []).length).length,
  "catalog.drugs": drugs.length,
  "catalog.conditions": new Set(drugs.map((d) => d.condition)).size,
  "catalog.rules": rules.length,
  "catalog.rules_verified": rules.filter((r) => r.verified).length,
  "catalog.rules_unverified": rules.filter((r) => !r.verified).length,
  "catalog.quarantine_entries": J("pipeline/quarantine.json").length ?? null,
  "catalog.rules_from_registry": rules.filter((r) => r.source === "registry").length,
  "catalog.rules_from_papers": paperRules.length,
  "catalog.rules_from_protocols": rules.filter((r) => r.source === "protocol").length,
  "catalog.paper_rules_with_agent": paperRules.filter((r) => r.agent_url).length,
  "catalog.paper_rules_without_agent": paperRules.filter((r) => !r.agent_url).length,
  "catalog.registry_abridged": trials.filter((t) => t.abridged).length,
  "catalog.hops_needed": trials.filter((t) => t.hop?.needed).length,
  "catalog.hops": trials.filter((t) => t.hop?.done).length,
  "catalog.hops_adding_rules": trials.filter((t) => t.hop?.done && t.hop.rules_added > 0).length,
  "catalog.card_paper_kinds": cardKinds,
  "catalog.primary_papers_on_cards": cardKinds.primary || 0,
  "catalog.paper_agent_sites": agentPm.size,
  "catalog.age_results": trials.filter((t) => t.age_result?.verified).length,
  "catalog.age_result_kinds": ageKinds,
  "catalog.age_bands": trials.filter((t) => t.age_baseline?.bands?.length).length,
});
// Europe PMC check of each paper quote (rule / age_result / main_inclusion .europepmc, written by eval/europepmc/merge_europepmc.py)
const epmc = trials.flatMap((t) => [...t.rules.map((r) => r.europepmc), t.age_result?.europepmc, t.main_inclusion?.europepmc]).filter(Boolean);
// Clause audit (pipeline/apply_clause_fixes.py): quotes rewritten to their whole clause, rules added, rules with a qualifier
Object.assign(out, {
  "catalog.epmc_quotes": epmc.length,
  "catalog.epmc_verified": epmc.filter((e) => e.verified).length,
  "catalog.epmc_not_checked_papers": new Set(epmc.filter((e) => !e.verified).map((e) => e.pmcid)).size,
  "catalog.clause_rewritten": rules.filter((r) => r.clause_fix && !r.added_by_clause_audit).length,
  "catalog.clause_added": rules.filter((r) => r.added_by_clause_audit).length,
  "catalog.qualifier_rules": rules.filter((r) => r.qualifier).length,
  "catalog.paper_sites_built": fs.existsSync(path.join(LH, "papers-out/index.json")) ? Object.keys(J("papers-out/index.json").papers || {}).length : null,
});
// Live measurement of the out-of-catalog reader (eval/reader_live/measure.mjs)
if (fs.existsSync(path.join(LH, "eval/reader_live/reader_live.json"))) {
  const rl = J("eval/reader_live/reader_live.json").summary || {};
  Object.assign(out, { "reader.trials": rl.trials, "reader.partial": rl.partial_true, "reader.exclusion_items": rl.exclusion_items, "reader.exclusion_items_checkable": rl.exclusion_items_checkable });
}
// Europe PMC's copy saved when the site was built (scripts/epmc_bake.mjs -> site/data/epmc-saved.json): papers, fetched, quotes found
if (fs.existsSync(path.join(LH, "site/data/epmc-saved.json"))) {
  const es = Object.values(J("site/data/epmc-saved.json").papers || {});
  const q = es.filter((p) => p.status === "ok").flatMap((p) => Object.values(p.quotes || {}));
  Object.assign(out, { "epmc_saved.papers": es.length, "epmc_saved.fetched": es.filter((p) => p.status === "ok").length, "epmc_saved.quotes": q.length, "epmc_saved.found": q.filter((x) => x === true).length });
}
out["catalog.drugs_two_plus_trials"] = drugs.filter((d) => (d.trials || []).length >= 2).length;
out["catalog.drugs_single_trial"] = drugs.filter((d) => (d.trials || []).length < 2).length;
// Limits and timeouts as set in the code and the manifest (not measured)
{
  const src = (p) => fs.readFileSync(path.join(LH, p), "utf8");
  const num = (s, re) => { const m = s.match(re); return m ? +m[1] : null; };
  const app = src("site/app.js"), man = J("site/agent-manifest.json");
  const lhjs = fs.existsSync(path.join(LH, "../deploy/njs/lh.js")) ? fs.readFileSync(path.join(LH, "../deploy/njs/lh.js"), "utf8") : "";
  Object.assign(out, {
    "config.live_timeout_ms": num(src("site/live-sources.js"), /TIMEOUT_MS = (\d+)/),
    "config.epmc_relay_after_ms": num(app, /EPMC_RELAY_AFTER_MS = (\d+)/),
    "config.epmc_show_saved_ms": num(app, /EPMC_SHOW_SAVED_MS = (\d+)/),
    "config.try_chat_turns": num(app, /TRY_LIMIT = \{ chat: (\d+)/),
    "config.try_paper_checks": num(app, /TRY_LIMIT = \{[^}]*paper: (\d+)/),
    "config.oocat_day_cap": num(lhjs, /DAY_CAP = (\d+)/),
    "config.manifest_publisher_funded": man.llm_router?.publisher_funded,
    "config.manifest_free_try_limits": man.llm_router?.publisher_funded_limits?.chat_free_try,
    "config.manifest_oocat_limits": man.llm_router?.publisher_funded_limits?.out_of_catalog_reader,
  });
}
// the build's own counts, for comparison (a mismatch means the catalog was edited after build_catalog.py)
const st = J("site/data/catalog_stats.json");
const cmp = { trials: "catalog.trials", drugs: "catalog.drugs", conditions: "catalog.conditions", rules: "catalog.rules", verified: "catalog.rules_verified", hops: "catalog.hops", hop_with_rules: "catalog.hops_adding_rules", paper_agent_sites: "catalog.paper_agent_sites", age_results: "catalog.age_results" };
out.catalog_stats_mismatch = Object.entries(cmp).filter(([k, v]) => st[k] !== out[v]).map(([k, v]) => k + ": stats " + st[k] + " vs files " + out[v]);

// ---------- hero and recorded runs ----------
const runs = J("site/data/runs.json").runs;
const hero = runs[0];
const pt = hero.patient || {};
Object.assign(out, { "hero.age": pt.age, "hero.crcl": pt.crcl, "runs.count": runs.length, "runs.names": runs.map((r) => r.title || r.label || r.name || r.id) });

// ---------- the test (numbers.json) ----------
const n = J("site/numbers.json");
const b = n.b_subset;
Object.assign(out, {
  "test.code_version": n.code_version,
  "test.trials": n.trials, "test.patients": n.pairs / n.trials, "test.pairs": n.pairs,
  "test.gold_excluded": n.gold_excluded, "test.gold_decided": n.gold_decided,
  "test.ours_wrongly_reassured": n.ours.wrongly_reassured, "test.ours_false_alarm": n.ours.false_alarm,
  "test.ours_correct": n.ours.correct, "test.ours_accuracy_pct": n.ours.accuracy_pct, "test.ours_unclear": n.ours.unclear,
  "test.ours_no_dates_accuracy_pct": n.ours_without_event_dates.accuracy_pct, "test.ours_no_dates_unclear": n.ours_without_event_dates.unclear,
  "test.a_wrongly_reassured": n.pasted_registry_model.wrongly_reassured, "test.a_false_alarm": n.pasted_registry_model.false_alarm,
  "test.a_correct": n.pasted_registry_model.correct, "test.a_accuracy_pct": n.pasted_registry_model.accuracy_pct,
  "test.registry_only_wrongly_reassured": n.registry_only.wrong_reassure,
  "test.diff_pp": n.diff.ours_A.wrongly_reassured_pp, "test.diff_ci_low": n.diff.ours_A.wrongly_reassured_ci95_pp[0], "test.diff_ci_high": n.diff.ours_A.wrongly_reassured_ci95_pp[1],
  "test.acc_diff_pp": n.diff.ours_A.accuracy_pp, "test.acc_diff_ci_low": n.diff.ours_A.accuracy_ci95_pp[0], "test.acc_diff_ci_high": n.diff.ours_A.accuracy_ci95_pp[1],
  "test.b_trials": b.trials, "test.b_gold_excluded": b.gold_excluded, "test.b_gold_decided": b.gold_decided,
  "test.b_wrongly_reassured": b.paper_and_patient_model.wrongly_reassured, "test.ours_b_wrongly_reassured": b.ours.wrongly_reassured,
  "test.b_accuracy_pct": b.paper_and_patient_model.accuracy_pct, "test.ours_b_accuracy_pct": b.ours.accuracy_pct,
  "test.b_acc_diff_pp": n.diff.ours_B.accuracy_pp, "test.b_acc_diff_ci_low": n.diff.ours_B.accuracy_ci95_pp[0], "test.b_acc_diff_ci_high": n.diff.ours_B.accuracy_ci95_pp[1],
  "test.ours_fields_sent": n.patient_details_sent_to_a_model.ours,
  "test.a_profile_disclosures": n.patient_details_sent_to_a_model.pasted_registry_model_profiles,
  "test.b_profile_disclosures": n.patient_details_sent_to_a_model.paper_and_patient_model_profiles,
  "test.gold_notes": n.gold_notes.length,
});

// ---------- unit tests ----------
const t = sh(process.execPath, ["--test", "test/eligibility.test.mjs", "test/helpers.test.mjs"]);
out["tests.engine"] = +(t.match(/^# tests (\d+)/m)?.[1] ?? NaN);
out["tests.engine_pass"] = +(t.match(/^# pass (\d+)/m)?.[1] ?? NaN);
out["tests.clause_cases"] = J("test/clause_cases.json").length;

// ---------- Europe PMC fetch times (eval/epmc_timing.mjs output, when present) ----------
for (const f of fs.existsSync(path.join(LH, "eval/epmc_timing")) ? fs.readdirSync(path.join(LH, "eval/epmc_timing")).filter((x) => x.endsWith(".json")).sort() : []) {
  const s = J("eval/epmc_timing/" + f).summary, tag = "epmc_timing." + f.replace(/\.json$/, "");
  out[tag] = { at: s.at, papers: s.papers, answered: s.answered_200, no_answer_in_60s: s.no_answer_or_error, min_ms: s.min_ms, p50_ms: s.p50_ms, p90_ms: s.p90_ms, max_ms: s.max_ms };
}
// ---------- live read timings, cold and warm (eval/page_timing.py output, when present) ----------
for (const f of fs.existsSync(path.join(LH, "eval/page_timing")) ? fs.readdirSync(path.join(LH, "eval/page_timing")).filter((x) => x.endsWith(".json")).sort() : []) {
  const pt = J("eval/page_timing/" + f), tag = "timing." + f.replace(/\.json$/, "");
  out[tag + ".measured_at"] = pt.measured_at;
  for (const kind of ["cold", "warm"]) for (const k of ["ctgov_ms", "paper_site_ms", "all_trials_live_ms", "epmc_visible_ms", "epmc_answer_ms"]) {
    const s = pt[kind][k]; out[tag + "." + kind + "." + k] = s ? [s.p50, s.p95, s.n] : null;
  }
  for (const kind of ["cold", "warm"]) { out[tag + "." + kind + ".loads"] = pt[kind].loads; out[tag + "." + kind + ".epmc_visible_max_ms"] = pt[kind].epmc_visible_ms?.max ?? null; out[tag + "." + kind + ".epmc_ended"] = pt[kind].epmc_ended; }
}

// ---------- click test (optional) ----------
const ci = process.argv.indexOf("--click");
if (ci > 0) {
  const c = JSON.parse(fs.readFileSync(process.argv[ci + 1], "utf8")).summary;
  const hop = Object.values(c.steps.hop || {}).find((h) => h.papersLive?.confirmed);
  Object.assign(out, {
    "privacy.requests": c.requests, "privacy.model_posts": c.model_posts,
    "privacy.hits": c.requests_with_patient_fields.length, "privacy.chat_leaks": c.chat_text_leaks.length,
    "privacy.sent_to_model": +c.page_counter,
    "privacy.drug_lookups": (c.steps.speed || []).length,
    "privacy.chat_redacted": +((c.steps.chat?.redacted || "").match(/(\d+)\s*$/)?.[1] ?? NaN),
    "speed.hop_s": hop ? +(hop.papersLive.ms / 1000).toFixed(1) : null,
    "speed.hop_pmcid": hop ? pmOf(hop.papersLive.agent) : null,
    "speed.hero_first_card_s": c.steps.hero?.first_card_s, "speed.hero_full_s": c.steps.hero?.full_s,
    "click.console_errors": c.console_errors.length, "click.http_errors": c.http_errors.length,
  });
  const lv = c.steps.live;
  if (lv) Object.assign(out, {
    "live.loads": lv.loads.length, "live.reads": lv.reads, "live.answered_pct": lv.answered_live_pct,
    "live.registry_reads": lv.loads.reduce((n, l) => n + l.cards.filter((x) => x.registry).length, 0),
    "live.paper_reads": lv.loads.reduce((n, l) => n + l.cards.reduce((m, x) => m + x.papers.length, 0), 0),
    "live.registry_p50_ms": lv.registry_ms_p50_p95[0], "live.registry_p95_ms": lv.registry_ms_p50_p95[1],
    "live.paper_p50_ms": lv.paper_ms_p50_p95[0], "live.paper_p95_ms": lv.paper_ms_p50_p95[1],
    "live.sha_verified": lv.sha_verified, "live.model_requests": lv.model_requests_during_live.length,
    "live.hero_verdict": lv.loads.map((l) => l.verdict)[0],
  });
  const cs = c.steps.consent;
  if (cs) {
    const ep = (cs.strip_live || "").match(/Europe PMC(?:'s copy)?: (\d+)\/(\d+) quotes found/);
    // newer strip: per-card lines "... N of M paper quote(s) found", saying whether it was a live answer or the saved check
    const cardQ = (cs.per_card || []).map((x) => (x.line || "").match(/(\d+) of (\d+) paper quotes? found/)).filter(Boolean);
    Object.assign(out, {
      "live.third_party_before_choice": cs.third_party_before_choice.length,
      "live.epmc_found": ep ? +ep[1] : cardQ.length ? cardQ.reduce((n, m) => n + +m[1], 0) : null,
      "live.epmc_quotes": ep ? +ep[2] : cardQ.length ? cardQ.reduce((n, m) => n + +m[2], 0) : null,
      "live.epmc_strip": (cs.strip_live || "").match(/Europe PMC[^·]*/)?.[0]?.trim() ?? null,
      "live.epmc_done_s": cs.epmc_done_s ?? null,
      "live.strip_cards_agree": cs.strip_vs_cards_6s && cs.strip_vs_cards_end ? cs.strip_vs_cards_6s.agree && cs.strip_vs_cards_end.agree : null,
    });
  }
  if (c.steps.filter) Object.assign(out, { "chat.filter_pass": c.steps.filter.pass, "chat.filter_cases": c.steps.filter.of });
  if (c.steps.oocat) out["oocat.not_kept_out_cards"] = c.steps.oocat.reduce((n, o) => n + (o.not_kept_out_cards || []).length, 0);
  // Free-try chat turns: send to answer on screen (s, from the browser running the test) and the page's own turn timing (ms).
  const ft = c.steps.freetry || [];
  const turns = [...(c.steps.chat?.turn_timing || []), ...ft.map((o) => o.turn).filter(Boolean)];
  const secs = [c.steps.chat?.s, ...ft.map((o) => o.seconds_send_to_answer)].filter((x) => typeof x === "number").sort((a, b) => a - b);
  if (turns.length) Object.assign(out, {
    "chat.turns_timed": turns.length,
    "chat.turn_end_ms_min_max": [Math.min(...turns.map((t) => t.end_ms)), Math.max(...turns.map((t) => t.end_ms))],
    "chat.send_to_answer_s_min_max": secs.length ? [secs[0], secs.at(-1)] : null,
    "chat.tool_calls_per_turn_max": Math.max(...turns.map((t) => t.tools.length)),
  });
  if (ft.length) Object.assign(out, {
    "freetry.fresh_profiles": ft.length, "freetry.ok": ft.filter((o) => o.ok).length,
    "freetry.counts_fresh_card_after": ft.map((o) => [o.status_fresh, ...o.status_cards, o.status_after].map((s) => +(s.match(/(\d+) chat turns? left/)?.[1] ?? NaN)).join("/")),
    "freetry.chat_n_after_reload": ft.map((o) => o.chat_n_after_reload).join("/"),
  });
  if (c.steps.phone) out["layout.phone_jump_above_form"] = c.steps.phone.above_form;
  if (c.steps.panel) out["layout.panel_inputs_covered"] = c.steps.panel.filter((x) => x.covered).length;
}
console.log(JSON.stringify(out, null, 1));
