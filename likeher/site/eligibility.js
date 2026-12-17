// Like Her: the rule engine. Pure code, no imports, no network, no model.
// rules x patient -> per rule E (would have been excluded) / N (not excluded by this rule) / U (unclear), each with its quote.
// The same file runs on the page and, bundled, as the like_her network's sandboxed coded tool CheckEligibility
// (scripts/build.mjs strips the export keywords), which is the only agent tool that reads the private sly_data.
//
// Rule shape (data/trials/<NCT>.json rules[]):
//   {id, dim, kind: "exclude"|"include", field, op: "<"|"<="|">"|">="|"has"|"lacks", value, unit, quote, source, source_url, verified}
// Patient shape (sly_data.patient): {age, sex, crcl, egfr, creatinine, meds: [..], conditions: [..]}

export const NUMERIC_FIELDS = { age: "years", crcl: "mL/min", egfr: "mL/min/1.73m²", creatinine: "mg/dL" };
export const LIST_FIELDS = ["meds", "conditions"];
// Fail-closed fields: the trial's wording is vague ("severe renal impairment", "recent ACS"), so no number is invented.
// The engine gives U when the rule could apply to her, N only when she clearly lacks the thing (likeher/pipeline/README.md).
export const QUALITATIVE_FIELDS = ["kidney_qualitative", "anticoag_qualitative", "antiplatelet_qualitative", "event_qualitative"];
const ANTICOAG = ["warfarin", "doac"];
const ANTIPLATELET = ["aspirin", "aspirin_high", "p2y12", "dual_antiplatelet"];

// Plain words for what the panel collects.
export const FIELD_WORDS = {
  age: "her age", crcl: "her kidneys (creatinine clearance)", egfr: "her kidneys (eGFR)", creatinine: "her creatinine", sex: "her sex",
};
const UNIT_WORDS = { creatinine: " mg/dL" };
export const VALUE_WORDS = {
  warfarin: "warfarin", doac: "a newer blood thinner", aspirin: "aspirin", aspirin_high: "aspirin above 165 mg a day",
  p2y12: "clopidogrel or a similar drug", dual_antiplatelet: "aspirin plus clopidogrel", nsaid: "regular anti-inflammatory painkillers",
  heparin: "heparin", af: "atrial fibrillation", other_anticoag_indication: "a blood thinner for another reason (valve or clot)", recent_acs: "a heart attack or stent",
  recent_stroke: "a stroke", recent_tia: "a mini-stroke (TIA)", liver_disease: "liver disease", dialysis: "dialysis", active_bleeding: "active bleeding",
  female: "a woman", male: "a man",
};
const OP_WORDS = { "<": "under", "<=": "at or under", ">": "over", ">=": "at or over" };

function num(x) {
  if (x === null || x === undefined || x === "") return null;
  const n = typeof x === "number" ? x : Number(String(x).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function compare(a, op, b) {
  switch (op) {
    case "<": return a < b;
    case "<=": return a <= b;
    case ">": return a > b;
    case ">=": return a >= b;
    default: return null;
  }
}

function fmt(n) { return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10); }

// Conditions, phrased three ways: she has it / she does not / the trial's rule ("took no one ...").
const COND = {
  af: ["She has atrial fibrillation", "She does not have atrial fibrillation", "with atrial fibrillation"],
  other_anticoag_indication: ["She needs a blood thinner for another reason (valve or clot)", "She needs no blood thinner for another reason (valve or clot)", "who needed a blood thinner for another reason (valve or clot)"],
  recent_acs: ["She had a heart attack or stent", "She has had no heart attack or stent", "with a recent heart attack or stent"],
  recent_stroke: ["She had a stroke", "She has had no stroke", "with a recent stroke"],
  recent_tia: ["She had a mini-stroke (TIA)", "She has had no mini-stroke (TIA)", "with a recent mini-stroke (TIA)"],
  liver_disease: ["She has liver disease", "She has no liver disease", "with liver disease"],
  dialysis: ["She is on dialysis", "She is not on dialysis", "on dialysis"],
  active_bleeding: ["She is bleeding now", "She has no active bleeding", "with active bleeding"],
};
// Heart attack / stroke: the panel's tick means "has had one"; the optional "how many days ago" decides time-limited rules.
const EVENT_DAYS = { recent_acs: "acs_days", recent_stroke: "stroke_days", recent_tia: "tia_days" };
// Stroke and mini-stroke (TIA) are separate on the panel. A trial's stroke rule applies to a TIA only when its own words
// say so (they name TIA or transient ischaemic attack), or the data build marked it rule.covers_tia.
const TIA_WORDS = /\bTIAs?\b|transient isch(?:a)?emic/i;
export const coversTia = (rule) => rule?.covers_tia === true || TIA_WORDS.test(String(rule?.quote || ""));
// A stroke rule and a person who had only a TIA (that the rule's words do not cover): the line says why it does not apply.
function tiaOnly(rule, p) {
  if (String(rule.value).toLowerCase() !== "recent_stroke" || coversTia(rule)) return null;
  const s = eventState(p, "recent_stroke"), t = eventState(p, "recent_tia");
  if (s.has || !t.has) return null;
  return eventMine("recent_tia", t) + "; this trial " + ruleWords(rule) + ", and its words do not mention a mini-stroke (TIA)";
}
// The person's event for a rule: a stroke; or, when the rule's words cover TIA, a stroke or a TIA (the more recent one).
function eventFor(rule, p) {
  const v = String(rule.value).toLowerCase();
  const st = eventState(p, v);
  if (v !== "recent_stroke" || !coversTia(rule)) return { v, st };
  const t = eventState(p, "recent_tia");
  if (!t.has) return { v, st };
  if (!st.has || (t.days !== null && (st.days === null || t.days < st.days))) return { v: "recent_tia", st: t };
  return { v, st };
}
function eventState(p, v) {
  const d = EVENT_DAYS[v] ? num(p[EVENT_DAYS[v]]) : null;
  const conds = lower(p.conditions);
  const has = d !== null || (conds ? conds.includes(v) : null);
  return { has, days: d };
}
const eventMineOf = (v, st) => eventMine(v, st);
function eventMine(v, st) {
  if (!st.has) return COND[v][1];
  return COND[v][0] + (st.days !== null ? " " + fmt(st.days) + " day" + (st.days === 1 ? "" : "s") + " ago" : " (date not given)");
}
const SEX_WORDS = { female: "women", male: "men" };

// "under 30" / "30 or under" / "over 1.7 mg/dL" / "2.5 mg/dL or over"
function cutWords(op, v, u) {
  const x = fmt(v) + u;
  return op === "<" ? "under " + x : op === "<=" ? x + " or under" : op === ">" ? "over " + x : op === ">=" ? x + " or over" : op + " " + x;
}
function spanWords(days) {
  const d = num(days); if (d === null) return "";
  if (d === 1) return "the last day";
  if (d >= 360 && d % 365 <= 5 && d < 365 * 1.5) return "the last 12 months";
  if (d >= 700 && (d % 365 <= 5 || d % 365 >= 360)) return "the last " + Math.round(d / 365) + " years";
  if (d >= 56 && d % 7 === 0 && d < 180) return "the last " + d / 7 + " weeks";
  if (d === 180) return "the last 6 months";
  return "the last " + d + " days";
}

/** The rule's own condition, in plain words: "took no one under 30" / "took only people aged 18 or older". */
export function ruleWords(rule) {
  // A plain label written for this rule by the data build (true to its quote) wins over the generic wording.
  if (rule.plain && typeof rule.plain === "string") return rule.plain.trim().replace(/^(?:this|the) trial\s+/i, "").replace(/\.$/, "");
  const v = rule.value;
  if (rule.field in NUMERIC_FIELDS) {
    const n = num(v); const u = UNIT_WORDS[rule.field] || "";
    if (rule.field === "age" && rule.kind === "include") {
      if ((rule.op === "<=" || rule.op === "<") && n >= 100) return "set no real upper age limit";
      if (rule.op === ">=") return "took only people aged " + fmt(n) + " or older";
      if (rule.op === "<=") return "took only people aged " + fmt(n) + " or younger";
      return "took only people " + cutWords(rule.op, n, "");
    }
    if (rule.kind === "exclude") return "took no one " + cutWords(rule.op, n, u);
    return "needed " + cutWords(rule.op, n, u);
  }
  if (rule.field === "sex") {
    const w = SEX_WORDS[String(v).toLowerCase()] || String(v);
    return (rule.op === "lacks") === (rule.kind === "include") ? "took no " + w : "took only " + w;
  }
  if (QUALITATIVE_FIELDS.includes(rule.field)) return qualWords(rule);
  const span = rule.within_days ? " in " + spanWords(rule.within_days) : "";
  const list = Array.isArray(v) ? v : [v];
  let what;
  if (rule.field === "meds") what = "taking " + valueWords(list);
  else what = joinOr(list.map((x) => (x === "recent_stroke" && coversTia(rule) ? "with a recent stroke or mini-stroke (TIA)" : COND[x] ? COND[x][2] : "").replace(/^with a recent /, "with a ") || "with " + (VALUE_WORDS[x] || String(x).replace(/_/g, " ")))) + span;
  if (rule.field === "conditions" && !span) what = what.replace(/^with a (heart attack|stroke)/, "with a recent $1");
  const neg = rule.op === "lacks";
  if (rule.kind === "exclude") return neg ? "took no one who was not " + what : "took no one " + what;
  return neg ? "took no one " + what : "took only people " + what;
}

function joinOr(w) {
  if (w.length < 2) return w.join("");
  const sep = w.some((x) => / or /.test(x)) ? ", or " : " or ";
  return w.length === 2 ? w[0] + sep + w[1] : w.slice(0, -1).join(", ") + sep + w[w.length - 1];
}
function valueWords(v) {
  const one = (x) => VALUE_WORDS[x] || String(x).replace(/_/g, " ");
  return joinOr((Array.isArray(v) ? v : [v]).map(one));
}
// What she takes, without repeating herself: "aspirin plus clopidogrel" already says aspirin and a P2Y12 drug.
function medsShown(on) {
  let xs = [...on];
  if (xs.includes("dual_antiplatelet")) xs = xs.filter((x) => x !== "aspirin" && x !== "p2y12");
  if (xs.includes("aspirin_high")) xs = xs.filter((x) => x !== "aspirin");
  return xs;
}
function qualWords(rule) {
  const v = String(rule.value || "");
  if (rule.field === "kidney_qualitative") return "kept out people with " + (v === "severe" ? "severe" : v === "moderate" ? "moderate or worse" : "") + (v === "severe" || v === "moderate" ? " " : "") + "kidney disease but gives no number";
  if (rule.field === "anticoag_qualitative") return "kept out some people on blood thinners (its exact words are below)";
  if (rule.field === "antiplatelet_qualitative") return "kept out some people on platelet drugs (its exact words are below)";
  if (rule.field === "event_qualitative") {
    const what = v === "recent_acs" ? "a heart attack or heart procedure" : v === "recent_stroke" ? (coversTia(rule) ? "a stroke or mini-stroke (TIA)" : "a stroke") : v.replace(/_/g, " ");
    return "kept out some people who had " + what + (rule.within_days ? " in " + spanWords(rule.within_days) : "") + " (its exact words are below)";
  }
  return v.replace(/_/g, " ");
}
const lower = (xs) => (Array.isArray(xs) ? xs.map((x) => String(x).toLowerCase()) : null);

/** A vague rule: U when it could apply to her (or we lack the value), N when she clearly lacks the thing. Never E. */
function checkQualitative(rule, p, base) {
  const say = (verdict, mine) => ({ ...base, verdict, line: mine + "; this trial " + ruleWords(rule) + "." + (verdict === "U" ? " Her doctor can tell." : "") });
  if (rule.field === "kidney_qualitative") {
    // Which measure the trial's own words name. eGFR never stands in for creatinine clearance, or the other way round.
    const q = String(rule.quote || "");
    const wantsCrcl = /creatinine clearance|\bCrCl\b|\bCLcr\b|cockcroft/i.test(q), wantsEgfr = /\beGFR\b|\bGFR\b|glomerular filtration/i.test(q);
    const crcl = num(p.crcl), egfr = num(p.egfr);
    const cands = [];
    if (crcl !== null && !(wantsEgfr && !wantsCrcl)) cands.push(["Her creatinine clearance", crcl]);
    if (egfr !== null && !(wantsCrcl && !wantsEgfr)) cands.push(["Her eGFR", egfr]);
    if (!cands.length) {
      const named = wantsCrcl && !wantsEgfr ? "Her creatinine clearance: not given" + (egfr !== null ? " (eGFR is a different measure)" : "") : wantsEgfr && !wantsCrcl ? "Her eGFR: not given" + (crcl !== null ? " (creatinine clearance is a different measure)" : "") : "Her kidney value: not given";
      return say("U", named);
    }
    // The lower of the measures the rule allows, named, so the line says which one it used.
    const [lab, m] = cands.reduce((a, b) => (b[1] < a[1] ? b : a));
    // "End-stage" kidney disease has a fixed meaning: kidney function under 15 or dialysis (KDIGO stage 5).
    if (/end[- ]stage|\bES[RK]D\b/i.test(rule.quote || "")) {
      const dial = (lower(p.conditions) || []).includes("dialysis");
      if (dial || m < 15) return say("U", lab + ": " + fmt(m) + (dial ? ", on dialysis" : ""));
      return { ...base, verdict: "N", line: lab + ": " + fmt(m) + ", not end-stage (that means under 15 or on dialysis); this trial kept out people with end-stage kidney disease." };
    }
    const cut = String(rule.value) === "severe" ? 30 : 60;
    return m < cut ? say("U", lab + ": " + fmt(m)) : say("N", lab + ": " + fmt(m) + (cut === 30 ? ", not severely impaired" : ", not impaired"));
  }
  const meds = lower(p.meds); const conds = lower(p.conditions);
  if (rule.field === "anticoag_qualitative") {
    if (!meds) return say("U", "Her medicines: not given");
    const on = ANTICOAG.filter((x) => meds.includes(x));
    return on.length ? say("U", "She takes " + valueWords(medsShown(on))) : say("N", "She takes no blood thinner");
  }
  if (rule.field === "antiplatelet_qualitative") {
    if (!meds) return say("U", "Her medicines: not given");
    const on = ANTIPLATELET.filter((x) => meds.includes(x));
    return on.length ? say("U", "She takes " + valueWords(medsShown(on))) : say("N", "She takes no platelet drug");
  }
  if (rule.field === "event_qualitative") {
    const v = String(rule.value).toLowerCase();
    if (EVENT_DAYS[v]) {
      // Vague about which events, exact about the time: with her date it decides; without it, Unclear.
      const tia = tiaOnly(rule, p); if (tia) return { ...base, verdict: "N", line: tia + "." };
      const ef = eventFor(rule, p); const st = ef.st; const w = num(rule.within_days);
      const eventMine = (vv, s) => eventMineOf(ef.v, s);
      if (st.has === null) return say("U", "Her conditions: not given");
      if (!st.has) return say("N", eventMine(v, st));
      if (w !== null && st.days !== null) return { ...base, verdict: st.days <= w ? "E" : "N", line: eventMine(v, st) + "; this trial " + ruleWords(rule) + "." };
      return say("U", eventMine(v, st));
    }
    if (!conds) return say("U", "Her conditions: not given");
    return conds.includes(v) ? say("U", "She has had " + v.replace(/_/g, " ")) : say("N", "She has not had " + v.replace(/_/g, " "));
  }
  return { ...base, verdict: "U", line: "This kind of rule is not checked by code." };
}

/** He/his for a man; the page is written about "her", the lines follow the person entered. */
// The one pronoun helper: every sentence about the person on the page goes through it. Written in the feminine; for a
// man, "her" becomes "him" where it is an object (followed by a stop, a preposition or a verb: "kept her out", "nothing
// about her is sent", "like her.") and "his" where it is possessive ("her details", "her doctor").
const OBJ_NEXT = /^(?:\s*(?:$|[.,;:!?)"”’—–]|-\s)|\s+(?:is|was|in|out|to|for|and|or|at|on|with|from|into|if|when|as|by|about|than|the|a|an|any|anything|nothing|yet|first|here|there|now|up|down|off|through|before|after|again|because|but|so|this|that|these|those|who|which|would|could|should|can|will|may|might|did|does|do|has|had|have|were|be|been|enough|studied|takes|took|meets|met|needs)\b)/i;
// Text that names both words ("her or him", "she or he", "his/her") is about the choice itself: it stays as written.
const BOTH = /\b(?:she|he|her|him|his|hers)(?:\s+or\s+|\s*\/\s*)(?:she|he|her|him|his|hers)\b/gi;
export function forPerson(text, patient) {
  if (String(patient?.sex || "").toLowerCase() !== "male") return text;
  const kept = [];
  const s = String(text).replace(BOTH, (m) => (kept.push(m), "\u0001" + (kept.length - 1) + "\u0001"));
  return swapPronouns(s).replace(/\u0001(\d+)\u0001/g, (m, i) => kept[+i]);
}
function swapPronouns(text) {
  return String(text).replace(/\bhers\b/g, "his").replace(/\bherself\b/g, "himself").replace(/\bShe\b/g, "He").replace(/\bshe\b/g, "he")
    .replace(/\b([Hh])er\b/g, (m, h, off, s) => (OBJ_NEXT.test(s.slice(off + 3)) ? (h === "H" ? "Him" : "him") : (h === "H" ? "His" : "his")));
}

// A trial's main entry rule can list reasons page code can check (main_inclusion.checks: [{field, min, max}], e.g. a
// kidney clearance range). Returns a plain line for each listed reason the person's own entered value meets; a value
// not entered is never assumed, and a reason with no range is skipped.
const CHECK_WORDS = { age: "age", crcl: "creatinine clearance", egfr: "eGFR", creatinine: "creatinine", weight: "weight" };
export function entryReasonsMet(m, patient) {
  const out = [];
  for (const c of (m && typeof m === "object" && Array.isArray(m.checks) ? m.checks : [])) {
    const v = num(patient?.[c.field]); const lo = num(c.min); const hi = num(c.max);
    if (v === null || !(c.field in CHECK_WORDS) || (lo === null && hi === null)) continue;
    if ((lo !== null && v < lo) || (hi !== null && v > hi)) continue;
    const range = lo !== null && hi !== null ? "is in " + fmt(lo) + "–" + fmt(hi) : lo !== null ? "is " + fmt(lo) + " or more" : "is " + fmt(hi) + " or less";
    out.push(forPerson("Her " + CHECK_WORDS[c.field] + " " + fmt(v) + " " + range + ", one of its listed entry reasons.", patient));
  }
  return out;
}

/** One rule against one patient. Returns {id, verdict, line, quote, source, source_url, dim}. */
export function checkRule(rule, patient) {
  const r = checkRuleRaw(rule, patient);
  return { ...r, line: forPerson(r.line, patient) };
}
// rule.when {field: "sex", value}: the rule applies only to that sex (e.g. JUPITER's women-60+ rule).
// rule.qualifier ("severe, disabling") / rule.allowance: the rule covers only a subset the panel does not ask about,
// so a rule that would keep her out gives Unclear instead; N and U stay as they are.
function checkRuleRaw(rule, patient) {
  const p = patient || {};
  // A rule from a paper that a retraction check (live-sources.js boundRules, CiteGuard Desk) says was retracted: not used.
  if (rule.retracted) {
    const x = typeof rule.retracted === "object" ? rule.retracted : {};
    return { id: rule.id, dim: rule.dim, quote: rule.quote || "", source: rule.source || "", source_url: rule.source_url || "", kind: rule.kind, verdict: "U", retracted: true,
      line: "The paper this rule was quoted from was retracted (per " + (x.by || "a retraction check") + (x.notice ? "; retraction notice doi:" + x.notice : "") + "), so this rule is not used." };
  }
  const w = rule.when && typeof rule.when === "object" ? rule.when : null;
  if (w && w.field === "sex") {
    const want = String(w.value || "").toLowerCase(), who = SEX_WORDS[want] || want;
    const base = { id: rule.id, dim: rule.dim, quote: rule.quote || "", source: rule.source || "", source_url: rule.source_url || "", kind: rule.kind };
    if (!p.sex) return { ...base, verdict: "U", line: "Her sex: not given; this rule applies only to " + who + ": this trial " + ruleWords(rule) + "." };
    if (String(p.sex).toLowerCase() !== want) return { ...base, verdict: "N", line: "This rule applies only to " + who + "; this trial " + ruleWords(rule) + "." };
  }
  const r = checkRuleBase(rule, p);
  if ((rule.qualifier || rule.allowance) && r.verdict === "E") {
    const plain = rule.plain ? cap(ruleWords(rule)) : "This rule covers only some people (" + (rule.qualifier || "see its words") + ")";
    return { ...r, verdict: "U", line: plain.replace(/\.?$/, ".") + " Her doctor can tell." };
  }
  return r;
}
function checkRuleBase(rule, patient) {
  const base = { id: rule.id, dim: rule.dim, quote: rule.quote || "", source: rule.source || "", source_url: rule.source_url || "", kind: rule.kind };
  const p = patient || {};
  if (rule.verified !== true) return { ...base, verdict: "U", line: "This rule's quote was not found word for word in its source, so it is not used." };
  let hit = null; let mine = "";
  if (rule.field in NUMERIC_FIELDS) {
    const a = num(p[rule.field]); const b = num(rule.value);
    if (b === null || !(rule.op in OP_WORDS)) return { ...base, verdict: "U", line: "This rule could not be read as a number." };
    if (a === null) return { ...base, verdict: "U", line: cap(FIELD_WORDS[rule.field]) + ": not given; this trial " + ruleWords(rule) + "." };
    hit = compare(a, rule.op, b);
    mine = cap(FIELD_WORDS[rule.field]) + ": " + fmt(a) + (UNIT_WORDS[rule.field] || "");
  } else if (rule.field === "sex") {
    if (!p.sex) return { ...base, verdict: "U", line: "Her sex: not given; this trial " + ruleWords(rule) + "." };
    const same = String(p.sex).toLowerCase() === String(rule.value).toLowerCase();
    hit = rule.op === "lacks" ? !same : same;
    mine = "She is " + (VALUE_WORDS[String(p.sex).toLowerCase()] || p.sex);
  } else if (LIST_FIELDS.includes(rule.field)) {
    if (rule.field === "conditions" && EVENT_DAYS[rule.value] && !Array.isArray(rule.value)) {
      const tia = tiaOnly(rule, p);
      if (tia) return { ...base, verdict: rule.kind === "exclude" && rule.op !== "lacks" ? "N" : "U", line: tia + "." };
      const ef = eventFor(rule, p); const st = ef.st; const eventMine = (vv, s) => eventMineOf(ef.v, s);
      if (st.has === null) return { ...base, verdict: "U", line: "Her conditions: not given; this trial " + ruleWords(rule) + "." };
      const w = num(rule.within_days);
      let ex;
      if (!st.has) ex = rule.op === "lacks";
      else if (w === null) ex = rule.op !== "lacks";
      else if (st.days === null) return { ...base, verdict: "U", line: eventMine(rule.value, st) + "; this trial " + ruleWords(rule) + ". When was it?" };
      else ex = (st.days <= w) !== (rule.op === "lacks");
      const excluded = rule.kind === "exclude" ? ex : !ex;
      return { ...base, verdict: excluded ? "E" : "N", line: eventMine(rule.value, st) + "; this trial " + ruleWords(rule) + "." };
    }
    const list = lower(p[rule.field]);
    if (!list) return { ...base, verdict: "U", line: (rule.field === "meds" ? "Her medicines" : "Her conditions") + ": not given; this trial " + ruleWords(rule) + "." };
    // A list value means "has any of them".
    const wanted = (Array.isArray(rule.value) ? rule.value : [rule.value]).map((x) => String(x).toLowerCase());
    if (rule.field === "conditions" && wanted.includes("recent_stroke") && !wanted.includes("recent_tia") && coversTia(rule)) wanted.push("recent_tia");
    if (!wanted.length || wanted.some((x) => !x || x === "null" || x === "undefined")) return { ...base, verdict: "U", line: "This rule could not be read." };
    const found = wanted.filter((x) => list.includes(x));
    const has = found.length > 0;
    hit = rule.op === "lacks" ? !has : rule.op === "has" ? has : null;
    if (hit === null) return { ...base, verdict: "U", line: "This rule could not be read." };
    if (rule.field === "meds") mine = has ? "She takes " + valueWords(medsShown(found)) : "She does not take " + valueWords(wanted);
    else if (has) mine = found.map((x) => (COND[x] ? COND[x][0] : "She has " + valueWords(x))).join("; ");
    else mine = wanted.map((x) => (COND[x] ? COND[x][1] : "She does not have " + valueWords(x))).join("; ");
  } else if (QUALITATIVE_FIELDS.includes(rule.field)) {
    return checkQualitative(rule, p, base);
  } else {
    return { ...base, verdict: "U", line: "This kind of rule is not checked by code." };
  }
  const excluded = rule.kind === "exclude" ? hit : !hit;
  return { ...base, verdict: excluded ? "E" : "N", line: mine + "; this trial " + ruleWords(rule) + "." };
}

function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

/**
 * All of a trial's rules against one patient.
 * verdict: "E" if any rule excludes her, else "U" if any rule is unclear, else "N" (no rule found that would have kept her out).
 * deciding: the rules behind the verdict (the excluding ones, else the unclear ones).
 */
export function evaluate(rules, patient) {
  const results = (rules || []).map((r) => checkRule(r, patient));
  const E = results.filter((r) => r.verdict === "E");
  const U = results.filter((r) => r.verdict === "U");
  const verdict = E.length ? "E" : U.length ? "U" : "N";
  return { verdict, deciding: E.length ? E : U.length ? U : [], results };
}

/** Cockcroft-Gault creatinine clearance (mL/min) from age, weight (kg), serum creatinine (mg/dL), sex. For the panel's helper. */
export function cockcroftGault({ age, weight, creatinine, sex }) {
  const a = num(age), w = num(weight), c = num(creatinine);
  if (a === null || w === null || c === null || c <= 0) return null;
  const v = ((140 - a) * w) / (72 * c) * (String(sex).toLowerCase() === "female" ? 0.85 : 1);
  return Math.round(v * 10) / 10;
}

/** Word-for-word check after normalising spaces, dashes, quotes and case. Same rule as the data builder's verifier. */
export function normalizeText(s) {
  return String(s || "").normalize("NFKC").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/\\([<>=^*_\[\]()~#+\-.!|{}])/g, "$1").replace(/\s+/g, " ").trim().toLowerCase();
}
export function quoteIn(quote, text) {
  const q = normalizeText(quote);
  return q.length > 0 && normalizeText(text).includes(q);
}
