// Like Her: live rule reading for a trial that is not in the catalog. Runs inside nginx (njs).
// The request carries only an NCT id. This code fetches that trial's PUBLIC ClinicalTrials.gov text itself, splits it into its
// numbered items (code, not the model), asks the relay model (gpt-6-luna) to map EVERY item to rules or to "not checkable here",
// caches the answer, and allows at most DAY_CAP model calls per UTC day for the whole site. Each rule's quote is the whole
// registry item it came from (set by this code, so it is the registry's own words; the page re-checks it). The answer says how
// many of the registry's exclusion items could be checked; a read with any exclusion item not checkable is "partial", and the
// page must never turn a partial read into "not kept out". No patient data can reach the model: the endpoint accepts nothing
// but the NCT id.
var DAY_CAP = 80;
var READ_VERSION = "items-2";
var SYSTEM = "You map clinical-trial eligibility items to machine-checkable rules. You never see any patient. The rule types cover only: AGE limits; SEX restriction; KIDNEY FUNCTION (eGFR, creatinine clearance, serum creatinine, dialysis, end-stage renal disease, renal impairment wording); ANTICOAGULANT use; ANTIPLATELET use (aspirin dose, clopidogrel/prasugrel/ticagrelor, P2Y12 inhibitors, dual antiplatelet therapy); RECENT CARDIOVASCULAR EVENTS (myocardial infarction, acute coronary syndrome, unstable angina, PCI/stent, CABG/revascularization, stroke, TIA) within a time window. Every other item gets no rule, only its plain label.";
var SCHEMA = "Return ONLY JSON: {\"items\":[{\"i\":<item number>,\"plain\":\"what the item says, in at most 12 plain words\",\"rules\":[ ... ]}]}. List EVERY item number given, once each, in order; \"rules\" is [] when the item is about something not in the rule types.\nEach rule is one of:\n{\"dim\":\"age\",\"kind\":\"require\"|\"exclude_if\",\"op\":\"<\"|\"<=\"|\">\"|\">=\",\"value\":number}\n{\"dim\":\"sex\",\"only\":\"MALE\"|\"FEMALE\"}\n{\"dim\":\"kidney\",\"kind\":\"require\"|\"exclude_if\",\"measure\":\"eGFR\"|\"CrCl\"|\"creatinine_mg_dl\"|\"creatinine_umol_l\"|\"dialysis\"|\"qualitative\",\"op\":\"<\"|\"<=\"|\">\"|\">=\"|null,\"value\":number|null,\"severity\":\"severe\"|\"moderate\"|\"any\"|null}\n{\"dim\":\"anticoagulant\",\"kind\":\"exclude_if\",\"scope\":\"any_oral_anticoagulant\"|\"anticoagulation_for_other_indication\"|\"qualitative\",\"trial_indication\":\"short name of the condition the trial itself anticoagulates for, else null\"}\n{\"dim\":\"antiplatelet\",\"kind\":\"exclude_if\",\"scope\":\"dual_antiplatelet\"|\"p2y12_inhibitor\"|\"any_antiplatelet\"|\"aspirin_above_mg\"|\"qualitative\",\"mg\":number|null}\n{\"dim\":\"recent_cv_event\",\"kind\":\"exclude_if\",\"events\":[\"MI\",\"ACS\",\"unstable_angina\",\"PCI\",\"CABG\",\"revascularization\",\"stroke\",\"TIA\"],\"within_days\":number|null}\nAny rule may add \"qualifier\":\"words\" when the item limits it to a subset a page cannot tell from the rule type (\"severe, disabling stroke\" -> qualifier \"severe, disabling\"; \"hemorrhagic stroke\" -> \"haemorrhagic\"; \"uncontrolled\", \"clinically significant\"). Conventions: \"require\" = a participant must satisfy op/value (inclusion \"aged 60-90\" -> two age rules require >= 60 and require <= 90). \"exclude_if\" = excluded when op/value holds. Convert units (weeks x7, months x30, years x365). An item with alternatives gets one rule per alternative (\"severe, disabling stroke within 6 months, or any stroke within 14 days\" -> stroke within_days 180 with qualifier \"severe, disabling\" AND stroke within_days 14). An allowance (\"aspirin up to 100 mg/day was allowed\") is not an exclusion of aspirin: use aspirin_above_mg with that mg. Read an item under a heading item with the heading's words (heading \"Any of the following within 90 days:\" gives within_days 90 to its items). An inclusion item that is only one of several OR-options for entry (under \"at least one of the following\", or one risk factor among several) is NOT a limit: give it no rule.";

function send(r, status, obj) {
  r.headersOut["Content-Type"] = "application/json";
  r.headersOut["Cache-Control"] = "no-store";
  r.return(status, JSON.stringify(obj));
}
function unesc(t) { return String(t || "").replace(/\\([<>\[\]^*_~#|=-])/g, "$1"); }
function norm(s) {
  return unesc(s).replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().toLowerCase();
}
function today() { return new Date().toISOString().slice(0, 10); }

// The registry text -> its items, by code. A heading line ("Inclusion Criteria:", "Exclusion Criteria:") sets the section;
// every other non-empty line is an item; indentation makes an item a sub-item of the line above it.
function splitItems(text) {
  var lines = String(text || "").split(/\r?\n/), items = [], stack = [], section = "other";
  for (var k = 0; k < lines.length; k++) {
    var raw = lines[k]; var t = raw.trim(); if (!t) continue;
    var h = t.replace(/^[*_#\s]+/, "").replace(/[*_:#\s]+$/, "").toLowerCase();
    if (t.length < 70 && /^(key |main |major |general |other )?inclusion criteria\b/.test(h)) { section = "inclusion"; stack = []; continue; }
    if (t.length < 70 && /^(key |main |major |general |other )?exclusion criteria\b/.test(h)) { section = "exclusion"; stack = []; continue; }
    var pre = t.match(/^[*_#\s]*(?:key |main |major |general |other )?(inclusion|exclusion) criteria(?:\s*[:\-]\s*|\s+(?=[A-Z]))/i);
    if (pre) { section = pre[1].toLowerCase(); stack = []; t = t.slice(pre[0].length); raw = t; if (!t) continue; }
    var indent = raw.match(/^\s*/)[0].length;
    var m = t.match(/^(?:[*\u2022+]|-(?=\s)|\d{1,2}[.)]|\(?[a-z][.)]|\[\d+\])\s*/i);
    var body = m ? t.slice(m[0].length) : t;
    body = unesc(body.replace(/^\\-\s+/, "")).trim();
    if (!body) continue;
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    var parent = stack.length ? stack[stack.length - 1] : null;
    var it = { i: items.length + 1, section: section, text: body, indent: indent, parent: parent ? parent.i : null };
    items.push(it); stack.push(it);
  }
  for (var j = 0; j < items.length; j++) {
    var kids = 0; for (var q = 0; q < items.length; q++) if (items[q].parent === items[j].i) kids++;
    // a line ending in ":" is a heading when items hang under it, or when it is a short group label ("General safety:")
    items[j].heading = /:\s*$/.test(items[j].text) && (kids > 0 || items[j].text.length < 60);
  }
  return items;
}

async function readRules(r) {
  if (r.method !== "POST") return send(r, 405, { error: "POST only" });
  var nct = "";
  try { nct = String(JSON.parse(r.requestText || "{}").nct || "").toUpperCase(); } catch (e) { return send(r, 400, { error: "bad json" }); }
  if (!/^NCT\d{8}$/.test(nct)) return send(r, 400, { error: "need an NCT id and nothing else" });
  var cache = ngx.shared.lh_rules, count = ngx.shared.lh_count;
  var hit = cache.get(nct + ":" + READ_VERSION);
  if (hit) { var o = JSON.parse(hit); o.cached = true; o.used_today = count.get(today()) || 0; o.cap = DAY_CAP; return send(r, 200, o); }
  var day = today();
  var used = count.get(day) || 0;
  if (used >= DAY_CAP) return send(r, 429, { error: "daily_cap", cap: DAY_CAP, used_today: used });
  count.incr(day, 1, 0);
  var ct;
  try {
    var cr = await ngx.fetch("https://clinicaltrials.gov/api/v2/studies/" + nct + "?fields=NCTId,EligibilityModule", { headers: { Accept: "application/json" } });
    if (cr.status !== 200) return send(r, 502, { error: "registry " + cr.status });
    var ctText = await cr.text();
    ct = JSON.parse(ctText);
  } catch (e) { return send(r, 502, { error: "registry: " + e.message }); }
  var el = (ct.protocolSection || {}).eligibilityModule || {};
  var text = el.eligibilityCriteria || "";
  if (!text) return send(r, 200, { nct: nct, rules: [], items: [], partial: true, counts: { exclusions_total: 0 }, note: "The registry entry has no eligibility text.", read_version: READ_VERSION });
  var items = splitItems(text).slice(0, 120);
  var listing = "";
  for (var a = 0; a < items.length; a++) {
    var x0 = items[a];
    listing += "[" + x0.i + "] (" + x0.section + (x0.parent ? ", under item " + x0.parent : "") + ") " + x0.text.slice(0, 900) + "\n";
  }
  var user = "Registry structured fields: sex=" + el.sex + " minimumAge=" + el.minimumAge + " maximumAge=" + el.maximumAge +
    "\n\nEligibility items of ClinicalTrials.gov " + nct + ", numbered by code:\n<<<\n" + listing.slice(0, 16000) + ">>>\n\n" + SCHEMA;
  var body = JSON.stringify({ model: "gpt-6-luna", messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }], max_completion_tokens: 8000, response_format: { type: "json_object" } });
  var t0 = Date.now(), out;
  try {
    var lr = await ngx.fetch("https://hk-llm-relay.fly.dev/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + r.variables.relay_tok }, body: body });
    var lt = await lr.text();
    if (lr.status !== 200) return send(r, 502, { error: "model " + lr.status });
    var content = JSON.parse(lt).choices[0].message.content || "";
    var m = content.match(/\{[\s\S]*\}/);
    out = JSON.parse(m ? m[0] : content);
  } catch (e) { return send(r, 502, { error: "model: " + e.message }); }
  var src = norm(text), byI = {}, rules = [], answered = {};
  for (var b = 0; b < items.length; b++) byI[items[b].i] = items[b];
  var got = (out && out.items) || [];
  for (var c = 0; c < got.length; c++) {
    var gi = got[c]; var it = byI[gi && gi.i]; if (!it || answered[it.i]) continue;
    answered[it.i] = true;
    it.plain = String(gi.plain || "").slice(0, 120);
    var rs = gi.rules || [];
    it.checkable = false;
    for (var d = 0; d < rs.length && d < 6; d++) {
      var rule = rs[d]; if (!rule || !rule.dim) continue;
      // an entry option under "at least one of the following" is not a requirement: a "require" rule from it would keep out
      // everyone who meets another option
      var head = it.parent && byI[it.parent] ? byI[it.parent].text : "";
      // an "exclude_if" medicine or event rule read from an entry item points the wrong way (e.g. "AF with an indication for an
      // oral anticoagulant" is a reason to be in, not out)
      if (it.section === "inclusion" && rule.kind === "exclude_if" && /^(anticoagulant|antiplatelet|recent_cv_event)$/.test(rule.dim)) continue;
      if (it.section === "inclusion" && rule.kind === "require" && /\b(at least one|one or more|any (one )?of the following|either)\b/i.test(head)) { it.or_option = true; continue; }
      rule.item = it.i; rule.section = it.section; rule.quote = it.text; rule.whole_item = true;
      if (it.parent && byI[it.parent]) rule.heading_quote = byI[it.parent].text;
      rule.server_found = src.indexOf(norm(it.text)) >= 0;
      rules.push(rule); it.checkable = true;
    }
  }
  var counts = { exclusions_total: 0, exclusions_checkable: 0, exclusions_not_checkable: 0, inclusions_total: 0, inclusions_checkable: 0, items_total: items.length, items_unanswered: 0, rules: rules.length, rules_verified: 0 };
  var notChecked = [];
  for (var e2 = 0; e2 < items.length; e2++) {
    var y = items[e2]; if (!answered[y.i]) counts.items_unanswered++;
    if (y.heading) continue;
    if (y.section === "exclusion") {
      counts.exclusions_total++;
      if (y.checkable) counts.exclusions_checkable++; else { counts.exclusions_not_checkable++; notChecked.push({ item: y.i, plain: y.plain || null, quote: y.text }); }
    } else if (y.section === "inclusion") { counts.inclusions_total++; if (y.checkable) counts.inclusions_checkable++; }
  }
  for (var f = 0; f < rules.length; f++) if (rules[f].server_found) counts.rules_verified++;
  var partial = counts.exclusions_not_checkable > 0 || counts.items_unanswered > 0 || counts.exclusions_total === 0;
  var res = { nct: nct, rules: rules, items: items, counts: counts, partial: partial, not_checked: notChecked,
    partial_note: partial ? "Only " + counts.exclusions_checkable + " of the registry's " + counts.exclusions_total + " exclusion items could be checked here; this is not a full check." : null,
    registry: { sex: el.sex || null, minimumAge: el.minimumAge || null, maximumAge: el.maximumAge || null },
    model: "gpt-6-luna", at: new Date().toISOString(), ms: Date.now() - t0, from: "ClinicalTrials.gov eligibility text only", read_version: READ_VERSION };
  cache.set(nct + ":" + READ_VERSION, JSON.stringify(res));
  res.cached = false; res.used_today = count.get(day) || 0; res.cap = DAY_CAP;
  return send(r, 200, res);
}

function status(r) { send(r, 200, { cap: DAY_CAP, used_today: ngx.shared.lh_count.get(today()) || 0, day: today(), read_version: READ_VERSION }); }

export default { readRules: readRules, status: status, splitItems: splitItems };
