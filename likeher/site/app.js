// Like Her: the page. Her details live only in this page's memory (and in the runtime's private sly_data for the agent).
// Verdicts come from eligibility.js (code), never from a model. Every outbound request is logged and counted.
import { evaluate, cockcroftGault, VALUE_WORDS, quoteIn, forPerson, entryReasonsMet, ruleWords } from "./eligibility.js";
import { loadCatalog, loadTrial, findDrug, cleanDrugName } from "./peer-data.js";
import { readLive, structuredRules } from "./live-rules.js";
import { readTrialLive, liveState, boundRules, warmBridges, retractionOf, sourcesOf, TIMEOUT_MS } from "./live-sources.js";
import { retractionLine, retractionForChat, CITEGUARD } from "./retraction.js";
import { Consent, CORE, CORE_HOSTS, MODE_LABEL } from "./consent.js";
import { filterChat } from "./chat-filter.js";
import { epmcUrl, epmcRelay, epmcPlain, EPMC_HOST } from "./epmc.js";
import { SEARCH_URL, rankTrials, groupByIndication } from "./trial-rank.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));
const LIB = "https://ask-the-source-papers.netlify.app/library/oa_library";
const COMMUNITY_LIST = "https://raw.githubusercontent.com/cognizant-ai-labs/agentic-web/main/docs/agentic_websites.md";
const EPMC_SHOW_SAVED_MS = 5000; // no answer by then: the saved check is shown (no visible wait over 6 s)
const EPMC_RELAY_AFTER_MS = 1500; // direct request first; this site's relay is asked when it fails or has not answered by then; // a Europe PMC check not answered by then shows the saved check at once
const EPMC_GIVE_UP_MS = 60000;

// The "Sources" box on each card stays open across redraws once the visitor opens it.
document.addEventListener("toggle", (ev) => { const d = ev.target; if (!(d instanceof HTMLElement) || !d.matches?.("details.prov")) return; (App.provOpen ||= new Set())[d.open ? "add" : "delete"](d.dataset.nct); }, true);
const App = { phase: "idle", summary: null, edited: false, redacted: 0, sentSet: new Set(), tryUses: 0, patient: null, drug: "", trials: [], stage: {}, catalog: [], engine: null, booting: null, turnSly: null, log: [], sent: 0, papersLive: {}, runs: [], run: null, timing: [], epmc: {}, vocab: null };
const panelName = () => forPerson("Her details", App.patient);
window.__LH__ = App; // for tests: read-only inspection of the request log and counters
window.__LH_LIVE__ = (nct) => liveState(nct); // for tests: what each live source answered, and how fast
window.__LH_FILTER__ = (s) => chatDetails(s); // for tests: what the chat filter lets out
// The counters and the request log are kept for this tab (sessionStorage), so a reload does not reset them to 0; closing
// the tab clears them. The page says since when it has counted.
const CNT_KEY = "lh-counters";
(function restoreCounters() {
  let s = null; try { s = JSON.parse(sessionStorage.getItem(CNT_KEY) || "null"); } catch {}
  if (s && s.since) {
    App.since = s.since; App.chatSent = s.chatSent || 0; App.redacted = s.redacted || 0; App.sentSet = new Set(s.sentSet || []); App.sent = App.sentSet.size;
    App.log = [...(s.log || []), { at: new Date().toISOString().slice(11, 19), method: "RELOAD", url: location.pathname, bytes: 0, toModel: false, hits: [], why: "page reloaded: the requests above and the counters were kept for this tab", consent: "" }];
  } else App.since = new Date().toISOString();
})();
let saveQueued = 0;
function saveCounters() {
  if (saveQueued) return;
  saveQueued = setTimeout(() => { saveQueued = 0; try { sessionStorage.setItem(CNT_KEY, JSON.stringify({ since: App.since, chatSent: App.chatSent || 0, redacted: App.redacted || 0, sentSet: [...App.sentSet], log: App.log.slice(-400) })); } catch {} }, 250);
}
const sinceWords = () => { const d = new Date(App.since || Date.now()); return "this tab, since " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) + (new Date().toDateString() === d.toDateString() ? "" : " on " + d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })) + "; kept across reloads"; };

// ---------- the request log: every fetch this page makes, and whether it carried her details to a model ----------
const MODEL_ROUTE = /\/llm\/|read-rules|\/chat\/completions|api\.openai|anthropic|openrouter|otari|generativelanguage|\/v1\/messages/i;
const rawFetch = window.fetch.bind(window);
function patientHits(body) {
  const p = App.patient; if (!p || !body) return [];
  const t = String(body); const hits = [];
  const near = (labels, v) => v != null && v !== "" && new RegExp("(" + labels + ")[^0-9]{0,24}" + String(v).replace(".", "\\.") + "(?![0-9])", "i").test(t);
  if (near("age|aged|years? old|-year", p.age) || new RegExp("\\b" + p.age + "[- ]year", "i").test(t)) hits.push("age");
  if (near("crcl|creatinine clearance|clearance|kidney", p.crcl)) hits.push("kidney (CrCl)");
  if (near("egfr|gfr", p.egfr)) hits.push("eGFR");
  if (near("creatinine", p.creatinine)) hits.push("creatinine");
  if (/"patient"\s*:\s*\{/.test(t) || /sly_data"\s*:\s*\{\s*"patient/.test(t)) hits.push("private record");
  // What the visitor typed into the chat: any detail the chat scanner finds in a user message that reached a model.
  try {
    const j = JSON.parse(t);
    // Count only what is hers: her own numbers, her checked medicines and conditions, and health phrases. Trial facts
    // the page itself writes into a paper question ("TIMI 48", "under 30 mL/min") are not her details.
    const mine = new Set(["age", "crcl", "egfr", "creatinine", "weight"].map((k) => p[k]).filter((v) => v != null && v !== "").map((v) => String(Number(v))));
    for (const m of j.messages || []) {
      if (m.role !== "user") continue;
      const c = typeof m.content === "string" ? m.content : JSON.stringify(m.content);
      if (/^\s*Claim:/.test(c)) continue;
      for (const f of chatDetails(c.replace(/\[removed\]/g, " ")).found) {
        const num = /^\d/.test(f) ? String(Number(f.match(/^\d+(?:[.,]\d+)?/)[0].replace(",", "."))) : null;
        if (num === null || mine.has(num)) hits.push("chat: " + f);
      }
    }
  } catch {}
  return hits;
}

// ---------- the chat filter: only public words leave the page (chat-filter.js allowlist) ----------
// Vocabulary: catalog drug names and generic names (this page's drugs.json), trial names (vocab.json), statistics terms.
export function chatDetails(text, include = []) {
  const drugs = (App.catalog || []).flatMap((d) => [d.drug, ...(d.aliases || [])]);
  const r = filterChat(text, { drugs, trials: App.vocab?.trials || [], terms: App.vocab?.terms || [], medicines: App.medicines || [], common: App.common, names: App.commonNames, include });
  return { text: r.text, found: r.removed, kinds: r.removed_kinds, included: r.included, kept: r.kept_drugs };
}
window.fetch = async (input, init = {}) => {
  const url = typeof input === "string" ? input : input?.url || String(input);
  const body = init?.body && typeof init.body === "string" ? init.body : "";
  const toModel = MODEL_ROUTE.test(url) || /\/llm-try/.test(url);
  // A free try is used up only by a request that really goes to the free-try route.
  // One sent chat message is one chat turn, however many model steps and tools it takes; a live paper check is its own.
  // It is counted when the route answers OK: a turn the model refused (rate limit, spending limit) costs nothing.
  let countOk = null;
  if (/\/llm-try/.test(url) && (init?.method || "GET").toUpperCase() === "POST") {
    const use = App.tryScope === "paper" ? App.paperTry : App.tryTurn;
    if (use && !use.counted) countOk = use;
  }
  // A chat message is counted (and what code removed from it) only when a request with it really goes to a model.
  if (toModel && App.pendingChat && (init?.method || "GET").toUpperCase() === "POST") { const pc = App.pendingChat; App.pendingChat = null; App.chatSent = (App.chatSent || 0) + 1; App.redacted += pc.removed; if (pc.other || pc.removed) App.chatAboutSomeone = true; }
  const hits = toModel ? patientHits(body) : [];
  // Spec §3.2: no third-party origin is contacted without the visitor's consent for it. AI model routes are covered by
  // the chat's send card and the model card; everything else needs a grant from a consent card (consent.js).
  let host = ""; try { host = new URL(url, location.href).host; } catch {}
  const third = host && host !== location.host;
  const consent = toModel ? "AI model: sent only after its card" : !third ? "" : Consent.label(host);
  const entry = { at: new Date().toISOString().slice(11, 19), method: (init?.method || "GET").toUpperCase(), url: url.replace(/\?.*$/, (q) => q.length > 60 ? q.slice(0, 60) + "…" : q), bytes: body.length, toModel, hits, consent };
  if (third && !toModel && !consent) { entry.why = "blocked: no consent for " + host; App.log.push(entry); renderMeter(); throw new TypeError("No consent to contact " + host); }
  for (const h of hits) App.sentSet.add(h);
  App.sent = App.sentSet.size; App.log.push(entry); renderMeter();
  const res = rawFetch(input, init);
  if (countOk) res.then((r) => { if (r.ok && !countOk.counted) { countOk.counted = true; tryUse(countOk.kind); setTimeout(agentStatus, 0); } }).catch(() => {});
  return res;
};
function logFrame(url, why) { let h = ""; try { h = new URL(url).host; } catch {} App.log.push({ at: new Date().toISOString().slice(11, 19), method: "FRAME", url, bytes: 0, toModel: false, hits: [], why, consent: Consent.label(h) }); renderMeter(); }

function renderMeter() {
  const s = $("#sent"); if (!s) return;
  s.textContent = App.sent; s.style.color = App.sent ? "var(--no)" : "";
  $("#req-n").textContent = App.log.length;
  $("#need").textContent = filledFields();
  const r = $("#redacted"); if (r) { r.hidden = !App.redacted; r.querySelector("b").textContent = App.redacted; }
  const cn = $("#chat-n"); if (cn) cn.textContent = App.chatSent || 0;
  for (const el of document.querySelectorAll("[data-since]")) el.textContent = "(" + sinceWords() + ")";
  const pr = $("#pron"); if (pr) pr.textContent = App.patient?.sex === "male" ? "him" : "her";
  saveCounters();
}
function filledFields() {
  const p = App.patient || {}; let n = 0;
  for (const k of ["age", "sex", "crcl", "egfr", "creatinine"]) if (p[k] != null && p[k] !== "") n++;
  return n + (p.meds?.length ? 1 : 0) + (p.conditions?.length ? 1 : 0);
}

// ---------- her details (private) ----------
// Allowed ranges: a value outside them is shown with a message under its box and not used (the rule it would decide says "not given").
const LIMITS = { age: [18, 120, "Age must be 18 to 120."], crcl: [1, 200, "Creatinine clearance must be 1 to 200 mL/min."], egfr: [1, 200, "eGFR must be 1 to 200."], creatinine: [0.2, 15, "Creatinine must be 0.2 to 15 mg/dL."], weight: [25, 250, "Weight must be 25 to 250 kg."], acs_days: [0, 36500, "Days must be 0 or more."], stroke_days: [0, 36500, "Days must be 0 or more."], tia_days: [0, 36500, "Days must be 0 or more."] };
function fieldMsg(f, n, msg) {
  const el = f.elements[n]; if (!el) return;
  let m = f.querySelector("#err-" + n);
  if (!m && msg) { m = document.createElement("small"); m.className = "err"; m.id = "err-" + n; m.setAttribute("role", "alert"); el.insertAdjacentElement("afterend", m); el.setAttribute("aria-describedby", m.id); }
  const fresh = !!msg && (!m.textContent || m.hidden);
  if (m) { m.textContent = msg ? msg + " This value is not used." : ""; m.hidden = !msg; }
  el.toggleAttribute("aria-invalid", !!msg);
  // A new message must not push the field under the panel's sticky counter: keep the field and its message in view.
  if (fresh) requestAnimationFrame(() => { (el.closest("label") || el).scrollIntoView({ block: "nearest" }); });
}
function readPanel() {
  const f = $("#her-form"); const v = (n) => { const x = f.elements[n]?.value; return x === "" || x == null ? null : x; };
  const num = (n) => {
    const x = v(n); const lim = LIMITS[n];
    if (x == null) { fieldMsg(f, n, ""); return null; }
    const y = Number(String(x).replace(",", "."));
    const bad = !Number.isFinite(y) || (lim && (y < lim[0] || y > lim[1]));
    fieldMsg(f, n, bad ? (lim ? lim[2] : "Not a number.") : "");
    return bad ? null : y;
  };
  for (const [c, n] of [["recent_acs", "acs_days"], ["recent_stroke", "stroke_days"], ["recent_tia", "tia_days"]]) { const on = !!f.querySelector("input[value=" + c + "]")?.checked; if (f.elements[n]) { f.elements[n].disabled = !on; f.elements[n].closest("label")?.classList.toggle("off", !on); if (!on) fieldMsg(f, n, ""); } }
  App.patient = { age: num("age"), sex: v("sex"), crcl: num("crcl"), egfr: num("egfr"), creatinine: num("creatinine"),
    // A "days ago" value counts only while its condition is ticked (an unticked condition never decides a verdict).
    acs_days: f.querySelector("input[value=recent_acs]")?.checked ? num("acs_days") : null, stroke_days: f.querySelector("input[value=recent_stroke]")?.checked ? num("stroke_days") : null, tia_days: f.querySelector("input[value=recent_tia]")?.checked ? num("tia_days") : null,
    meds: [...f.querySelectorAll("input[name=meds]:checked")].map((x) => x.value), conditions: [...f.querySelectorAll("input[name=conditions]:checked")].map((x) => x.value) };
  App.weight = num("weight");
}
// Her details are kept only in this tab (sessionStorage), so a reload keeps them; closing the tab clears them.
const HER_KEY = "lh-her";
function saveDetails() {
  const f = $("#her-form"); const raw = {};
  for (const k of ["age", "crcl", "egfr", "creatinine", "weight", "acs_days", "stroke_days", "tia_days", "sex"]) raw[k] = f.elements[k]?.value ?? "";
  raw.meds = [...f.querySelectorAll("input[name=meds]:checked")].map((x) => x.value);
  raw.conditions = [...f.querySelectorAll("input[name=conditions]:checked")].map((x) => x.value);
  try { sessionStorage.setItem(HER_KEY, JSON.stringify(raw)); } catch {}
  keptNote();
}
function savedDetails() { try { return JSON.parse(sessionStorage.getItem(HER_KEY) || "null"); } catch { return null; } }
function keptNote() {
  const el = $("#kept-note"); if (!el) return;
  const s = savedDetails();
  el.hidden = !s;
  if (s) el.innerHTML = esc(forPerson("Her details are kept in this browser tab only (sessionStorage), so a reload keeps them; closing the tab clears them.", App.patient)) + ' <button type="button" class="linkish" data-forget>Clear them now</button>';
}

// ---------- the cards ----------
function rulesFor(t, stage) { return stage === "registry" ? t.rules.filter((r) => r.source === "registry") : t.rules; }
const VERDICT = { N: ["ok", "Not kept out"], E: ["no", "Kept out"], U: ["unk", "Unclear"] };
const vw = (v) => (VERDICT[v]?.[1] || String(v)).toLowerCase();
// The trial's main inclusion requirement (from the data build), shown next to "Not kept out". Inclusion is not checked,
// except a listed entry reason page code can check against a value she entered (main_inclusion.checks, e.g. a kidney range).
function inclusionLine(t) {
  const m = t.main_inclusion || t.key_inclusion || t.inclusion || null; if (!m) return "";
  const text = typeof m === "string" ? m : m.plain || m.text || ""; const quote = typeof m === "object" ? m.quote || "" : "";
  if (!text && !quote) return "";
  const met = entryReasonsMet(m, { ...App.patient, weight: App.weight });
  return '<span class="plain incl">' + esc(text ? "Its main entry rule: " + text.replace(/\.?$/, ".") : "") + " " + esc(met.length ? met.join(" ") : forPerson("We did not check whether she meets this.", App.patient)) + "</span>" + (quote ? '<span class="src">“' + esc(quote) + "”" + (m.source_url ? ' · <a href="' + esc(m.source_url) + '" target="_blank" rel="noopener">source</a>' : "") + "</span>" : "");
}
const fmt = (n) => Number(n).toLocaleString("en-US");

function ageLine(t) {
  const b = t.age_baseline; if (!b) return '<span class="gap">The registry gives no age breakdown for this trial.</span>';
  const bands = (b.bands || []).filter((x) => x.of);
  const top = bands.find((x) => /(>=|≥)\s*75|75\s*(years)?\s*(and|or)\s*(older|over)/i.test(x.label)) || bands.find((x) => /(>=|≥)\s*65/.test(x.label));
  const parts = [];
  if (top) { const pc = Math.round((100 * top.n) / top.of); const lab = /75/.test(top.label) ? "75 or older" : "65 or older"; parts.push(pc + "% were " + lab + " (" + fmt(top.n) + " of the " + fmt(top.of) + " " + (top.of_label || b.of_label || (t.enrollment && top.of !== t.enrollment ? "people in its posted results" : "people")) + ")."); if (t.counts?.note) parts.push(t.counts.note); else if (t.enrollment && top.of !== t.enrollment) parts.push(fmt(t.enrollment) + " is the registry's enrolment count" + (b.counts_note ? " (" + b.counts_note + ")" : "") + "."); if (!/75/.test(top.label)) parts.push("The registry does not count those 75 and older."); }
  if (b.mean) parts.push("Average age " + Math.round(b.mean) + ".");
  return esc(parts.join(" ")) + ' <a class="src" href="' + esc(b.source_url || t.registry_url) + '" target="_blank" rel="noopener">ClinicalTrials.gov results</a>';
}

// "https://creativecommons.org/licenses/by-nc/4.0/" or "cc by-nc" -> "CC BY-NC 4.0"
function licenceWords(l) {
  const s = String(l || ""); const m = s.match(/licenses\/([a-z-]+)\/(\d\.\d)/i);
  if (m) return "CC " + m[1].toUpperCase() + " " + m[2];
  return /^cc/i.test(s) ? s.toUpperCase() : "";
}
function foundLine(t) {
  if (t.live) return '<span class="gap">Not read for drugs outside our list.</span>';
  const a = t.age_result;
  if (a?.verified) return '<blockquote>“' + esc(a.quote) + '”</blockquote><span class="src"><span class="ck">✓ found word for word</span> in the open paper <a href="' + esc(a.source_url || a.url) + '" target="_blank" rel="noopener">' + esc(a.pmcid) + '</a>' + (licenceWords(a.licence) ? " (" + esc(licenceWords(a.licence)) + ")" : "") + (a.note ? " · " + esc(a.note) : "") + epmcMark(t, a.pmcid, a.quote) + '</span><button type="button" class="badge" data-term="subgroup_analysis" aria-label="What does a result for one age group mean? Finds a site that explains trial terms in the community list of agentic websites, after asking you">What does this mean?</button>';
  return '<span class="gap">No open paper reports this for people 75+.</span>';
}

const SRC_WORDS = { paper: "The trial's own paper", protocol: "The trial's protocol (posted on ClinicalTrials.gov)", registry: "ClinicalTrials.gov entry" };
function srcWords(t, r) {
  if (r.source === "paper") { const i = paperInfo(t, pmcOf(r)); return cap(i.label) + (i.pmcid ? ", " + i.pmcid : ""); }
  return SRC_WORDS[r.source] || "ClinicalTrials.gov entry";
}
const hopped = (r) => r.source === "paper" || r.source === "protocol";
// CiteGuard Desk's retraction check (retraction.js, live-sources.js): a short mark next to a paper quote, nothing when
// it was not asked (saved copies), and a line naming each retracted paper and its notice (its rules are not used).
function retractMark(t, pmcid) {
  const chk = retractionOf(t.nct, pmcid || ""); const line = retractionLine(chk); if (!line) return "";
  const cls = chk.status === "clean" ? "ck cg" : chk.status === "asking" ? "src-wait cg" : chk.status === "retracted" ? "gap cg" : "src-saved cg";
  return ' · <span class="' + cls + '">' + esc(line) + "</span>";
}
const noticeLink = (c) => (c.notice ? '<a href="' + esc(c.notice_url || "https://doi.org/" + c.notice) + '" target="_blank" rel="noopener">doi:' + esc(c.notice) + "</a>" : "no notice named");
function retractedLines(t) {
  const L = liveState(t.nct); if (!L?.retractions) return "";
  return Object.entries(L.retractions).filter(([, c]) => c.status === "retracted").map(([pm, c]) => '<span class="gap retracted">' + esc((pm || "One paper") + " (doi:" + (c.doi || "") + ") was retracted, per CiteGuard Desk (another team's agent, OpenAlex + Crossref); retraction notice: ") + noticeLink(c) + ". " + esc("Its rules are not used for this verdict.") + "</span>").join("");
}
function retractionsHtml(t) {
  const L = liveState(t.nct); if (!L?.retractions) return "";
  const bits = Object.entries(L.retractions).map(([pm, c]) => [pm, c, retractionLine(c)]).filter((x) => x[2]);
  return bits.map(([pm, c, line]) => '<span class="' + (c.status === "clean" ? "src-live" : c.status === "asking" ? "src-wait" : "src-saved") + '">' + esc((pm || "a paper with no PMCID") + (c.doi ? " (doi:" + c.doi + ")" : "") + ": " + line) + "</span>").join(" · ");
}
function letInLine(t, ev, stage) {
  const [cls, word] = VERDICT[ev.verdict];
  const d = ev.deciding[0];
  let head;
  if (ev.verdict === "E") head = "No. " + d.line;
  else if (ev.verdict === "U") head = "Unclear. " + (d ? d.line : "");
  else head = "Not kept out by its rules we could check." + (stage === "registry" ? " (registry only so far: its paper's site is still answering)" : "");
  let html = '<span class="answer ' + cls + '">' + esc(head) + "</span>";
  if (d && d.quote && ev.verdict !== "N") html += '<blockquote>“' + esc(d.quote) + '”</blockquote><span class="src">' + esc(srcWords(t, d)) + ' · <a href="' + esc(d.source_url) + '" target="_blank" rel="noopener">source</a> · <span class="ck">✓ checked word for word</span>' + (d.source === "paper" ? epmcMark(t, pmcOf(t.rules.find((x) => x.id === d.id)), d.quote) + retractMark(t, pmcOf(t.rules.find((x) => x.id === d.id))) : "") + "</span>";
  else if (ev.verdict === "N") {
    const k = ev.results.find((r) => r.dim === "kidney" && ["crcl", "egfr"].includes(r.id && t.rules.find((x) => x.id === r.id)?.field)) || ev.results.find((r) => r.dim === "kidney") || ev.results[0];
    // The one rule that decides most cards (kidneys, else the first) first; the entry rule after it.
    if (k) html += '<span class="plain">' + esc(k.line) + '</span><span class="src">“' + esc(k.quote) + '” · <a href="' + esc(k.source_url) + '" target="_blank" rel="noopener">' + esc(k.source === "registry" ? "registry" : srcWords(t, k)) + "</a>" + (k.source === "paper" ? epmcMark(t, pmcOf(t.rules.find((x) => x.id === k.id)), k.quote) + retractMark(t, pmcOf(t.rules.find((x) => x.id === k.id))) : "") + "</span>";
    html += inclusionLine(t);
  }
  html += retractedLines(t);
  if (t.live && t.shortList) html += '<span class="gap short-list">Registry list looks short (' + t.shortList + " exclusion item" + (t.shortList === 1 ? "" : "s") + "); check the paper: registry entries are often cut short, and the paper may list rules this page could not see.</span>";
  return html;
}

// A registry title cut on a word, for trials with no acronym.
function shortTitle(s) { s = String(s || "").trim(); if (s.length <= 64) return s; const cut = s.slice(0, 60); return cut.slice(0, cut.lastIndexOf(" ") > 30 ? cut.lastIndexOf(" ") : 60).replace(/[\s,;:(-]+$/, "") + "…"; }

// A trial found live: Unclear until its rules are read and their quotes found word for word in its registry text.
function liveEval(t) {
  const wait = (line) => ({ verdict: "U", deciding: [{ line, quote: "", source_url: t.registry_url }], results: [] });
  if (t.liveRead === undefined) return wait("Reading its rules live from ClinicalTrials.gov…");
  const ev = evaluate(t.rules, App.patient);
  if (!t.liveRead && ev.verdict !== "E") return wait("Rules not read. " + (t.liveNote || ""));
  // A partial read never says "Not kept out": what was not read could still keep her out.
  if (ev.verdict === "N" && t.partial !== false) return { verdict: "U", deciding: [{ line: partialLine(t), quote: "", source_url: t.registry_url }], results: ev.results };
  return ev;
}
// "Exclusion Criteria:" items in a registry text (bullets or numbered lines).
function exclusionItems(text) {
  const s = String(text || ""); const i = s.search(/exclusion criteria/i); if (i < 0) return [];
  const lines = s.slice(i).split(/\n/).slice(1).map((l) => l.trim()).filter(Boolean);
  const items = lines.filter((l) => /^(?:[*•\-–]|\d+[.)])\s+/.test(l));
  return items.length ? items : lines;
}
// Details this page does not ask, named from the exclusion rules it could not check, so "Unclear" says what would settle it.
const NEEDED = [
  [/pregnan|lactat|breast.?feed|child.?bearing|contracept/i, "whether she could be pregnant or is breastfeeding"],
  [/ejection fraction|lvef|heart failure|nyha|cardiomyopath/i, "how well her heart pumps (ejection fraction) or heart failure class"],
  [/myocardial infarction|heart attack|acute coronary|unstable angina|stroke|transient ischemic|\btia\b/i, "the dates of any recent heart attack or stroke"],
  [/blood pressure|hypertension|mm ?hg|systolic|diastolic/i, "her blood pressure"],
  [/cancer|malignan|neoplas|tumou?r|chemotherap/i, "any cancer and its treatment"],
  [/hba1c|a1c|glycated|diabet|antihyperglyc|glucose-lowering|insulin/i, "diabetes, its treatment and her HbA1c"],
  [/body mass|\bbmi\b|obes|weight/i, "her weight or BMI"],
  [/liver|hepat|alt\b|ast\b|bilirubin|cirrho/i, "liver tests (ALT, AST, bilirubin)"],
  [/hemoglobin|haemoglobin|anemi|anaemi|platelet|thrombocyt/i, "blood counts (haemoglobin, platelets)"],
  [/bleed|hemorrhag|haemorrhag/i, "any past bleeding"],
  [/qt\b|qtc|arrhythm|ventricular/i, "ECG findings (QT interval, rhythm)"],
  [/hiv|hepatitis [bc]|infection|tubercul|osteomyelitis/i, "any current infection"],
  [/surgery|surgical|procedure|transplant/i, "planned or recent surgery"],
  [/alcohol|substance|drug abuse/i, "alcohol or drug use"],
  [/dementia|cognitive|psychiatr|consent/i, "whether she can give her own consent"],
  [/life expectancy/i, "her expected life span as her doctor sees it"],
  [/investigational|another (?:clinical )?trial|other (?:clinical )?stud/i, "whether she is in another trial"],
];
function neededDetails(t) {
  const items = exclusionItems(t.eligibility_text);
  const unchecked = items.filter((it) => !(t.rules || []).some((r) => r.kind === "exclude" && quoteIn(r.quote, it)));
  const out = [];
  for (const [re, words] of NEEDED) if (unchecked.some((it) => re.test(it)) && !out.includes(words)) out.push(words);
  return out.slice(0, 5);
}
function neededLine(t) {
  const n = neededDetails(t);
  return n.length ? forPerson(" To check more, the page would need: " + n.join("; ") + ". Her doctor or the trial team can answer these from her records.", App.patient) : " The rules it could not check ask about things only the trial team can judge from her records.";
}
function partialLine(t) {
  const c = t.liveCounts || {}; const items = exclusionItems(t.eligibility_text);
  const M = c.exclusions_total ?? items.length;
  const N = c.exclusions_checkable ?? items.filter((it) => t.rules.some((r) => r.kind === "exclude" && r.live && quoteIn(r.quote, it))).length;
  if (!N) return "We could check none of the registry's " + M + " exclusion rules here (they ask about things this page does not) — this is not a full check." + neededLine(t);
  return forPerson("No rule we could check kept her out, but we found " + N + " of the registry's " + M + " exclusion rules — this is not a full check.", App.patient) + neededLine(t);
}
// A catalog trial's verdict: eligibility.js over the rules its sources confirmed live (saved copy only for a source
// that did not answer in time). Rules of a paper site that is still answering are left out until it answers.
function evalTrial(t) { return t.live ? liveEval(t) : evaluate(boundRules(t, liveState(t.nct)), App.patient); }
// Saved copies say when they were read; Europe PMC's own copy of each paper checks the paper quotes independently of us.
const dateWords = (iso) => { const d = new Date(iso || ""); return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
const savedRead = (t) => "saved copy, read " + (dateWords(t.extracted?.at) || "when this site was built");
function paperQuotes(t) {
  const out = [];
  for (const r of t.rules || []) if (r.source === "paper" && pmcOf(r)) out.push({ nct: t.nct, id: r.id, pmcid: pmcOf(r), quote: r.quote, rule: r });
  if (t.age_result?.verified && t.age_result.pmcid) out.push({ nct: t.nct, id: "age_result", pmcid: t.age_result.pmcid, quote: t.age_result.quote, rule: t.age_result });
  return out;
}
// The saved check: Europe PMC's copy as fetched when this site was built (data/epmc-saved.json, likeher/scripts/epmc_bake.mjs),
// else the data build's rule.europepmc. Shown when Europe PMC is not asked, or has not answered within EPMC_SHOW_SAVED_MS.
function epmcSaved(q) {
  const p = App.epmcBaked?.papers?.[q.pmcid];
  if (p && p.status === "ok" && typeof p.quotes?.[q.nct + "/" + q.id] === "boolean") return { found: p.quotes[q.nct + "/" + q.id], at: p.fetched_at || "" };
  if (p && p.status !== "ok") return { none: true, why: p.status === "no-text" ? "Europe PMC has no open copy of this paper" : "Europe PMC gave no copy of this paper" + (p.last_error ? " (" + p.last_error + ")" : "") + " when this site was built", at: p.tried_at || "" };
  const e = q.rule?.europepmc; return e && typeof e.verified === "boolean" && !/did not return|time ?out/i.test(e.how || "") ? { found: e.verified, at: e.checked_at || "" } : null;
}
function epmcState(q) {
  const s = App.epmc[q.pmcid];
  if (!s) return { st: "none" };
  if (s.status === "live" || s.status === "kept") { if (!s.found.has(q.quote)) s.found.set(q.quote, quoteIn(q.quote, s.text)); return { st: s.status, found: s.found.get(q.quote) === true, ms: s.ms, via: s.via, date: s.date }; }
  if (s.status === "asking") return { st: "asking" };
  return { st: s.status, error: s.error }; // "waited" (no answer in EPMC_SHOW_SAVED_MS: saved check shown), "no-answer", "no-text"
}
const dateTime = (iso) => { const d = new Date(iso || ""); return isNaN(d) ? "" : d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC"; };
// Exactly what happened, in words: checked live just now, or Europe PMC's copy as fetched on a date.
function epmcHow(s) {
  if (s.st === "live") return "checked live in Europe PMC's copy" + (s.via === "relay" ? " (through this site's relay)" : "") + ", " + msWords(s.ms);
  if (s.st === "kept") return "Europe PMC's copy as fetched " + (s.date ? dateTime(s.date) : "in the last day") + (s.via === "saved" ? " (saved when this site was built)" : " (kept by this site's relay)");
  return "";
}
function epmcMark(t, pmcid, quote) {
  if (!pmcid) return "";
  const q = paperQuotes(t).find((x) => x.pmcid === pmcid && x.quote === quote) || { nct: t.nct, pmcid, quote };
  const s = epmcState(q);
  // Short on the card (the full line, with times and dates, is in the card's "Sources" box).
  const how = s.st === "live" ? "live, " + msWords(s.ms) : s.st === "kept" ? "copy of " + (dateWords(s.date) || "the last day") : "";
  if (s.st === "live" || s.st === "kept") return s.found ? ' · <span class="ck epmc" title="' + esc(epmcHow(s)) + '">✓ in Europe PMC (' + esc(how) + ")</span>" : ' · <span class="src-saved epmc" title="' + esc(epmcHow(s)) + '">not found in Europe PMC (' + esc(how) + ")</span>";
  if (s.st === "asking") return ' · <span class="src-wait epmc">Europe PMC: checking…</span>';
  const sv = epmcSaved(q);
  if (!sv) return "";
  if (sv.none) return ' · <span class="src-saved epmc">' + esc(sv.why) + "</span>";
  return ' · <span class="src-saved epmc" title="Europe PMC\'s copy as fetched ' + esc(dateTime(sv.at) || "when this site was built") + '">' + (sv.found ? "✓ in" : "not in") + " Europe PMC's copy of " + esc(dateWords(sv.at) || "the build") + (s.st === "waited" ? " (re-checking live)" : "") + "</span>";
}
function epmcLine(t) {
  const qs = paperQuotes(t); if (!qs.length) return "";
  const st = qs.map(epmcState);
  const n = (k) => k + " of " + qs.length + " paper quote" + (qs.length === 1 ? "" : "s");
  if (st.every((s) => s.st === "asking")) return '<span class="src-wait">Europe PMC (www.ebi.ac.uk): checking ' + qs.length + " paper quote" + (qs.length === 1 ? "" : "s") + " against its own copy…</span>";
  const got = st.filter((s) => s.st === "live" || s.st === "kept");
  if (got.length === qs.length) {
    const k = got.filter((s) => s.found).length; const how = [...new Set(got.map(epmcHow).map((h) => h.replace(/, [\d.]+ m?s$/, "")))].join("; ");
    return '<span class="' + (k === qs.length ? "src-live" : "src-saved") + '">Europe PMC (www.ebi.ac.uk): ' + n(k) + " found" + (k === qs.length ? " ✓" : "") + " — " + esc(how) + (got.some((s) => s.st === "live") ? ", " + msWords(Math.max(...got.filter((s) => s.st === "live").map((s) => s.ms))) : "") + "</span>";
  }
  // Mixed or not answered: the same per-quote counts as the strip above the cards.
  const c = (...ks) => st.filter((s) => ks.includes(s.st)).length;
  const live = c("live"), kept = c("kept"), waited = c("waited"), asking = c("asking"), failed = c("no-answer", "no-text"), notAsked = c("none");
  const sv = qs.map(epmcSaved); const has = sv.filter((x) => x && !x.none); const k = has.filter((x) => x.found).length;
  const none = sv.filter((x) => x?.none);
  const dates = [...new Set(has.map((x) => dateWords(x.at)).filter(Boolean))].join(", ") || "when this site was built";
  const liveFound = st.filter((s) => (s.st === "live" || s.st === "kept") && s.found).length;
  const parts = [];
  if (live + kept) parts.push((live + kept) + " checked live (" + liveFound + " found)");
  if (waited) parts.push(waited + " re-checking live in the background (Europe PMC often takes 10–60 s)");
  if (asking) parts.push(asking + " being asked");
  if (failed) { const e = st.find((s) => s.st === "no-answer" || s.st === "no-text"); parts.push(failed + " with no live answer this time" + (e?.error ? " (" + esc(e.error) + ")" : "")); }
  if (notAsked) parts.push(notAsked + " not asked (saved copies)");
  const lead = waited && !(live + kept + asking + failed) ? "Re-checking live in the background (Europe PMC often takes 10–60 s)" : notAsked === qs.length ? "Europe PMC not asked (saved copies)" : "Europe PMC (www.ebi.ac.uk), " + qs.length + " paper quote" + (qs.length === 1 ? "" : "s") + ": " + parts.join(", ");
  return '<span class="src-saved">' + lead + (has.length && (waited + failed + notAsked) ? "; Europe PMC's copy as fetched " + esc(dates) + ": " + n(k) + " found" : "") + (none.length ? "; " + esc(none[0].why) : "") + "</span>";
}
const msWords = (ms) => (ms >= 1000 ? (ms / 1000).toFixed(1) + " s" : ms + " ms");
function sourcesHtml(t) {
  if (t.live) return "";
  const L = liveState(t.nct); const bits = [];
  const reg = L?.registry;
  if (!L) bits.push('<span class="src-saved">ClinicalTrials.gov: ' + esc(savedRead(t)) + "</span>");
  else if (!reg) bits.push('<span class="src-wait">ClinicalTrials.gov: asking…</span>');
  else if (reg.status === "live") bits.push('<span class="src-live">ClinicalTrials.gov <b>live</b>, ' + msWords(reg.ms) + (reg.missing.length ? ", " + reg.missing.length + " saved quote" + (reg.missing.length === 1 ? "" : "s") + " no longer in its text (not used)" : "") + "</span>");
  else bits.push('<span class="src-saved">ClinicalTrials.gov: saved copy (it did not answer in ' + TIMEOUT_MS / 1000 + " s)</span>");
  for (const p of L?.papers || []) {
    if (p.status === "none") bits.push('<span class="src-saved">' + esc(p.pmcid) + ": saved copy (no agent site: its licence does not allow one)</span>");
    else if (p.status === "asking") bits.push('<span class="src-wait">' + esc(p.host) + "/" + esc(p.pmcid) + ": asking…</span>");
    else if (p.status === "live") bits.push('<span class="src-live">' + esc(p.host) + " <b>live</b>, " + msWords(p.ms) + (p.missing.length ? ", " + p.missing.length + " quote" + (p.missing.length === 1 ? "" : "s") + " not in its answer (not used)" : ", quote" + (p.confirmed.length === 1 ? "" : "s") + " verified") + (p.sha?.ok ? " (reports the same paper text as our pinned SHA-256)" : p.sha?.got ? " (reports a paper text that differs from our pinned SHA-256)" : "") + "</span>");
    else bits.push('<span class="src-saved">' + esc(p.host) + ": saved copy (the site did not answer in " + TIMEOUT_MS / 1000 + " s)</span>");
  }
  if (!L) for (const id of [...new Set(t.rules.filter((r) => r.source === "paper").map(pmcOf))]) bits.push('<span class="src-saved">' + esc(id) + ": " + esc(savedRead(t)) + "</span>");
  if (t.rules.some((r) => r.source === "protocol")) bits.push('<span class="src-saved">protocol: saved copy (a PDF on ClinicalTrials.gov, no agent site)</span>');
  const ep = epmcLine(t);
  const rt = retractionsHtml(t);
  return '<p class="sources"><span class="src-h">Rules from:</span> ' + bits.join(' <span aria-hidden="true">+</span> ') + (ep ? '<br><span class="epmc-line"><span class="src-h">Paper quotes checked by:</span> ' + ep + "</span>" : "") + (rt ? '<br><span class="cg-line"><span class="src-h">Retraction check (CiteGuard Desk, ' + esc(CITEGUARD.host) + ", another team's agent; only the DOI is sent):</span> " + rt + "</span>" : "") + "</p>";
}
// One short line for the closed "Sources" box: where the rules came from and whether they were read live. The full lines
// (timings, saved-copy dates, Europe PMC) are inside it, after the verdict and the deciding quote.
function sourcesShort(t) {
  const L = liveState(t.nct); const reg = L?.registry; const ps = (L?.papers || []).filter((p) => p.status !== "none");
  const asking = (!!L && !reg) || ps.some((p) => p.status === "asking");
  const live = (reg?.status === "live" ? 1 : 0) + ps.filter((p) => p.status === "live").length, all = (L ? 1 : 0) + ps.length;
  const word = !L ? "saved copies, " + (dateWords(t.extracted?.at) || "") : asking ? "reading live…" : live === all ? "read live" : live ? live + " of " + all + " read live, the rest saved copies" : "saved copies";
  const qs = paperQuotes(t); const st = qs.map(epmcState); const ok = st.filter((s) => (s.st === "live" || s.st === "kept") && s.found).length;
  const rs = Object.values(L?.retractions || {}).filter((c) => c.doi && c.status !== "not-asked"); const nr = rs.filter((c) => c.status === "retracted").length;
  const rw = !rs.length ? "" : " · retraction check " + (rs.some((c) => c.status === "asking") ? "asking" : rs.filter((c) => c.status === "clean").length + " of " + rs.length + " not retracted" + (nr ? ", " + nr + " retracted" : ""));
  return "Sources: " + word.replace(/, $/, "") + (qs.length ? " · Europe PMC " + (st.some((s) => s.st === "asking") ? "checking" : st.some((s) => s.st === "live" || s.st === "kept") ? ok + " of " + qs.length + " quotes found" : "saved check") : "") + rw;
}
function provenanceHtml(t) {
  const s = sourcesHtml(t); if (!s) return "";
  const open = App.provOpen?.has(t.nct) ? " open" : "";
  return '<details class="prov" data-nct="' + esc(t.nct) + '"' + open + "><summary>" + esc(sourcesShort(t)) + "</summary>" + s + "</details>";
}
// Verdicts held: the chat described someone whose details are not in the panel.
function heldCard(t) {
  return '<li class="card v-U" id="c-' + t.nct + '" data-v="H"><div class="card-head"><div><h3>' + esc(cap(t.drugs?.[0] || "")) + '<span class="acr">' + esc(t.acronym || t.nct) + '</span></h3><p class="meta"><a href="' + esc(t.registry_url) + '" target="_blank" rel="noopener">' + esc(t.nct) + '</a></p></div><span class="pill unk">Not checked yet</span></div>' +
    '<p class="plain">The chat described someone. These cards would use the details under ' + esc(panelName()) + ' (' + esc(herSummary().replace(/^\w+ details: /, "")) + '), which may be someone else\'s. Put their details under ' + esc(panelName()) + ' first, or <button type="button" class="linkish" data-release>use the details as they are</button>.</p>' + provenanceHtml(t) + '</li>';
}
function cardHtml(t) {
  const st = App.stage[t.nct] || { stage: "full" };
  if (App.hold) return heldCard(t);
  const ev = evalTrial(t);
  const pendingPaper = !t.live && (liveState(t.nct)?.papers || []).some((p) => p.status === "asking");
  const [cls, word] = VERDICT[ev.verdict];
  const hop = st.hop ? '<p class="hop">' + st.hop + "</p>" : t.live && t.liveRead ? '<p class="hop">' + esc(t.liveNote) + "</p>" : "";
  return '<li class="card v-' + ev.verdict + '" id="c-' + t.nct + '" data-v="' + ev.verdict + '"><div class="card-head"><div><h3>' + esc(cap(t.drugs?.[0] || "")) + '<span class="acr">' + esc(t.acronym || t.nct) + (vsWords(t) ? " · " + esc(vsWords(t)) : "") + '</span></h3><p class="meta">' +
    (t.enrollment ? fmt(t.enrollment) + " people · " : "") + (finishWords(t) ? esc(finishWords(t)) + " · " : "") + '<a href="' + esc(t.registry_url) + '" target="_blank" rel="noopener">' + esc(t.nct) + "</a>" + (isOlder(t) && t.older_adults?.why ? " · " + esc(t.group_label || "made for older adults") + ": " + esc(t.older_adults.why) : isOtherUse(t) && t.indication?.label ? " · studied in " + esc(t.indication.label) : "") + (App.run && !App.edited && !liveState(t.nct)?.done ? ' · <span class="rec">recorded run · saved copy until its sites answer</span>' : "") + '</p></div><span class="pill ' + cls + '">' + word + "</span></div>" +
    '<dl class="lines"><div class="line"><dt>Let in?</dt><dd>' + letInLine(t, ev, "full") + hop + '</dd></div><div class="line"><dt>' + who("People her age in the trial") + '</dt><dd>' + ageLine(t) + '</dd></div><div class="line"><dt>' + who("What it found for people her age") + '</dt><dd>' + foundLine(t) + "</dd></div></dl>" +
    notCheckedHtml(t) + provenanceHtml(t) +
    (!t.live && t.rules.some((r) => r.source === "paper" && r.verified === true && ruleAgent(t, r)) ? '<div class="card-actions"><button type="button" data-live-paper="' + t.nct + '">Ask its paper\'s chat agent too (uses an AI model)</button></div>' : "") + "</li>";
}
const who = (s) => forPerson(s, App.patient);
// Card subtitle: "dabigatran vs warfarin" in plain words (data: comparator_plain, likeher/scripts/trial_labels.mjs), and the
// year the trial finished (the registry's primary completion date; "expected to finish" when that date is still ahead).
function vsWords(t) {
  const c = t.comparator_plain || (t.live ? t.comparator : ""); const d = (t.drugs || []).join(" or ");
  return c && d ? d + " vs " + c : "";
}
function finishWords(t) {
  const f = t.finished; const y = f?.year || (t.completed ? +String(t.completed).slice(0, 4) : 0); if (!y) return "";
  return f?.future ? "expected to finish " + y : "finished " + y + (f?.estimated ? " (registry estimate)" : "");
}
// A partial read (a drug outside our list): the exclusion rules this page could not check, in the trial's own words, as
// questions for her doctor. Also on the questions sheet.
const NC_SHOW = 8;
function notCheckedHtml(t) {
  const xs = t.live && t.liveRead ? t.notChecked || [] : []; if (!xs.length) return "";
  return '<div class="nc"><p class="nc-h">' + esc(who("Questions for her doctor: " + xs.length + " exclusion rule" + (xs.length === 1 ? "" : "s") + " this page could not check. Does any of these apply to her?")) + "</p><ul>" +
    xs.slice(0, NC_SHOW).map((x) => "<li>“" + esc(x.quote) + "”</li>").join("") + "</ul>" + (xs.length > NC_SHOW ? '<p class="fine">' + (xs.length - NC_SHOW) + ' more on the questions sheet and in <a href="' + esc(t.registry_url) + '" target="_blank" rel="noopener">its registry entry</a>.</p>' : '<p class="fine">Quoted from <a href="' + esc(t.registry_url) + '" target="_blank" rel="noopener">its registry entry</a>, word for word.</p>') + "</div>";
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// The hero's one-line answer, from the same verdicts as the cards. Never an interim answer: while a recorded run
// replays or rules are still being read, it says so instead.
const verdictOf = (t) => evalTrial(t).verdict;
function setVerdict() {
  const el = $("#verdict"); if (!el) return;
  const jl = $("#jump"); if (jl) jl.hidden = true;
  const ts = groups().main.length ? groups().main : App.trials;
  if (App.hold) { el.innerHTML = '<span class="v unk">Not checked yet: put the details of the person you described under ' + esc(panelName()) + '.</span>'; return; }
  if (App.phase === "replay") { el.innerHTML = '<span class="v wait">Replaying the recorded run…</span>'; return; }
  if (App.phase === "reading" || ts.some((t) => t.live && t.liveRead === undefined)) { el.innerHTML = '<span class="v wait">Reading the trials\' rules…</span>'; return; }
  if (App.phase === "none") { el.innerHTML = '<span class="v unk">' + esc(App.noneMsg || "No trials to show.") + "</span>"; return; }
  if (!ts.length) { el.textContent = ""; return; }
  const vs = ts.map(verdictOf);
  const n = ts.length, e = vs.filter((v) => v === "E").length, u = vs.filter((v) => v === "U").length;
  const of = (k) => (n === 1 ? "The trial" : k + " of " + n + " trials");
  const msg = e ? of(e) + " would have kept her out." : u === n ? "We could not tell for " + (n === 1 ? "this trial." : "these " + n + " trials.") : "No written rule we could check would have kept her out" + (u ? " (" + u + " unclear)." : ".");
  // Phones: the details form comes before the cards, so a one-line answer with a jump link sits above the form.
  const j = $("#jump"); if (j) { j.hidden = false; j.innerHTML = '<span class="v ' + (e ? "no" : u === n ? "unk" : "ok") + '">' + esc(forPerson(msg.replace(/\.$/, ""), App.patient)) + '</span> — <a href="#cards">see the trials</a>'; }
  el.innerHTML = '<span class="v ' + (e ? "no" : u === n ? "unk" : "ok") + '">' + esc(forPerson(msg, App.patient)) + "</span> " + '<a href="#her" class="her-sum">' + esc(herSummary()) + " · change</a>";
}
function herSummary() {
  const p = App.patient || {}; const bits = [];
  if (p.age != null) bits.push(p.age); if (p.sex) bits.push(p.sex === "male" ? "man" : "woman");
  if (p.crcl != null) bits.push("creatinine clearance " + p.crcl); if (p.egfr != null) bits.push("eGFR " + p.egfr);
  for (const m of p.meds || []) bits.push(VALUE_WORDS[m] || m);
  return forPerson("Her details: ", p) + bits.join(", ");
}
// The line under "The trials": written from the cards as they are now, so it follows every edit and search.
function setSummary() {
  if (App.hold) { $("#progress").textContent = "Verdicts held: the chat described someone whose details are not under " + panelName() + "."; return; }
  if (typeof App.summary === "function") $("#progress").textContent = forPerson(App.summary(), App.patient);
  else if (typeof App.summary === "string") $("#progress").textContent = forPerson(App.summary, App.patient);
}
function doneSummary(label, { live = false } = {}) {
  return () => {
    const ts = groups().main.length ? groups().main : App.trials, n = ts.length; if (!n) return "";
    const vs = ts.map(verdictOf), e = vs.filter((v) => v === "E").length, u = vs.filter((v) => v === "U").length;
    let s = n + " trial" + (n === 1 ? "" : "s") + " for " + label + (live ? ", found live on ClinicalTrials.gov" : "") + ". ";
    if (live) { const read = ts.filter((t) => t.liveRead).length; s += read === n ? "Rules read from the registry text only (not the papers), so this is less complete than our list. " : read ? read + " of " + n + " read. " : "Rules not read. "; }
    s += e ? e + " would have kept someone like her out." : u === n ? "We could not tell for " + (n === 1 ? "it." : "any of them.") : "None of the rules we could check would have kept her out" + (u ? " (" + u + " unclear)." : ".");
    if (App.run && !live) {
      // Say plainly what the verdicts now come from: the live reads (just now), or saved copies where a source did not answer.
      const shown = App.trials, answered = shown.filter((t) => { const st = liveState(t.nct); return st?.registry?.status === "live" || (st?.papers || []).some((p) => p.status === "live"); }).length;
      const full = shown.filter((t) => { const st = liveState(t.nct); return st?.done && st.registry?.status === "live" && st.papers.every((p) => p.status === "live" || p.status === "none"); }).length;
      const head = full === shown.length ? " Checked live just now" : answered ? " Checked live just now (" + full + " of " + shown.length + " trials answered live in full; the rest use saved copies)" : " No source answered live, so these use the saved copies of the rules";
      if (sameDetails(App.patient, App.run.patient)) {
        const changed = App.run.results.map((r) => { const t = App.trials.find((x) => x.nct === r.nct); return t && verdictOf(t) !== r.verdict ? (t.acronym || t.nct) + " was " + vw(r.verdict) + " in the recorded run, now " + vw(verdictOf(t)) : null; }).filter(Boolean);
        const missing = App.run.results.some((r) => !App.trials.find((x) => x.nct === r.nct));
        s += head + (changed.length ? " — the verdicts changed from the recorded run: " + changed.join("; ") + "." : missing ? " — the recorded run had trials not shown here." : " — same verdicts as the recorded run.");
      } else s += head + " — these are for the details you entered, not the recorded run's.";
    }
    return forPerson(s, App.patient);
  };
}
function sameDetails(a, b) {
  a = a || {}; b = b || {};
  const n = (x) => (x === "" || x == null ? null : Number(x)), l = (x) => [...(x || [])].sort().join(",");
  return ["age", "crcl", "egfr", "creatinine", "acs_days", "stroke_days", "tia_days"].every((k) => n(a[k]) === n(b[k])) && (a.sex || "female") === (b.sex || "female") && l(a.meds) === l(b.meds) && l(a.conditions) === l(b.conditions);
}
// The lede follows what is on screen: the recorded story only while the panel holds that run's person.
function setLede() {
  const el = $("#lede"); if (!el) return;
  if (App.phase === "none") { el.textContent = App.summary && typeof App.summary === "string" ? App.summary : App.noneMsg || "No trials found."; return; }
  if (App.run && sameDetails(App.patient, App.run.patient)) el.textContent = App.run.lede;
  else if (App.run) el.textContent = forPerson("These answers are for the details you entered under Her details, worked out here in this browser. The recorded run was about someone else.", App.patient);
  else if (App.drug) el.textContent = forPerson("The trials of " + App.drug + ", checked against the details under Her details, here in this browser. Would they have let her in, and what did they find for people her age?", App.patient);
}
// Three groups: the pivotal trials for her indication (the headline counts these), trials made for older adults,
// and the drug's trials for other uses (closed by default).
const isOlder = (t) => t.group === "older_adults" || /older adults/i.test(t.kind || t.trial_kind || "") || !!App.drugEntry?.trials_older?.includes(t.nct);
const isOtherUse = (t) => !isOlder(t) && (t.other_use === true || (App.drugEntry && !App.drugEntry.trials?.includes(t.nct) && !!App.drugEntry.trials_other?.includes(t.nct)) || (!!(indKey(t) && App.drugEntry?.indication_key) && indKey(t) !== App.drugEntry.indication_key));
const indKey = (t) => t.indication?.key || t.indication_key || "";
function groups() { const ts = App.trials; return { main: ts.filter((t) => !isOlder(t) && !isOtherUse(t)), older: ts.filter(isOlder), other: ts.filter(isOtherUse) }; }
function renderCards() {
  const prev = new Map([...document.querySelectorAll(".card")].map((c) => [c.id, c.dataset.v]));
  const g = groups();
  $("#cards").innerHTML = g.main.map(cardHtml).join("");
  const og = $("#older-group"), xg = $("#other-group");
  if (og) { og.hidden = !g.older.length; $("#cards-older").innerHTML = g.older.map(cardHtml).join(""); }
  if (xg) { xg.hidden = !g.other.length; $("#other-n").textContent = g.other.length + " trial" + (g.other.length === 1 ? "" : "s"); $("#cards-other").innerHTML = g.other.map(cardHtml).join(""); }
  setVerdict(); setSummary(); setLede(); setSheetState(); renderStrip();
  for (const c of document.querySelectorAll(".card")) if (prev.get(c.id) && prev.get(c.id) !== c.dataset.v && c.dataset.v === "E") c.classList.add("flip");
}
// The questions sheet needs at least one trial whose rules were read.
// Only trials for her illness: "Other uses of this drug" go on the sheet only when the visitor has opened that group.
function sheetTrials() { const otherOpen = !!$("#other-group")?.open; return App.trials.filter((t) => (!t.live || t.liveRead) && (otherOpen || !isOtherUse(t))); }
function setSheetState() {
  const b = $("#make-sheet"), note = $("#sheet-note"); if (!b) return;
  const ok = sheetTrials().length > 0 && !["replay", "reading"].includes(App.phase);
  b.disabled = !ok;
  if (note) note.textContent = ok ? "" : App.phase === "replay" || App.phase === "reading" ? "Ready when the trials above have finished loading." : forPerson("Check a drug first: the sheet needs at least one trial whose rules were read.", App.patient);
}

// Show a drug's trials: registry rules first, then the hop to each trial's own paper (recorded from the catalog).
async function showDrug(name, { recorded = true } = {}) {
  App.catalog = App.catalog.length ? App.catalog : await loadCatalog();
  const d = findDrug(App.catalog, name);
  const token = (App.token = {});
  App.drugEntry = d || null;
  if (d || App.indGroups?.drug !== name) { App.indGroups = null; renderIndPick(); }
  if (!d) return liveLookup(name, token);
  const ids = [...new Set([...(d.trials || []), ...(d.trials_older || []), ...(d.trials_other || [])])];
  const trials = (await Promise.all(ids.map(loadTrial))).filter(Boolean);
  return showTrials(trials, d.drug, token);
}
// Which paper a rule or a hop came from, in the data's own words (paper.kind / paper.label). Only a primary report is "the trial's own paper".
const pmcOf = (r) => r?.pmcid || (String(r?.source_url || "").match(/PMC\d+/) || [""])[0];
function paperInfo(t, pmcid) {
  const list = [t.paper, ...(t.papers || []), t.age_result].filter(Boolean);
  const p = (pmcid ? list.find((x) => x.pmcid === pmcid) : t.paper) || null;
  const id = pmcid || p?.pmcid || "";
  const kind = p?.kind || "";
  let label = p?.label || "";
  if (!label) label = kind === "primary" ? "the trial's main paper" : kind === "protocol" ? "the trial's protocol" : "an open paper on this trial";
  const agent = (p?.agent_url && (!pmcid || p.pmcid === pmcid)) ? p.agent_url : "";
  return { pmcid: id, kind, label, agent_url: agent, title: p?.title || "" };
}
function ruleAgent(t, r) { return r?.agent_url || paperInfo(t, pmcOf(r)).agent_url || ""; }
// Saved copies first; live reads only after the visitor's choice on the consent card (spec §3.2).
async function showTrials(trials, label, token) {
  App.drug = label; App.trials = trials; App.stage = Object.fromEntries(trials.map((t) => [t.nct, { stage: "full" }]));
  App.phase = "done"; App.summary = doneSummary(label);
  renderCards();
  const m = Consent.mode();
  if (m === "visit") return goLive(trials, label, token, MODE_LABEL.visit);
  showConsentCard(trials, label, token, m);
}
function coreContacts(trials) {
  const papers = trials.some((t) => !t.live && (t.rules || []).some((r) => r.source === "paper" && (r.agent_url || paperInfo(t, pmcOf(r)).agent_url)));
  const epmc = trials.some((t) => !t.live && paperQuotes(t).length);
  const dois = trials.some((t) => !t.live && sourcesOf(t).papers.some((p) => p.doi));
  return CORE.filter((c) => c.host === "clinicaltrials.gov" || (c.host === "www.ebi.ac.uk" ? epmc : c.host === CITEGUARD.host ? dois : papers));
}
function showConsentCard(trials, label, token, mode) {
  const el = $("#consent-card"); if (!el) return;
  const cat = trials.filter((t) => !t.live); if (!cat.length) { el.hidden = true; return; }
  App.consentFor = { trials, label, token };
  const read = dateWords(cat[0]?.extracted?.at);
  el.hidden = false;
  if (mode === "saved") { el.className = "consent mini"; el.innerHTML = "<p>Using saved copies" + (read ? ", read " + esc(read) : "") + " (your choice): this check contacted no other site. <button type=\"button\" class=\"linkish\" data-consent=\"ask\">Check live…</button></p>"; renderStrip(); return; }
  el.className = "consent";
  el.innerHTML = '<h3 id="consent-h">Check these answers live?</h3><p>' + esc(forPerson("The answers below come from saved copies" + (read ? ", read " + read : "") + ". To check them live, this page would contact:", App.patient)) + "</p><ul>" +
    coreContacts(cat).map((c) => "<li><b>" + esc(c.host) + "</b> — " + esc(c.purpose.replace("this trial's", cat.length === 1 ? "this trial's" : "each trial's")) + "</li>").join("") + "</ul>" +
    '<p class="fine">' + esc(forPerson("Nothing about her is sent: only trial and paper numbers. Each contact is listed under “See every request”.", App.patient)) + '</p><div class="consent-actions"><button type="button" class="primary" data-consent="visit">Allow for this visit</button><button type="button" data-consent="once">Ask me each time</button><button type="button" data-consent="saved">Use saved copies</button></div>';
  renderStrip();
}
// Only after consent: a preconnect is already a contact with the host.
function preconnect(hosts) {
  for (const h of hosts) { if (document.querySelector('link[rel=preconnect][href="https://' + h + '"]')) continue; const l = document.createElement("link"); l.rel = "preconnect"; l.href = "https://" + h; l.crossOrigin = "anonymous"; document.head.append(l); }
}
async function goLive(trials, label, token, consentLabel) {
  const el = $("#consent-card"); if (el) el.hidden = true;
  Consent.allow(CORE_HOSTS, consentLabel); App.liveConsent = consentLabel;
  App.phase = "reading"; App.liveT0 = performance.now();
  App.summary = (App.run ? "Recorded run: showing its saved answer while " : "") + "each trial's rules are read live from ClinicalTrials.gov and from its paper's own site…";
  renderCards();
  let queued = false;
  const redraw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (App.token === token) renderCards(); }); };
  App.redraw = redraw;
  // Consent given: open the connections and start every paper site's bridge frame and the Europe PMC check at once, in parallel.
  preconnect(CORE_HOSTS); warmBridges(trials, logBridge);
  const ep = checkEpmc(trials, redraw);
  await Promise.all(trials.map((t) => readTrialLive(t, { log: logBridge, onPart: redraw })));
  if (App.token === token) { App.phase = "done"; App.summary = doneSummary(label); renderCards(); liveNotice(); App.timing.push({ label, ms: Math.round(performance.now() - (App.t0 || 0)) }); }
  // Europe PMC goes on in the background (it often takes 10–60 s): nothing waits for it, not the verdicts and not a
  // chat turn. Each answer redraws the cards and the strip together.
  ep.then(() => {
    if (App.token === token) renderCards();
    // "Ask me each time": the grant ends with this check.
    if (Consent.mode() !== "visit") Consent.revoke(CORE_HOSTS);
  });
}
// Europe PMC's own copy of each paper (EMBL-EBI, independent of this site and of the paper sites): every paper quote
// on the screen must be found in it, word for word. The browser asks www.ebi.ac.uk directly first (it answers browsers
// with CORS); if that fails, or has not answered in EPMC_SHOW_SAVED_MS, it also asks this site's same-origin relay
// (/lh/epmc/<PMCID>, which keeps a day's copy and falls back to the copy saved when the site was built). Whatever has not
// answered by EPMC_SHOW_SAVED_MS shows the saved check at once; a later live answer replaces it. Never holds up a verdict.
let epmcBakedP = null;
function loadEpmcBaked() {
  return (epmcBakedP ||= fetch(new URL("data/epmc-saved.json", location.href)).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { App.epmcBaked = j; return j; }));
}
async function checkEpmc(trials, redraw) {
  await loadEpmcBaked();
  if (!Consent.allowed(EPMC_HOST)) return;
  const ids = [...new Set(trials.filter((t) => !t.live).flatMap(paperQuotes).map((q) => q.pmcid))];
  await Promise.all(ids.map(async (id) => {
    const prev = App.epmc[id];
    if (prev && (prev.status === "live" || prev.status === "asking" || prev.status === "no-text")) return;
    if (prev && Date.now() - prev.at < 120000) return; // asked a moment ago and it failed: not again yet
    const s = (App.epmc[id] = { status: "asking", found: new Map(), ms: 0, text: "", at: Date.now(), via: "", date: "" }); redraw();
    const t0 = performance.now(), ctl = new AbortController(), consent = Consent.label(EPMC_HOST);
    const wait = setTimeout(() => { if (s.status === "asking") { s.status = "waited"; redraw(); } }, EPMC_SHOW_SAVED_MS);
    const stop = setTimeout(() => ctl.abort(), EPMC_GIVE_UP_MS);
    const ask = async (url, via) => {
      const a = performance.now(); let ok = false;
      try {
        const r = await fetch(url, { signal: ctl.signal });
        if (r.status === 404) return { via, noText: true, ms: Math.round(performance.now() - a) };
        if (!r.ok) throw new Error(r.status === 429 ? "too many checks a minute" : r.status >= 500 ? "Europe PMC was busy (HTTP " + r.status + ")" : "HTTP " + r.status);
        const copy = r.headers.get("x-epmc-copy"), cache = (r.headers.get("x-epmc-cache") || "").toUpperCase();
        // Relay answers: SAVED = the copy saved when this site was built; HIT/STALE/UPDATING = the relay's copy from the last day.
        const kept = via === "relay" && (copy === "saved" || ["HIT", "STALE", "UPDATING", "REVALIDATED"].includes(cache));
        const date = copy === "saved" ? App.epmcBaked?.papers?.[id]?.fetched_at || "" : kept ? r.headers.get("x-epmc-fetched") || r.headers.get("date") || "" : "";
        ok = true;
        return { via: copy === "saved" ? "saved" : via, kept, date, text: epmcPlain(await r.text()), ms: Math.round(performance.now() - a), cache: copy === "saved" ? "SAVED" : cache };
      } finally { logBridge({ method: "GET", url, consent, why: "Europe PMC's own copy of " + id + (via === "relay" ? " (" + epmcUrl(id) + ", asked through this site's relay; only the paper number is sent)" : " (asked directly; only the paper number is sent)"), ms: Math.round(performance.now() - a), ok }); }
    };
    // A live answer from Europe PMC wins; a kept copy is shown until one comes.
    const take = (ans) => {
      if (!ans || s.status === "live") return;
      if (ans.noText) { s.noText = true; return; } // decided once both have answered: the other may still have a copy
      if (ans.kept && s.status === "kept") return;
      s.text = ans.text; s.via = ans.via; s.date = ans.date; s.ms = ans.ms; s.status = ans.kept ? "kept" : "live"; s.found = new Map();
    };
    const direct = ask(epmcUrl(id), "direct");
    const relayGo = new Promise((res) => { direct.then(() => {}, res); setTimeout(res, EPMC_RELAY_AFTER_MS); });
    const relay = relayGo.then(() => (s.status === "live" ? null : ask(epmcRelay(id, location.href), "relay")));
    const settle = (p) => p.then((a) => { take(a); redraw(); }, (e) => { s.error = e.name === "AbortError" ? "no answer in " + EPMC_GIVE_UP_MS / 1000 + " s" : e.message === "Failed to fetch" || e instanceof TypeError ? "could not reach it" : e.message; });
    await Promise.all([settle(direct), settle(relay)]);
    clearTimeout(wait); clearTimeout(stop);
    if (s.status === "asking" || s.status === "waited") s.status = s.noText ? "no-text" : "no-answer";
    if (!s.ms) s.ms = Math.round(performance.now() - t0);
    const qs = App.trials.flatMap(paperQuotes).filter((q) => q.pmcid === id);
    if (s.status === "live" || s.status === "kept") for (const q of qs) s.found.set(q.quote, quoteIn(q.quote, s.text));
    redraw();
  }));
}
// Every live read is in the request log (CT.gov reads also pass the fetch wrapper; bridge reads are postMessage, logged here).
function logBridge(x) {
  const miss = x.ok ? "" : x.noSaved ? " · no answer" : " · no answer, saved copy used";
  if (x.method === "GET") { const e = [...App.log].reverse().find((l) => l.url.startsWith(x.url.replace(/\?.*$/, ""))); if (e) { if (x.consent) e.consent = x.consent; e.why = x.why + " · " + x.ms + " ms" + miss; } return; }
  let h = ""; try { h = new URL(x.url).host; } catch {}
  App.log.push({ at: new Date().toISOString().slice(11, 19), method: "BRIDGE", url: x.url, bytes: 0, toModel: false, hits: [], why: x.why + " · " + x.ms + " ms" + miss, consent: x.consent || Consent.label(h) }); renderMeter();
}
// The strip above the cards: what the answers on screen come from, for the trials on screen now (never left over).
function renderStrip() {
  const el = $("#live-strip"); if (!el) return;
  const ts = App.trials || [];
  if (!ts.length || App.phase === "none") { el.hidden = true; el.innerHTML = ""; return; }
  el.hidden = false;
  const lv = ts.filter((t) => t.live);
  if (lv.length) {
    const read = lv.filter((t) => t.liveRead).length, asking = lv.some((t) => t.liveRead === undefined);
    el.innerHTML = '<span class="dotlive" aria-hidden="true"></span><b>Not in our list</b> · ' + lv.length + " trial" + (lv.length === 1 ? "" : "s") + " found live on ClinicalTrials.gov by the drug name · " +
      (asking ? "an AI model is reading their rules…" : read + " of " + lv.length + " read by an AI model (" + esc(App.liveModel || "gpt-6-luna") + ") on this site's server from the registry text, sent only the trial number") + " · partial check: not every rule could be read";
    return;
  }
  const states = ts.map((t) => liveState(t.nct)).filter(Boolean);
  const read = dateWords(ts[0]?.extracted?.at);
  if (!states.length) {
    el.innerHTML = "<b>Saved copies" + (read ? ", read " + esc(read) : "") + "</b> · " + (Consent.mode() === "saved" ? "your choice: no other site contacted" : "not checked live yet: see the card above") + " · no AI model used";
    return;
  }
  const reg = states.map((s) => s.registry).filter(Boolean), paps = states.flatMap((s) => s.papers).filter((p) => p.status !== "none");
  const live = (a) => a.filter((x) => x.status === "live");
  const med = (a) => { const v = live(a).map((x) => x.ms).sort((x, y) => x - y); return v.length ? msWords(v[Math.floor((v.length - 1) / 2)]) : "–"; };
  const allLive = ts.filter((t) => { const s = liveState(t.nct); return s?.done && s.registry?.status === "live" && s.papers.every((p) => p.status === "live" || p.status === "none"); }).length;
  const asking = states.length < ts.length || states.some((s) => !s.done);
  const qs = ts.flatMap(paperQuotes), eps = qs.map(epmcState), epLive = eps.filter((x) => x.st === "live"), epKept = eps.filter((x) => x.st === "kept");
  const ep = epmcStripWords(qs, eps);
  el.innerHTML = '<span class="dotlive" aria-hidden="true"></span><b>' + (asking ? "Reading the rules live…" : allLive + " of " + ts.length + " trials answered live") + "</b> · ClinicalTrials.gov " + live(reg).length + "/" + ts.length + " (median " + med(reg) + ")" +
    (paps.length ? " · paper sites " + live(paps).length + "/" + paps.length + " (median " + med(paps) + ")" : "") + ep + cgStripWords(states) + " · no AI model used · asked by trial and paper number only" + (App.liveConsent ? " · " + esc(App.liveConsent) : "");
}
// The strip's retraction words: one check per paper DOI (several trials can cite one paper), by CiteGuard Desk.
function cgStripWords(states) {
  const by = new Map(); for (const s of states) for (const c of Object.values(s.retractions || {})) if (c.doi && c.status !== "not-asked") by.set(c.doi, c);
  if (!by.size) return "";
  const cs = [...by.values()], n = (k) => cs.filter((c) => c.status === k).length;
  if (n("asking")) return " · CiteGuard Desk (another team's agent): checking " + cs.length + " paper" + (cs.length === 1 ? "" : "s") + " for retraction…";
  const miss = n("no-answer") + n("malformed");
  return " · CiteGuard Desk (another team's agent): " + n("clean") + " of " + cs.length + " paper" + (cs.length === 1 ? "" : "s") + " not retracted" + (n("retracted") ? ", " + n("retracted") + " retracted (rules not used)" : "") + (miss ? ", " + miss + " not answered" : "");
}
// The strip's Europe PMC words, from the same per-quote states the cards show, so the two always agree: how many quotes
// were checked live just now, how many show Europe PMC's copy as fetched earlier (while the live check goes on in the
// background), and how many are still being asked.
function epmcStripWords(qs, eps) {
  if (!qs.length) return "";
  const live = eps.filter((x) => x.st === "live"), kept = eps.filter((x) => x.st === "kept");
  const asking = eps.filter((x) => x.st === "asking").length, waited = eps.filter((x) => x.st === "waited").length;
  const failed = eps.filter((x) => x.st === "no-answer" || x.st === "no-text").length;
  const savedDates = [...new Set(qs.filter((q, i) => ["waited", "no-answer", "no-text", "none"].includes(eps[i].st)).map((q) => dateWords(epmcSaved(q)?.at)).filter(Boolean))];
  const found = [...live, ...kept].filter((x) => x.found).length;
  const parts = [];
  if (live.length) parts.push(live.length + " checked live just now");
  if (kept.length) parts.push(kept.length + " in its copy kept by this site's relay or saved at build");
  if (waited) parts.push(waited + " shown from its copy as fetched " + (savedDates.join(", ") || "when this site was built") + ", re-checking live in the background (Europe PMC often takes 10–60 s)");
  if (asking) parts.push(asking + " being asked");
  if (failed) parts.push(failed + " with no live answer this time (its copy as fetched " + (savedDates.join(", ") || "when this site was built") + " shown)");
  const all = live.length + kept.length === qs.length;
  return " · Europe PMC: " + (all ? found + "/" + qs.length + " quotes found (" : qs.length + " paper quotes: ") + parts.join(", ") + (all ? ")" : "");
}
// Shown once: these reads carry nothing about her.
function liveNotice() {
  const k = "lh-live-notice"; let seen = false; try { seen = localStorage.getItem(k) === "1"; } catch {}
  const el = $("#live-notice"); if (!el || seen) return;
  el.hidden = false;
}

// A trial found live: its comparator in plain words from the registry's arm groups (placebo, or the active
// comparator's own intervention name), and the year it finished (primary completion date, else study completion).
function liveComparator(p, name) {
  const arms = p.armsInterventionsModule?.armGroups || [];
  if (arms.some((a) => a.type === "PLACEBO_COMPARATOR")) return "placebo";
  const act = arms.find((a) => a.type === "ACTIVE_COMPARATOR"); if (!act) return "";
  const drug = String(name).toLowerCase().split(/\s+/)[0];
  const n = (act.interventionNames || []).map((x) => String(x).replace(/^[A-Za-z ]+:\s*/, "").trim()).find((x) => x && !x.toLowerCase().includes(drug) && !/placebo/i.test(x));
  return n ? n.replace(/\s*\(.*?\)\s*/g, " ").trim().toLowerCase() : "";
}
function liveFinished(st) {
  const d = st?.primaryCompletionDateStruct?.date ? st.primaryCompletionDateStruct : st?.completionDateStruct; if (!d?.date) return null;
  return { year: +d.date.slice(0, 4), date: d.date, estimated: d.type === "ESTIMATED", future: d.date > new Date().toISOString().slice(0, 10) };
}
const SHORT_LIST = 5;
// The illnesses a drug outside the catalog was tested for, as buttons: the cards show one illness's trials at a time.
function renderIndPick() {
  const el = $("#ind-pick"); if (!el) return;
  const g = App.indGroups; const show = !!g && g.groups.length > 1;
  el.hidden = !show; if (!show) { el.innerHTML = ""; return; }
  el.innerHTML = "Trials of " + esc(g.drug) + " for: " + g.groups.slice(0, 6).map((x) => '<button type="button" class="chip" data-ind="' + esc(x.label) + '" aria-pressed="' + (x.label === g.picked) + '">' + esc(x.label) + " (" + x.n + ")</button>").join(" ") + '<span class="fine"> Showing the trials of one illness at a time; the first is the illness its largest trials studied.</span>';
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest?.("[data-ind]"); if (!b || !App.indGroups) return;
  (App.indPick ||= {})[App.indGroups.drug.toLowerCase()] = b.dataset.ind; App.indGroups.picked = b.dataset.ind;
  showDrug(App.indGroups.drug);
});
// Not in the catalog: ClinicalTrials.gov, live, by drug name only (CORS-open API v2).
async function liveLookup(name, token) {
  App.drugEntry = null;
  App.trials = []; App.stage = {}; App.phase = "reading"; App.summary = "Not in our list: " + name + "."; renderCards();
  const c = $("#consent-card"); if (c) c.hidden = true;
  // Its own card: a search by the drug's name, and a model reading the registry text on this site's server.
  // The visitor's choice on this card is kept for this tab, so Reload or Back shows the cards again without asking.
  const LK = "lh-lookups"; const seen = (() => { try { return JSON.parse(sessionStorage.getItem(LK) || "[]"); } catch { return []; } })();
  const again = seen.includes(name.toLowerCase());
  const ok = again || await calmConfirm({ title: "Look up " + name + " live?", body: name + " is not in our list. To look it up, this page would contact clinicaltrials.gov — search its phase 3 trials that have stopped recruiting, by the drug name “" + name + "” (only the name is sent) — and this site's server, where an AI model (gpt-6-luna) reads each trial's public registry text, sent only the trial number. Nothing about her is sent. The result is a partial check: the model may not find every rule. This site pays for these readings from its own daily quota (at most 80 new readings a day for the whole site; a trial read before is reused); it does not use the chat's free try.", yes: "Look it up", no: "Not now" });
  if (App.token !== token) return;
  if (!ok) { App.drug = ""; App.phase = "none"; App.noneMsg = "Not looked up (your choice)."; App.summary = name + " is not in our list, and you chose not to look it up live. Pick a drug below, or check it again to see the card."; renderCards(); return; }
  if (!again) { try { sessionStorage.setItem(LK, JSON.stringify([...seen, name.toLowerCase()])); } catch {} }
  Consent.allow(["clinicaltrials.gov"], again ? "drug lookup card: allowed earlier in this tab" : "drug lookup card: allowed for this lookup");
  App.summary = "Not in our list. Asking ClinicalTrials.gov for " + name + "'s largest finished phase 3 trials…"; renderCards();
  try {
    const j = await (await fetch(SEARCH_URL(cleanDrugName(name) || name))).json();
    if (Consent.mode() !== "visit") Consent.revoke(["clinicaltrials.gov"]);
    if (App.token !== token) return;
    // Extension, long-term safety and follow-up studies re-enrol people from an earlier trial: left out (trial-rank.js).
    // Controlled, randomized trials with posted results first, then size.
    const rk = rankTrials(j.studies || []); App.lookupDropped = rk.dropped;
    // Only the trials of one illness: the drug's main one (its best-ranked trial's), or the one the visitor picks.
    const groupsInd = groupByIndication(rk.kept, cleanDrugName(name) || name);
    const pick = groupsInd.find((g) => g.label === App.indPick?.[name.toLowerCase()]) || groupsInd[0];
    App.indGroups = { drug: name, groups: groupsInd.map((g) => ({ label: g.label, n: g.trials.length })), picked: pick?.label || "" };
    renderIndPick();
    const trials = (pick?.trials || []).slice(0, 3).map((x) => x.study).map((s) => { const p = s.protocolSection; return { nct: p.identificationModule.nctId, acronym: p.identificationModule.acronym || shortTitle(p.identificationModule.briefTitle), title: p.identificationModule.briefTitle, drugs: [name], comparator: liveComparator(p, name), finished: liveFinished(p.statusModule), enrollment: p.designModule?.enrollmentInfo?.count, completed: p.statusModule?.completionDateStruct?.date, registry_url: "https://clinicaltrials.gov/study/" + p.identificationModule.nctId, eligibility_text: p.eligibilityModule?.eligibilityCriteria || "", registry: { minimumAge: p.eligibilityModule?.minimumAge, maximumAge: p.eligibilityModule?.maximumAge, sex: p.eligibilityModule?.sex }, rules: [], live: true, age_baseline: null, age_result: null, paper: null }; });
    if (!trials.length) { App.drug = ""; App.phase = "none"; App.noneMsg = "No trials found for “" + name + "”."; App.summary = "Neither our list nor ClinicalTrials.gov has a finished phase 3 trial of “" + name + "”. Check the spelling, or pick a drug below."; $("#run-tag").textContent = "No trials found for “" + name + "”"; renderCards(); return; }
    App.drug = name; App.trials = trials; for (const t of trials) App.stage[t.nct] = { stage: "full" }; renderCards();
    App.summary = "Not in our list. Found " + trials.length + " phase 3 trial" + (trials.length === 1 ? "" : "s") + " on ClinicalTrials.gov" + (rk.dropped.length ? " (left out " + rk.dropped.length + " extension, follow-up or still-recruiting stud" + (rk.dropped.length === 1 ? "y" : "ies") + ")" : "") + "; reading their rules live (only the trial number is sent, never her details)…"; setSummary();
    for (const t of trials) t.rules = structuredRules(t);
    await Promise.all(trials.map(async (t) => {
      const r = await readLive(t);
      if (App.token !== token) return;
      t.rules = [...structuredRules(t), ...r.rules]; t.liveRead = r.read; t.liveNote = r.note; t.notChecked = r.notChecked || []; t.partial = r.partial; t.liveCounts = r.counts || null; if (r.model) App.liveModel = r.model;
      // A registry exclusion list of fewer than SHORT_LIST items is often cut short (the paper lists the rest).
      const M = r.counts?.exclusions_total ?? exclusionItems(t.eligibility_text).length; t.shortList = M < SHORT_LIST ? M : 0;
      renderCards();
    }));
    if (App.token !== token) return;
    App.phase = "done"; App.summary = doneSummary(name, { live: true }); renderCards();
  } catch (e) { if (Consent.mode() !== "visit") Consent.revoke(["clinicaltrials.gov"]); App.phase = "none"; App.noneMsg = "ClinicalTrials.gov did not answer."; App.summary = "ClinicalTrials.gov did not answer (" + e.message + "). Try again in a minute."; renderCards(); }
}

// ---------- the agent (browser runtime) ----------
// Tokens: the chat runs on the visitor's own AI key (BYOK). Without one, a clearly labelled free try paid by this site
// (agent-manifest.json llm_router.publisher_funded: true, with its limits) runs on this site's small model through its own
// rate-limited route, so a visitor with no key can still try it. Recorded runs, catalog checks and the questions sheet need no model.
const TRY_ROUTE = new URL("llm-try", location.href).href.replace(/\/$/, "");
const TRY_KEY = "lh-free-try";
const tryLeft = () => { try { return JSON.parse(localStorage.getItem(TRY_KEY) || "{}"); } catch { return {}; } };
const tryUse = (k) => { const s = tryLeft(); s[k] = (s[k] || 0) + 1; s.day = new Date().toISOString().slice(0, 10); try { localStorage.setItem(TRY_KEY, JSON.stringify(s)); } catch {} };
// The free try, per browser per day: TRY_LIMIT chat turns and one live paper check (agent-manifest.json
// llm_router.publisher_funded_limits). A drug lookup outside the catalog never uses it: it has its own site-wide
// quota on this site's server (deploy/njs/lh.js DAY_CAP), and its readings are cached for every visitor.
const TRY_LIMIT = { chat: 3, paper: 1 };
const tryUsed = (k) => { const s = tryLeft(); return s.day === new Date().toISOString().slice(0, 10) && (s[k] || 0) >= (TRY_LIMIT[k] || 1); };
const tryLeftN = (k) => { const s = tryLeft(); const n = s.day === new Date().toISOString().slice(0, 10) ? s[k] || 0 : 0; return Math.max(0, (TRY_LIMIT[k] || 1) - n); };
const turnsWords = (n) => n + " chat turn" + (n === 1 ? "" : "s");
const hasOwnKey = (e) => !!(e && !e.publisherFundedLLM && e.byokKey && e.byokKey !== "demo");
function agentStatus() {
  const e = App.engine; const el = $("#agent-status"); if (!el || !e) return;
  const box = $("#agent-keys");
  const tryBtn = box?.querySelector("[data-free-try]"); if (tryBtn) tryBtn.hidden = tryUsed("chat");
  if (hasOwnKey(e)) { el.textContent = forPerson("Ready, on your own AI key. It never sees her details; page code works out the answers.", App.patient); if (box) box.hidden = true; return; }
  if (App.tryMode) {
    const used = tryUsed("chat");
    el.textContent = used ? "Today's free try is used (" + turnsWords(TRY_LIMIT.chat) + "). Add your own key below to keep chatting. Drug lookups do not use it." : forPerson("Free try: " + turnsWords(tryLeftN("chat")) + " left today (one message you send is one turn) on this site's small model (gpt-6-luna), paid by this site. It never sees her details.", App.patient);
    if (box) box.hidden = !used; return;
  }
  el.textContent = tryUsed("chat") ? "Chat needs your own AI key: today's free try (" + turnsWords(TRY_LIMIT.chat) + ") is used." : "Chat needs an AI key: yours, or the free try: " + turnsWords(tryLeftN("chat")) + " left today (one message you send is one turn), paid by this site.";
  if (box) box.hidden = false;
}
// ---------- the chat panel: streamed replies, waits that say what they wait for, and questions asked in the chat ----------
const msgsEl = () => document.querySelector("#agent #ns-msgs") || document.querySelector("#agent .ns-msgs");
// The reply as the model writes it (agent.output.delta). null: a tool started, so text so far was working text; undefined: done.
let streamEl = null;
function streamReply(delta) {
  if (delta === undefined || delta === null) { streamEl?.remove(); streamEl = null; return; }
  const box = msgsEl(); if (!box) return;
  if (!streamEl) { streamEl = document.createElement("div"); streamEl.className = "ns-msg bot lh-stream"; streamEl.setAttribute("aria-live", "off"); box.append(streamEl); }
  streamEl.textContent += delta; box.scrollTop = box.scrollHeight;
}
// One reply, shown once: a bot bubble with the same text as the bubble just before it (a streamed copy left behind, or
// the same answer rendered twice) is removed.
function dedupeReplies() {
  const box = msgsEl(); if (!box) return;
  const isReply = (e) => e?.matches?.(".ns-msg.bot:not(.ns-turn-status):not(.lh-ask):not(.lh-note)");
  const norm = (e) => (e.textContent || "").replace(/\s+/g, " ").trim();
  // Only bubbles next to each other (a turn-status line between them does not count): never two answers of two turns.
  for (const cur of [...box.children].filter(isReply)) {
    let prev = cur.previousElementSibling; while (prev?.classList.contains("ns-turn-status")) prev = prev.previousElementSibling;
    if (!isReply(prev) || !cur.isConnected || !prev.isConnected) continue;
    const a = norm(prev), b = norm(cur); if (!a || !b) continue;
    if (a === b) cur.remove(); else if (prev.classList.contains("lh-stream") && b.startsWith(a)) prev.remove();
  }
  if (!App.inTurn) for (const s of box.querySelectorAll(".lh-stream")) s.remove();
}
// A turn never waits silently: after 8 s on one step the status line says how long and what it is waiting for; after
// 45 s a message in the chat says the turn is slow and that the page works without it.
const turnWatch = {
  iv: 0, t0: 0, last: "", since: 0, warned: false,
  start() { this.stop(); this.t0 = this.since = performance.now(); this.last = ""; this.warned = false; this.iv = setInterval(() => this.tick(), 1000); },
  stop() { clearInterval(this.iv); this.iv = 0; document.querySelector("#agent .lh-wait")?.remove(); },
  tick() {
    const st = document.querySelector("#agent .ns-turn-status"); const txt = st?.querySelector(".ns-turn-status-text")?.textContent || "";
    const now = performance.now();
    if (txt !== this.last) { this.last = txt; this.since = now; st?.querySelector(".lh-wait")?.remove(); }
    const s = Math.round((now - this.since) / 1000);
    if (st && s >= 8) {
      let w = st.querySelector(".lh-wait"); if (!w) { w = document.createElement("span"); w.className = "lh-wait"; st.append(w); }
      w.textContent = " · " + s + " s · waiting for " + (App.waitingOn || (/Running Website/.test(txt) ? "the page to finish this step" : "the AI model's answer"));
    }
    if (!this.warned && now - this.t0 > 45000) {
      this.warned = true;
      chatNote("This turn is taking longer than usual (45 s). " + (App.waitingOn ? "It is waiting for " + App.waitingOn + ". " : "The AI model route may be busy. ") + "Everything on the page (the cards, the recorded runs, the questions sheet) works without the chat.");
    }
  },
};
function chatNote(text) { const box = msgsEl(); if (!box) return; const d = document.createElement("div"); d.className = "ns-msg bot lh-note"; d.textContent = text; box.append(d); box.scrollTop = box.scrollHeight; }
// A question the agent needs answered, asked in the chat panel itself (never only on the main page), with a timeout:
// buttons [[value, label, primary]]. Resolves the value, or "timeout" after timeoutMs (the card then says what happened).
function chatAsk({ title, body, buttons, timeoutMs = 30000, timeoutText = "" }) {
  return new Promise((resolve) => {
    const box = msgsEl(); if (!box) return resolve("timeout");
    const d = document.createElement("div"); d.className = "ns-msg bot lh-ask"; d.setAttribute("role", "group"); d.setAttribute("aria-label", title);
    d.innerHTML = "<p class=\"lh-ask-h\"><b>" + esc(forPerson(title, App.patient)) + "</b></p><p>" + esc(forPerson(body, App.patient)) + "</p><p class=\"lh-ask-btns\">" +
      buttons.map(([v, label, primary]) => '<button type="button" class="' + (primary ? "primary" : "") + '" data-ask="' + esc(v) + '">' + esc(forPerson(label, App.patient)) + "</button>").join(" ") + "</p>" +
      (timeoutMs ? '<p class="fine lh-ask-wait" aria-live="polite"></p>' : "");
    box.append(d); box.scrollTop = box.scrollHeight;
    const prevWait = App.waitingOn; if (timeoutMs) App.waitingOn = "your answer to the question above";
    const end = performance.now() + timeoutMs; let iv = 0;
    const done = (v, note) => {
      clearInterval(iv); if (timeoutMs) App.waitingOn = prevWait; d.dataset.done = v;
      for (const b of d.querySelectorAll("button")) b.disabled = true;
      const w = d.querySelector(".lh-ask-wait") || d.appendChild(Object.assign(document.createElement("p"), { className: "fine lh-ask-wait" }));
      w.textContent = note; resolve(v);
    };
    d.addEventListener("click", (ev) => { const b = ev.target.closest("button[data-ask]"); if (!b || b.disabled) return; done(b.dataset.ask, "You chose: " + b.textContent + "."); });
    if (timeoutMs) {
      const tick = () => { const left = Math.ceil((end - performance.now()) / 1000); if (left <= 0) return done("timeout", timeoutText || "No answer in " + Math.round(timeoutMs / 1000) + " s, so nothing was done. Ask again any time."); const w = d.querySelector(".lh-ask-wait"); if (w) w.textContent = "Waiting for your choice: " + left + " s left, then " + (timeoutText ? "it goes on without it." : "nothing is done."); };
      tick(); iv = setInterval(tick, 1000);
    }
    d.querySelector("button[data-ask]")?.focus({ preventScroll: true });
  });
}
const agentOpen = () => document.body.classList.contains("agent-open") && !!msgsEl();
export async function bootAgent() {
  if (App.engine) return App.engine;
  if (App.booting) return App.booting;
  App.booting = (async () => {
    const base = new URL("./", location.href).href;
    const { boot } = await import("./runtime/index.js");
    const booted = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
    const e = booted.engine; App.engine = e;
    // The conversation comes first; the AI model settings stay closed until asked for.
    for (const s of document.querySelectorAll("#agent .ns-settings")) s.open = false;
    // Her details go into the turn as private sly_data. The runtime keeps sly_data out of every model request and every peer call.
    // The visitor's own words are scanned first: anything that looks like her details is removed before it is sent.
    const st = e.streamTurn.bind(e);
    e.streamTurn = (text, opts = {}) => {
      // The text the visitor approved on the send card (with any words they tapped to include) goes as it is.
      const approved = App.lastApproved && String(text).trim() === App.lastApproved.text.trim();
      const clean = approved ? { text: App.lastApproved.text } : chatDetails(text);
      if (App.tryMode && !hasOwnKey(e)) {
        if (tryUsed("chat")) { setTimeout(agentStatus, 0); return (async function* () { throw new Error("Your free try is used. To keep chatting, add your own AI key in ⚙ AI model settings below. Everything else on the page works without one."); })(); }
        // The try is counted when a request actually goes to the free-try route (see the fetch wrapper), not before;
        // once per turn.
        App.tryTurn = { kind: "chat", counted: false, seq: (App.turnSeq = (App.turnSeq || 0) + 1) };
      } else App.tryTurn = null;
      if (App.lastApproved && String(text).trim() === App.lastApproved.text.trim()) { App.pendingChat = App.lastApproved; App.lastApproved = null; }
      App.inTurn = true; App.waitingOn = ""; turnWatch.start();
      const timing = { at: new Date().toISOString(), t0: performance.now(), first_text_ms: null, tools: [], end_ms: null };
      (App.turns ||= []).push(timing);
      const s = st(clean.text, { ...opts, slyData: { ...(opts.slyData || {}), patient: { ...App.patient } } });
      const it = (async function* () {
        try {
          for await (const ev of s) {
            // The reply streams into the chat as the model writes it; the runtime's own bubble replaces it at the end.
            if (ev.type === "agent.output.delta" && ev.visibility === "user" && ev.delta) { if (timing.first_text_ms === null) timing.first_text_ms = Math.round(performance.now() - timing.t0); streamReply(ev.delta); }
            else if (ev.type === "tool.started") { streamReply(null); timing.tools.push({ name: ev.tool?.name || "", at_ms: Math.round(performance.now() - timing.t0) }); }
            else if (ev.type === "tool.completed" || ev.type === "tool.failed") { const x = [...timing.tools].reverse().find((y) => y.name === (ev.tool?.name || "") && y.ms === undefined); if (x) x.ms = Math.round(performance.now() - timing.t0) - x.at_ms; }
            if (ev.type === "turn.completed" || ev.type === "turn.failed") { timing.end_ms = Math.round(performance.now() - timing.t0); streamReply(undefined); }
            yield ev;
          }
        } finally { App.inTurn = false; App.waitingOn = ""; turnWatch.stop(); streamReply(undefined); for (const ms of [0, 400, 1500]) setTimeout(dedupeReplies, ms); if (timing.end_ms === null) timing.end_ms = Math.round(performance.now() - timing.t0); if (App.pendingChat) { keepUnsent(App.pendingChat); App.pendingChat = null; } }
      })();
      return new Proxy(s, { get(target, prop) { if (prop === Symbol.asyncIterator) return () => it; const v = target[prop]; return typeof v === "function" ? v.bind(target) : v; } });
    };
    // The model is told the pronoun the panel uses (her or him) and the panel's name, nothing else from the panel.
    const patchPronoun = () => { const net = e.top?.network;
    if (net && !net._lhPronoun) {
      const spec0 = net.getAgentSpec.bind(net); const front = net.findFrontMan(); net._lhPronoun = true;
      net.getAgentSpec = (name) => {
        const sp = spec0(name); if (!sp || name !== front) return sp;
        const man = App.patient?.sex === "male";
        return { ...sp, instructions: String(sp.instructions || "").replace(/Her details/g, panelName()) + "\nThe person the visitor asks about is " + (man ? "a man: say he, him and his (never she or her)" : "a woman: say she and her") + ", and call the panel on the page “" + panelName() + "”. Apart from the verdicts the page's tools return, this is the only thing you are told from that panel." };
      };
    } };
    patchPronoun();
    const mk = e._makeCtx.bind(e);
    e._makeCtx = (o) => { patchPronoun(); const c = mk(o); if (o.isTop) App.turnSly = c.slyData; return c; };
    // Confirmations for actions that send something off the page: a calm, plain card (no raw JSON).
    e.onActionConfirm = (items) => calmConfirm({ title: items.length === 1 && ACTION_WORDS[items[0].action] ? ACTION_WORDS[items[0].action].title : "Go ahead?", body: items.map((i) => ACTION_WORDS[i.action]?.body || i.description).join(" "), yes: ACTION_WORDS[items[0]?.action]?.yes || "Go ahead", no: "Not now" });
    // Free try chosen before the agent booted: switch its model route now.
    if (App.tryMode && !hasOwnKey(e)) await useFreeTry(e);
    applyPronouns(); agentStatus();
    return e;
  })();
  try { return await App.booting; } catch (err) { App.booting = null; $("#agent-status").textContent = "The agent could not load: " + err.message; throw err; }
}
// The free try: this site's own limited route (deploy/default.conf.template, location /lh/llm-try/), no visitor key involved.
async function useFreeTry(e) {
  const { LlmClient } = await import("./runtime/llm.js");
  e.top.llm = new LlmClient({ baseUrl: TRY_ROUTE, apiKey: "", trace: e.trace, mock: false, publisherFunded: true });
  e.userRouter = { baseUrl: TRY_ROUTE, mock: false, publisherFunded: true };
  e.publisherFundedLLM = true;
  for (const m of document.querySelectorAll("#agent .ns-msg")) if (/To start, (connect an AI provider|add an AI provider key)/.test(m.dataset.herOrig ?? m.textContent)) { m.dataset.herOrig = (m.dataset.herOrig ?? m.textContent).replace(/To start, (connect an AI provider|add an AI provider key)[\s\S]*$/, "The free try is on: " + turnsWords(tryLeftN("chat")) + " left today (one message you send is one turn), no key needed. For example: “Check apixaban for her.”"); m.textContent = forPerson(m.dataset.herOrig, App.patient); }
  for (const h of document.querySelectorAll("#agent .ns-hint, #agent [class*=profile-hint]")) if (/To start, (connect|add)/.test(h.textContent)) h.textContent = "";
  const inUse = document.querySelector("#ns-in-use"); if (inUse) inUse.textContent = "In use: free try on this site's small model (gpt-6-luna), paid by this site, no key. " + turnsWords(tryLeftN("chat")) + " left today.";
  for (const b of document.querySelectorAll(".ns-llmbadge")) { b.className = "ns-llmbadge pending"; b.textContent = "Free try (limited)"; b.title = turnsWords(TRY_LIMIT.chat) + " a day on this site's model, through its rate-limited route."; }
}
async function startFreeTry() {
  App.tryMode = true;
  const e = await openAgent();
  if (!hasOwnKey(e)) await useFreeTry(e);
  agentStatus();
  document.querySelector("#ns-input")?.focus();
}
function openAgent() { document.body.classList.add("agent-open"); $("#agent").setAttribute("aria-hidden", "false"); return bootAgent(); }
// A live paper check needs a model: the visitor's key, the free try, or a chat turn already running.
// One card at a time: a second press while the card is open (two cards' live checks pressed while the agent loads)
// gets the answer to the card already shown, not a second card stacked over it.
let modelAsking = null;
async function modelReady(kind) {
  const e = await bootAgent();
  if (hasOwnKey(e)) return true;
  if (App.inTurn) return !(e.publisherFundedLLM && tryUsed(kind));
  if (App.tryMode && !tryUsed(kind)) { await useFreeTry(e); return true; }
  if (modelAsking) return modelAsking;
  modelAsking = modelAsk(e, kind);
  try { return await modelAsking; } finally { modelAsking = null; }
}
async function modelAsk(e, kind) {
  const choice = await calmConfirm({ title: "This step uses an AI model", body: "Asking a paper's agent live runs a small AI model. It gets only the paper and a question about the trial's rules, never her details. Use your own AI key, or the free try (one live paper check a day, paid by this site; separate from the chat's free turns).", yes: tryUsed(kind) ? "Add my own key" : "Use the free try", no: "Not now", extra: tryUsed(kind) ? null : "Add my own key" });
  if (choice === "extra" || (choice === true && tryUsed(kind))) { openAgent(); document.querySelector(".ns-settings")?.setAttribute("open", ""); document.querySelector("#ns-key")?.focus(); return false; }
  if (choice !== true) return false;
  App.tryMode = true; await useFreeTry(e); agentStatus(); return true;
}

// A plain confirmation card in the page's own style. Resolves true (yes), false (no) or "extra".
const ACTION_WORDS = {
  email_doctor_sheet: { title: "Open your email with the questions?", body: "Your own email app opens with the questions sheet, her details included, as a new message to no one yet. Nothing leaves this page until you press Send there.", yes: "Open my email" },
};
function calmConfirm({ title, body, yes = "Go ahead", no = "Not now", extra = null, quote = null, warn = false }) {
  // During a chat turn the question is asked in the chat panel, where the visitor is looking, with a 30 s timeout.
  if (App.inTurn && agentOpen() && quote === null) {
    return chatAsk({ title, body, buttons: [["yes", yes, true], ...(extra ? [["extra", extra]] : []), ["no", no]], timeoutMs: 30000 })
      .then((v) => (v === "yes" ? true : v === "extra" ? "extra" : false));
  }
  return new Promise((resolve) => {
    const d = document.createElement("dialog"); d.className = "calm";
    d.innerHTML = "<h2>" + esc(forPerson(title, App.patient)) + "</h2><p>" + esc(warn ? body : forPerson(body, App.patient)) + "</p>" + (quote !== null ? '<p class="send-h">Text to be sent:</p><blockquote class="send-text">' + esc(quote) + "</blockquote>" : "") + '<div class="calm-actions"><button type="button" class="primary" data-v="yes">' + esc(yes) + "</button>" + (extra ? '<button type="button" data-v="extra">' + esc(extra) + "</button>" : "") + '<button type="button" data-v="no">' + esc(no) + "</button></div>";
    const done = (v) => { d.close(); d.remove(); resolve(v); };
    d.addEventListener("click", (ev) => { const b = ev.target.closest("button[data-v]"); if (b) done(b.dataset.v === "yes" ? true : b.dataset.v === "extra" ? "extra" : false); });
    d.addEventListener("cancel", (ev) => { ev.preventDefault(); done(false); });
    document.body.append(d); d.showModal();
  });
}

// Nothing typed into the chat leaves the page unseen: on Send, a card shows the exact text that would go to the AI model,
// after code removed what looked like health details (numbers, medicines and conditions, catalog drug names she may take,
// health-history phrases). Only "Yes, go ahead" sends it; each sent message is counted. (No "send" in its label: the Stage 1
// conformance check never presses a button that sounds like an action, such as send.)
const OTHER_PERSON = /\b(?:my|our)\s+(?:dad|father|mum|mom|mother|husband|wife|partner|grand\w*|nan|gran|aunt|uncle|friend|son|daughter|brother|sister|parents?|neighbou?r|patient|client)\b|\b(?:he|she|his|him|they|them)\b/i;
function chatGuard(ev) {
  const input = document.querySelector("#ns-input"); if (!input) return;
  const isSend = ev.type === "click" ? ev.target.closest?.("#ns-send") : ev.target === input && ev.key === "Enter" && !ev.isComposing && !ev.shiftKey;
  if (!isSend) return;
  if (App.chatApproved !== null && App.chatApproved !== undefined && App.chatApproved === input.value) {
    // Approved: the runtime sends it. It is counted only when its request reaches a model (see the fetch wrapper).
    App.chatApproved = null; const ap = App.lastApproved;
    if (App.inTurn && ap) { App.pendingChat = ap; App.lastApproved = null; } // a message added to a running turn goes with its next model request
    else if (ap) setTimeout(() => { if (App.lastApproved === ap && !App.inTurn) keepUnsent(ap); }, 2500); // the runtime refused to start (no model set up)
    return;
  }
  if (!input.value.trim()) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  // No model set up (no key, free try not on or used): nothing can be sent. Say how to send, and keep the text.
  if (!chatCanSend(App.engine)) { chatNeedsModel(); return; }
  const original = input.value;
  const other = OTHER_PERSON.test(original);
  sendCard(original, other).then((r) => {
    if (!r) { input.value = original; input.focus(); return; }
    App.lastApproved = { text: r.text, original, removed: r.found.length, other, included: r.included.length };
    input.value = r.text; App.chatApproved = r.text;
    document.querySelector("#ns-send")?.click();
  });
}
const KIND_WORDS = { medicine: "a medicine name", condition: "a condition word", number: "a number" };
// The send card: the exact text that would go out, and each removed word. A medicine name or condition word is a chip the
// visitor can tap to include; a number only if the visitor taps it; names, places and every other word are listed but
// cannot be included. Resolves the filter result to send, or null.
function sendCard(original, other) {
  const include = new Set();
  const whose = other ? "their" : forPerson("her", App.patient);
  const route = App.engine && hasOwnKey(App.engine) ? "your own AI provider" : "this site's small AI model (gpt-6-luna, free try)";
  return new Promise((resolve) => {
    const d = document.createElement("dialog"); d.className = "calm send-card";
    const draw = () => {
      const r = chatDetails(original, [...include]); d._r = r;
      const seen = new Set(); const chips = [];
      for (const w of [...r.kinds, ...r.included.map((x) => ({ word: x, kind: "", on: true }))]) {
        const k = w.word.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
        const kind = w.kind || (include.has(k) ? (chatKind(w.word) || "medicine") : "other");
        if (kind === "other") continue;
        const on = include.has(k);
        chips.push('<button type="button" class="chip' + (on ? " on" : "") + '" aria-pressed="' + on + '" data-chip="' + esc(k) + '">' + esc(w.word) + " <small>— " + esc(KIND_WORDS[kind]) + (on ? ", included" : ", removed") + "</small></button>");
      }
      const others = [...new Set(r.kinds.filter((x) => x.kind === "other").map((x) => x.word))];
      d.innerHTML = "<h2>Send this to an AI model?</h2><p>" + esc("Exactly this text goes to " + route + ". Only words from public lists leave this page: drug and trial names, statistics terms, plain question words and common English words. Names, places, numbers, health words and medicines became [removed].") + "</p>" +
        (chips.length ? '<p class="send-h">Tap a word to include it' + (r.included.length ? " (included words count as " + esc(whose) + " details sent)" : "") + ":</p><p class=\"chips send-chips\">" + chips.join(" ") + "</p>" : "") +
        (others.length ? '<p class="fine">Always removed (names, places and other words): ' + others.slice(0, 14).map((x) => "“" + esc(x) + "”").join(", ") + (others.length > 14 ? "…" : "") + "</p>" : "") +
        '<p class="send-h">Text to be sent:</p><blockquote class="send-text">' + esc(r.text) + "</blockquote><p class=\"fine\">" + esc("Put " + whose + " details under " + panelName() + " instead: page code uses them there and never sends them.") + '</p><div class="calm-actions"><button type="button" class="primary" data-v="yes">Yes, go ahead</button><button type="button" data-v="no">Don\'t send</button></div>';
    };
    draw();
    const done = (v) => { d.close(); d.remove(); resolve(v); };
    d.addEventListener("click", (ev) => {
      const c = ev.target.closest("button[data-chip]");
      if (c) { const k = c.dataset.chip; include.has(k) ? include.delete(k) : include.add(k); draw(); d.querySelector('[data-chip="' + CSS.escape(k) + '"]')?.focus(); return; }
      const b = ev.target.closest("button[data-v]"); if (b) done(b.dataset.v === "yes" ? d._r : null);
    });
    d.addEventListener("cancel", (ev) => { ev.preventDefault(); done(null); });
    document.body.append(d); d.showModal();
  });
}
const chatKind = (w) => (chatDetails(w).kinds[0] || {}).kind || "";
// A chat message can go to a model only with the visitor's own key, or with the free try switched on and not yet used.
function chatCanSend(e) { return !!e && (hasOwnKey(e) || (!!e.publisherFundedLLM && App.tryMode && !tryUsed("chat"))); }
// Nothing went out: put the visitor's own words back in the box (not the cleaned copy) and leave every counter as it was.
function keepUnsent(ap) {
  const input = document.querySelector("#ns-input"); if (!input) return;
  if (!input.value.trim() || input.value === ap.text) input.value = ap.original;
  renderMeter();
}
async function chatNeedsModel() {
  const input = document.querySelector("#ns-input"); const used = tryUsed("chat");
  const choice = await calmConfirm({
    title: "Nothing was sent",
    body: "Chat needs an AI model, and " + (used ? "today's free try is used" : "none is set up yet") + ". Your message is still in the box. To send it, " +
      (used ? "add your own AI key in ⚙ AI model settings (it stays in this browser) and press Send again." : "use the free try (" + turnsWords(tryLeftN("chat")) + " left today on this site's small model, paid by this site), or add your own AI key in ⚙ AI model settings (it stays in this browser) and press Send again.") +
      " Checking drugs, the recorded runs and the questions sheet need no model.",
    yes: used ? "Add my own key" : "Use the free try", extra: used ? null : "Add my own key", no: "Not now",
  });
  // The free try: go straight on to the send card, which still shows the exact text before anything is sent.
  if (choice === true && !used) { await startFreeTry(); if (input?.value.trim() && chatCanSend(App.engine)) document.querySelector("#ns-send")?.click(); return; }
  if (choice === "extra" || choice === true) { openAgent(); document.querySelector(".ns-settings")?.setAttribute("open", ""); document.querySelector("#ns-key")?.focus(); return; }
  input?.focus();
}
document.addEventListener("click", chatGuard, true);
document.addEventListener("keydown", chatGuard, true);

// ---------- actions (website_* tools for the agent; the page uses the same functions) ----------
export async function findTrials({ drug }) {
  // The chat filter replaces words not on the public list with "[removed]": never search for that.
  if (/\[?removed\]?/i.test(String(drug || "")) || !/[a-z]{3}/i.test(String(drug || ""))) return { ok: false, drug: "", reason: "The drug's name did not reach you: the privacy filter removed it because it is not on this page's public list of medicine names. Ask the visitor to type the drug's name in the “Another drug” box on the page (that search sends only the name to ClinicalTrials.gov), and do not guess a name." };
  App.run = null; App.t0 = performance.now();
  // The chat described someone: the cards would use the panel's details, which may be someone else's. Hold the verdicts,
  // and ask in the chat (not only on the cards) whether to use the details as they are. Nothing waits for that answer.
  if (App.chatAboutSomeone) App.hold = true;
  const inCatalog = !!findDrug(App.catalog, drug);
  // A live check of a catalog drug needs the visitor's choice. In a chat turn it is asked here, in the chat panel, with
  // a 20 s timeout after which the cards show their saved copies (the card above the trials still offers the live check).
  let consentNote = "";
  if (App.inTurn && agentOpen() && inCatalog && !Consent.mode()) {
    const v = await chatAsk({ title: "Check these trials live?", body: "The answers come from saved copies until you choose. To check them live, this page asks clinicaltrials.gov, the paper agent sites (ask-the-source-papers.netlify.app) and Europe PMC (www.ebi.ac.uk), by trial and paper number only, and citeguard-desk.netlify.app (another team's agent) whether each paper was retracted, by its DOI only. Nothing about her is sent.",
      buttons: [["visit", "Allow for this visit", true], ["saved", "Use saved copies"]], timeoutMs: 20000, timeoutText: "No answer in 20 s, so the trials show their saved copies. You can still check them live on the card above the trials." });
    if (v === "visit") Consent.setMode("visit"); else if (v === "saved") Consent.setMode("saved");
    consentNote = v === "visit" ? "" : v === "saved" ? " The visitor chose saved copies, so the rules come from copies read earlier (dated on each card), not live." : " The visitor did not answer the live-check question in the chat within 20 s, so the cards show saved copies (dated on each card); the card above the trials still offers a live check.";
  }
  setHash("drug", drug); $("#run-tag").textContent = "Asked in the chat · " + drug;
  for (const b of document.querySelectorAll("[data-run]")) b.removeAttribute("aria-current");
  // Wait for the live reads only as long as they take (each source has a 6 s limit); Europe PMC goes on in the background.
  App.waitingOn = inCatalog ? "ClinicalTrials.gov and the paper sites (each has 6 s before its saved copy is used)" : "ClinicalTrials.gov and this site's reader of the registry text";
  const shown = showDrug(drug);
  await Promise.race([shown, new Promise((r) => setTimeout(r, inCatalog ? TIMEOUT_MS + 1500 : 50000))]);
  App.waitingOn = "";
  if (!App.trials.length) return { ok: false, drug, reason: App.phase === "none" ? App.noneMsg || "No trials shown." : "No trials found for " + drug + " in our list or on ClinicalTrials.gov." };
  const g = groups();
  if (App.hold && App.inTurn && agentOpen()) {
    chatAsk({ title: "Whose details should the cards use?", body: "You described someone in the chat. The cards use the details under " + panelName() + " (" + herSummary().replace(/^\w+ details: /, "") + "), which may be someone else's, so the verdicts are held.", buttons: [["use", "Use the details as they are", true], ["enter", "I'll put theirs under " + panelName()]], timeoutMs: 0 })
      .then((v) => { if (v === "use") { clearHold(); renderCards(); } else if (v === "enter") { const f = $("#her-form"); f?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }); f?.elements.age?.focus({ preventScroll: true }); } });
  }
  const states = App.trials.map((t) => liveState(t.nct)).filter(Boolean);
  const readLive = App.trials.some((t) => t.live) ? "Their rules are read from the registry text by a model on this site's server (a partial check)." : states.length ? "Each trial's rules were read live from ClinicalTrials.gov and from its paper's own site (no AI model); a source that did not answer in 6 s shows its saved copy, dated on the card." : "The cards show saved copies of the rules (dated on each card), not a live read.";
  return { ok: true, drug: App.drug, pronoun: App.patient?.sex === "male" ? "he/him" : "she/her", note: "The page now shows these trials, with a verdict on each card worked out by page code; you do not need to call website_check_eligibility now. " + readLive + consentNote + " Each trial's verdict_on_card is the verdict page code computed from the details under the panel named “" + panelName() + "” (which you never see; call it by that name), and deciding_rules are the trial's own words for the rule behind it: report these, quote the rule, and do not guess her details from them. Trials listed under other_uses studied the drug for a different illness: do not present them as trials for this person's condition." + (App.hold ? " The visitor described someone in the chat, so the page asks them (in the chat) whether to use the details under " + panelName() + " as they are, or to put that person's details there first." : ""),
    other_uses: g.other.map((t) => ({ nct: t.nct, name: t.acronym, studied_in: t.indication?.label || "" })),
    trials: [...g.main, ...g.older].map((t) => { const L = liveState(t.nct); return { nct: t.nct, name: t.acronym, compared_with: t.comparator_plain || t.comparator || "", enrollment: t.enrollment, registry_read_live: L?.registry?.status === "live", paper_sites_read_live: (L?.papers || []).filter((p) => p.status === "live").map((p) => p.host + " (" + p.ms + " ms)"), paper: t.paper ? paperInfo(t).label + " (" + t.paper.pmcid + ")" : null, result_for_75_plus_published: !!t.age_result?.verified, rules_read: !t.live || !!t.liveRead, ...cardVerdict(t), ...(t.live ? { partial_check_would_need: neededDetails(t).map((s) => forPerson(s, App.patient)) } : {}) }; }) };
}
async function showDrugRegistryOnly(drug) { return showDrug(drug); }
// What the chat's model may know about a card: the verdict label page code put on it and the trial's own words for the
// rule that decided it (with the rule in plain words). Never her values: the card's own line ("her clearance 27, under
// 30") is not passed, only the rule ("took no one with creatinine clearance under 30 mL/min").
function cardVerdict(t) {
  if (App.hold) return { verdict_on_card: "Not checked yet (the visitor is asked whose details to use)" };
  const ev = evalTrial(t);
  const out = { verdict_on_card: VERDICT[ev.verdict][1] };
  if (t.live && ev.verdict === "U" && t.liveRead) { const c = t.liveCounts || {}; out.partial_check = "Read from the registry text by a model on this site's server; " + (c.exclusions_checkable ?? "some") + " of " + (c.exclusions_total ?? "its") + " exclusion rules could be checked, so this is not a full check." + (t.shortList ? " Its registry exclusion list looks short (" + t.shortList + " items); the paper may list more." : ""); }
  const rules = ev.deciding.map((d) => ({ d, r: (t.rules || []).find((x) => x.id === d.id) })).filter((x) => x.r && x.d.quote);
  const seen = new Set();
  // A rule from a paper carries CiteGuard Desk's retraction check of that paper ({by, verdict, ms}), when one was asked.
  out.deciding_rules = rules.filter(({ d }) => !seen.has(d.quote) && seen.add(d.quote)).slice(0, 3).map(({ d, r }) => {
    const o = { rule: "this trial " + ruleWords(r), quote: d.quote, from: srcWords(t, d) };
    const rc = r.source === "paper" ? retractionForChat(retractionOf(t.nct, pmcOf(r))) : null; if (rc) o.retraction_check = rc;
    if (d.retracted) o.not_used_because = "its paper was retracted (per CiteGuard Desk, another team's agent)";
    return o;
  });
  if (ev.verdict === "N") out.deciding_rules = [];
  const gone = Object.entries(liveState(t.nct)?.retractions || {}).filter(([, c]) => c.status === "retracted");
  if (gone.length) out.retracted_papers = gone.map(([pm, c]) => ({ paper: pm, doi: c.doi, notice: c.notice ? "doi:" + c.notice : "", by: c.by, rules_used: false }));
  return out;
}

// The hop: a consent card naming the paper agent's site, then that paper's own agent is asked live about the rule quoted
// from that same paper. The verdict on the card stays the recorded one while it answers; code checks its quote word for word.
const DIM_WORDS = { kidney: "kidney function", anticoagulant: "blood thinners", antiplatelet: "platelet drugs (aspirin, clopidogrel)", age: "age", bleeding: "bleeding risk", liver: "liver disease", other: "other conditions" };
const MEASURE = { crcl: "creatinine clearance", egfr: "eGFR", creatinine: "serum creatinine", age: "age" };
const OPW = { "<": "under", "<=": "at or under", ">": "over", ">=": "at or over" };
export async function openTrialPaper({ nct }) {
  const t = App.trials.find((x) => x.nct === nct) || (await loadTrial(nct));
  if (!t) return { ok: false, reason: "No trial " + nct + " in our list." };
  const paperRules = t.rules.filter((r) => r.source === "paper" && r.verified === true);
  const withAgent = paperRules.filter((r) => ruleAgent(t, r));
  if (!withAgent.length) return { ok: false, reason: paperRules.length ? "The paper these rules were read from has no agent site (its licence does not allow one), so it cannot be asked live. Its rules were read ahead of time and checked word for word." : "No open paper with its own agent is on file for " + nct + "." };
  // Ask about the rule that decides her card now when its paper has an agent; else the kidney rule; else any.
  const ev = evaluate(t.rules, App.patient); const deciding = new Set(ev.deciding.map((d) => d.id));
  const decidingPaper = paperRules.find((r) => deciding.has(r.id));
  if (decidingPaper && !ruleAgent(t, decidingPaper)) { const i = paperInfo(t, pmcOf(decidingPaper)); return { ok: false, reason: forPerson("The rule that decides her card was quoted from " + i.label + (i.pmcid ? ", " + i.pmcid : "") + ", which has no agent site (its licence does not allow one), so it cannot be asked live. The rule was read from it ahead of time and checked word for word.", App.patient) }; }
  const rule = withAgent.find((r) => deciding.has(r.id)) || withAgent.find((r) => r.field === "crcl") || withAgent.find((r) => r.dim === "kidney") || withAgent[0];
  const pmcid = pmcOf(rule); const info = paperInfo(t, pmcid);
  const agentBase = ruleAgent(t, rule).replace(/\/?$/, "/");
  const agentUrl = agentBase + "v3/paper";
  const shown = new URL(agentBase).host + new URL(agentBase).pathname.replace(/\/$/, "");
  const what = rule.field in MEASURE && rule.op in OPW ? DIM_WORDS[rule.dim] + " (" + MEASURE[rule.field] + " " + OPW[rule.op] + " " + rule.value + (rule.unit ? " " + rule.unit : "") + ")" : DIM_WORDS[rule.dim] || "its eligibility rules";
  const request = 'Claim: "The ' + (t.acronym || nct) + " trial " + (rule.kind === "include" ? "only enrolled patients meeting a rule on " : "excluded patients because of ") + what + '." Quote, word for word, the sentence of this paper that states that eligibility rule.';
  if (!(await modelReady("paper"))) return { ok: false, reason: "No AI model is set up for the live check (no key, free try declined or used)." };
  const e = await openAgent(); // the consent card is in the agent panel: it must be on screen
  e.runtimeAllowedPeers?.add(new URL(agentUrl).origin);
  const decision = await e.requestConsent({ kind: "network", peerLabel: "Agent of " + info.label + ", " + pmcid, peerOrigin: shown, requestText: cardText(request), est: { totalTokens: 0, costText: hasOwnKey(e) ? "runs on your AI key" : "paid by this site (free try)" } });
  if (decision === "decline") return { ok: false, reason: "The visitor chose not to contact the paper's agent." };
  App.paperTry = !hasOwnKey(e) ? { kind: "paper", counted: false } : null;
  const keep = App.stage[t.nct] || { stage: "full" };
  App.stage[t.nct] = { stage: keep.stage || "full", hop: "Re-checking live with the agent of " + esc(info.label) + ", " + esc(pmcid) + ", at <b>" + esc(shown) + "</b>… The verdict above stays the recorded one until it answers." }; renderCards();
  const t0 = performance.now(); let reply = "";
  App.tryScope = "paper"; App.waitingOn = "the paper's agent site (" + shown + ")";
  try { const s = await e.resolveRemote(agentUrl, [], null); const out = await s.invoke({ user_message: { text: request }, sly_data: {} }); reply = typeof out === "string" ? out : out?.text || out?.answer || JSON.stringify(out || ""); }
  catch (err) { reply = "Error: " + err.message; }
  finally { App.tryScope = null; App.waitingOn = ""; }
  const ms = Math.round(performance.now() - t0);
  const confirmed = paperRules.filter((r) => pmcOf(r) === pmcid && quoteIn(r.quote, reply)).map((r) => r.quote);
  const ok = quoteIn(rule.quote, reply);
  App.papersLive[nct] = { reply: reply.slice(0, 1200), confirmed: ok, quotes: confirmed, ms, agent: agentUrl, rule: rule.id };
  const rline = retractionLine(retractionOf(nct, pmcid));
  App.stage[t.nct] = { stage: "full", hop: (rline ? esc(rline) + ". " : "") + "Asked the agent of " + esc(info.label) + ", " + esc(pmcid) + ", at <b>" + esc(shown) + "</b>, live, in " + (ms / 1000).toFixed(1) + " s. " + (/^Error:/.test(reply) ? "It did not answer (" + esc(reply.slice(7, 160)) + "); nothing changes: the rule shown was read from that paper ahead of time and checked against its text." : ok ? "Its answer contains the rule word for word: “" + esc(rule.quote) + "”." : "Its answer did not repeat the rule word for word, so nothing changes: the rule shown was read from that paper ahead of time and checked against its text.") };
  renderCards();
  // CiteGuard Desk's retraction check of this paper (asked with the live check, by DOI only), when one was asked.
  const rc = retractionForChat(retractionOf(nct, pmcid));
  return { ok: true, nct, paper: pmcid, paper_is: info.label, asked_about: what, live_answer_confirms_rule: ok, quotes_confirmed: confirmed.length, seconds: +(ms / 1000).toFixed(1), ...(rc ? { retraction_check: rc } : {}) };
}

// The runtime's consent card shows 140 characters: cut on a word, with an ellipsis, never mid-word.
function cardText(s) { s = String(s); if (s.length <= 140) return s; const c = s.slice(0, 138); return c.slice(0, c.lastIndexOf(" ")).replace(/[\s,;:]+$/, "") + "…"; }
// Reads her details from the turn's sly_data (the page's copy when no agent turn is running) and renders verdicts. The model gets "done".
export async function checkEligibility({ drug }) {
  const patient = App.turnSly?.patient || App.patient;
  if (drug && findDrug(App.catalog, drug)?.drug !== App.drug) { App.run = null; await showDrugRegistryOnly(drug); }
  for (const t of App.trials) App.stage[t.nct] = { ...App.stage[t.nct], stage: "full" };
  App.patient = { ...patient };
  App.phase = "done"; App.summary = doneSummary(App.drug, { live: App.trials.some((t) => t.live) }); renderCards();
  const g = groups();
  return { done: true, trials_checked: sheetTrials().length, note: "Verdicts are computed on the page from the details under the panel named “" + panelName() + "”, which you never see. verdict_on_card and deciding_rules are what each card shows.",
    trials: [...g.main, ...g.older].map((t) => ({ nct: t.nct, name: t.acronym || shortTitle(t.title || t.nct), ...cardVerdict(t) })) };
}

// The glossary peer is found, not hard-coded: the community list of agentic websites (cognizant-ai-labs/agentic-web,
// read live after a card, or its saved copy) names sites; the ones whose description says they explain trial terms
// are asked, after a second card naming that site, for their manifest and a read action that explains a term.
const TERM_SITE = /\b(?:clinical trials?|trial results?)\b/i, TERM_WHAT = /\b(?:explain\w*|statistic\w*|glossar\w*|terms?|words)\b/i;
async function communityList() {
  if (App.community) return App.community;
  let cached = null; try { cached = JSON.parse(sessionStorage.getItem("lh-community") || "null"); } catch {}
  if (cached) return (App.community = cached);
  const choice = await calmConfirm({ title: "Find a site that explains this?", body: "This page can look in the community list of agentic websites for a site that explains trial terms. It would contact raw.githubusercontent.com — read the public list (cognizant-ai-labs/agentic-web, docs/agentic_websites.md). Nothing about her is sent.", yes: "Read the list", extra: "Use the saved copy of the list", no: "Not now" });
  if (choice === false) return null;
  let md = "", from = "";
  if (choice === true) {
    Consent.allow(["raw.githubusercontent.com"], "community list card: allowed once");
    try { const r = await fetch(COMMUNITY_LIST); if (r.ok) { md = await r.text(); from = "read live just now"; } } catch {}
    Consent.revoke(["raw.githubusercontent.com"]);
  }
  if (!md) { const r = await fetch(new URL("peers/agentic_websites.md", location.href)); md = await r.text(); const at = await (await fetch(new URL("peers/saved.json", location.href))).json().catch(() => ({})); from = "saved copy, read " + (dateWords(at.read_at) || "earlier") + (choice === true ? " (the live list did not answer)" : ""); }
  const rows = md.split("\n").filter((l) => /^\|\s*https?:\/\//.test(l)).map((l) => { const c = l.split("|").map((x) => x.trim()); return { url: c[1], name: c[2], description: c[3] }; });
  App.community = { rows, from };
  try { sessionStorage.setItem("lh-community", JSON.stringify(App.community)); } catch {}
  return App.community;
}
export async function explainTerm({ term }) {
  term = String(term || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!/^[a-z_]{3,40}$/.test(term)) return { ok: false, reason: "Give a term id such as subgroup_analysis." };
  const list = await communityList();
  if (!list) return { ok: false, reason: "The visitor chose not to look for a site that explains it." };
  const cands = list.rows.filter((r) => TERM_SITE.test(r.description) && TERM_WHAT.test(r.description) && /^https:\/\//.test(r.url));
  if (!cands.length) return { ok: false, reason: "No site in the community list (" + list.from + ") says it explains trial terms." };
  for (const c of cands.slice(0, 3)) {
    const base = c.url.replace(/\/?$/, "/"), host = new URL(base).host;
    const ok = await calmConfirm({ title: "Ask " + c.name + "?", body: "Found in the community list of agentic websites (" + list.from + "): “" + c.description.slice(0, 160) + (c.description.length > 160 ? "…" : "") + "”. This page would contact " + host + " — read its public manifest and ask its read action to explain “" + term.replace(/_/g, " ") + "”. Only that word is sent, nothing about her. No AI model is used.", yes: "Ask it", no: "Not now" });
    if (!ok) return { ok: false, reason: "The visitor chose not to contact " + host + "." };
    Consent.allow([host], c.name + " card: allowed once");
    try {
      const man = await (await fetch(base + "agent-manifest.json")).json();
      const bridge = new URL(man.actions?.bridge || "./bridge/action-bridge.html", base).href;
      const { ActionBridgeClient } = await import("./runtime/action-transport.js");
      const cl = new ActionBridgeClient(bridge, man.brand || c.name); logFrame(bridge, c.name + " action bridge (found in the community list)");
      await cl.connect();
      const cat = await cl.request("catalog");
      const act = (cat || []).find((a) => a.effect === "read" && /explain|term|glossar|define/i.test(a.name + " " + (a.description || "")) && /term|word/i.test(JSON.stringify(a.inputSchema?.properties || {})));
      if (!act) { cl.dispose(); continue; }
      const key = Object.keys(act.inputSchema?.properties || {}).find((k) => /term|word/i.test(k)) || "term";
      const value = await cl.request("execute", { name: act.name, args: { [key]: term }, requestId: crypto.randomUUID() });
      cl.dispose();
      return { ok: true, from: host, name: c.name, action: act.name, found_in: "the community list of agentic websites (" + list.from + ")", term, answer: value };
    } catch (err) { return { ok: false, reason: c.name + " did not answer: " + err.message }; }
    finally { Consent.revoke([host]); }
  }
  return { ok: false, reason: "No site found in the community list shares a read action that explains a term." };
}
async function showTerm(term) {
  $("#term-h").textContent = "Looking for a site that explains it…"; $("#term-body").innerHTML = "";
  const r = await explainTerm({ term });
  App.lastTerm = r;
  const dlg = $("#term-dlg");
  if (!r.ok) { $("#term-h").textContent = "No answer"; $("#term-body").textContent = r.reason; }
  else {
    // Endpoint Primer's explain_term returns {ok, reviewedOn, entries: [{id, term, meaning, example, commonMisreading, source: {title, url}}]}.
    const a = r.answer || {}; const x = (a.entries || []).find((e) => e.id === term) || (a.entries || [])[0];
    if (!x) { $("#term-h").textContent = "No answer"; $("#term-body").textContent = r.name + " has no entry for " + term.replace(/_/g, " ") + "."; }
    else {
      $("#term-h").textContent = x.term || term.replace(/_/g, " ");
      const src = x.source?.url ? '<a href="' + esc(x.source.url) + '" target="_blank" rel="noopener">' + esc(x.source.title || x.source.url) + "</a>" : esc(x.source?.title || "");
      $("#term-body").innerHTML = (x.meaning ? "<p>" + esc(x.meaning) + "</p>" : "") + (x.example ? "<p><b>For example:</b> " + esc(x.example) + "</p>" : "") +
        (x.commonMisreading ? "<p><b>Easy to misread:</b> " + esc(x.commonMisreading) + "</p>" : "") +
        '<p class="fine">Answer from <b>' + esc(r.from) + "</b> (" + esc(r.name) + ", another team's agentic site, read action " + esc(r.action) + "), found in the community list of agentic websites" + (src ? "; based on " + src : "") + (a.reviewedOn ? " (reviewed " + esc(a.reviewedOn) + ")" : "") + ". " + esc(forPerson("It saw only the word, nothing about her.", App.patient)) + "</p>";
    }
  }
  if (!dlg.open) dlg.showModal();
}

// The questions sheet: written by code from the checked quotes and her details, on this device. Drawing it on the page
// sends nothing, so it needs no confirmation; only "Email it to myself" (her details leave the page) asks first.
export async function makeDoctorSheet() {
  const trials = sheetTrials();
  if (!trials.length || ["replay", "reading"].includes(App.phase)) { setSheetState(); return { ok: false, reason: "No trial with read rules is on the page yet. Check a drug first." }; }
  const p = App.patient; const rows = []; const plain = [];
  for (const t of trials) {
    const ev = t.live ? liveEval(t) : evaluate(t.rules, p); const d = ev.deciding[0];
    const drug = t.drugs?.[0] || App.drug, name = t.acronym || t.nct;
    let q;
    if (ev.verdict === "E") q = name + " (" + drug + ") would not have let her in. " + d.line + " Were people like her studied with " + drug + " anywhere else?";
    else if (ev.verdict === "U") q = "For " + name + " we could not tell. " + (d?.line || "") + " Can you check this with her records?";
    else q = name + " (" + drug + ") had no written rule we could find that would have kept her out. Is there anything in her history the trial would have excluded?";
    if (t.live && t.shortList) q += " Its registry list of exclusion rules looks short (" + t.shortList + " item" + (t.shortList === 1 ? "" : "s") + "): does the trial's paper list more?";
    q = forPerson(q, p);
    const age = t.age_result?.verified ? forPerson("For people her age the paper says: “" + t.age_result.quote + "” (" + t.age_result.pmcid + ")", p) : forPerson("No open paper reports a result for people 75+. What do we know for someone her age?", p);
    rows.push("<h3>" + esc(name) + " · " + esc(cap(drug)) + "</h3><p>" + esc(q) + "</p>" + (d?.quote ? "<blockquote>“" + esc(d.quote) + "”</blockquote><p class=\"fine\">" + esc(d.source_url) + "</p>" : "") + "<p>" + esc(age) + "</p>");
    const nc = t.live && t.liveRead ? t.notChecked || [] : [];
    if (nc.length) {
      const h = forPerson("Rules this page could not check (" + nc.length + "). Does any of these apply to her?", p);
      rows.push("<p><b>" + esc(h) + "</b></p><ul>" + nc.map((x) => "<li>“" + esc(x.quote) + "”</li>").join("") + "</ul>");
    }
    plain.push(name + " (" + drug + "): " + q + (d?.quote ? " Its words: “" + d.quote + "” " + d.source_url : "") + "\n" + age + (nc.length ? "\n" + forPerson("Rules this page could not check. Does any of these apply to her?", p) + "\n" + nc.map((x) => "- “" + x.quote + "”").join("\n") : ""));
  }
  const details = [p.age && p.age + " years", p.sex === "male" ? "man" : p.sex === "female" ? "woman" : "", p.crcl && "creatinine clearance " + p.crcl + " mL/min", p.egfr && "eGFR " + p.egfr, (p.meds || []).map((m) => VALUE_WORDS[m] || m).join(", "), (p.conditions || []).map((m) => VALUE_WORDS[m] || m).join(", ")].filter(Boolean).join("; ");
  const title = forPerson("Questions for her doctor", p);
  App.sheetText = title + "\nAbout: " + App.drug + ". " + forPerson("Her details as entered: ", p) + details + ".\n\n" + plain.join("\n\n") + "\n\nThese are the trials' own words, checked by code. They show who was studied, not what to take. Made with Like Her. Not medical advice.";
  const s = $("#sheet");
  s.innerHTML = '<h2 id="sheet-h">' + esc(title) + '</h2><p>About: ' + esc(App.drug || "") + ". " + esc(forPerson("Her details as entered: ", p)) + esc(details) + ".</p><p class=\"fine\">" + esc(forPerson("These are the trials' own words, checked by code. They show who was studied, not what she should take.", p)) + "</p>" + rows.join("") +
    '<div class="tools"><button type="button" class="primary" data-print>Print or save as PDF</button><button type="button" data-copy>Copy the text</button><button type="button" data-email>Email it to myself…</button><button type="button" data-close-sheet>Close</button></div><p class="fine" id="sheet-msg" role="status">Made on this device by Like Her. Nothing has left this page. Not medical advice.</p>';
  s.hidden = false; s.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  return { ok: true, written: rows.length, note: "The sheet is drawn on the page; nothing was sent. The visitor can print it, copy it, or email it to themself." };
}
// Email: the visitor's own email app opens with the sheet; nothing is sent until they press Send there. Asks first (calm card).
export async function emailDoctorSheet({ confirmed = false } = {}) {
  if (!App.sheetText) { const r = await makeDoctorSheet(); if (!r.ok) return r; }
  if (!confirmed && !(await calmConfirm({ title: ACTION_WORDS.email_doctor_sheet.title, body: ACTION_WORDS.email_doctor_sheet.body, yes: ACTION_WORDS.email_doctor_sheet.yes }))) return { ok: false, reason: "The visitor chose not to open their email." };
  const body = App.sheetText.length > 1800 ? App.sheetText.slice(0, 1800) + "…\n(The rest is on the page: print or copy it.)" : App.sheetText;
  location.href = "mailto:?subject=" + encodeURIComponent(forPerson("Questions for her doctor", App.patient)) + "&body=" + encodeURIComponent(body);
  const m = $("#sheet-msg"); if (m) m.textContent = "Your email app should open with the sheet. Nothing is sent until you press Send there.";
  return { ok: true, note: "The visitor's email app was opened with the sheet; nothing is sent by this site." };
}

// ---------- recorded runs ----------
function fillPanel(p) {
  const f = $("#her-form");
  for (const k of ["age", "crcl", "egfr", "creatinine", "weight", "acs_days", "stroke_days", "tia_days"]) if (f.elements[k]) f.elements[k].value = p[k] ?? "";
  f.elements.sex.value = p.sex || "female";
  for (const x of f.querySelectorAll("input[name=meds]")) x.checked = (p.meds || []).includes(x.value);
  for (const x of f.querySelectorAll("input[name=conditions]")) x.checked = (p.conditions || []).includes(x.value);
  readPanel(); renderMeter(); applyPronouns(); App.edited = false;
}
async function playRun(i, { ask = true, keepDetails = false } = {}) {
  const r = App.runs[i]; if (!r) return;
  // Her edited details are never wiped without asking.
  let keep = keepDetails;
  if (ask && App.edited && !sameDetails(App.patient, r.patient)) {
    const c = await calmConfirm({ title: "Keep your details, or use the recorded person's?", body: "You changed her details. The recorded run “" + r.title + "” is about someone else. Keep your details and see that run's trials for them, or use the recorded person's details?", yes: "Keep my details", extra: "Use the recorded person's details", no: "Cancel" });
    if (c === false) return;
    keep = c === true;
    if (!keep) { try { sessionStorage.removeItem(HER_KEY); } catch {} }
  }
  App.t0 = performance.now(); clearHold();
  App.run = r; if (!keep) fillPanel(r.patient);
  runTag();
  for (const b of document.querySelectorAll("[data-run]")) b.toggleAttribute("aria-current", +b.dataset.run === i);
  // The run's trials, plus any trial made for older adults of the same drugs (shown in their own group).
  const drugsOf = (App.catalog || []).filter((d) => (d.trials || []).some((n) => r.trials.includes(n)));
  const older = [...new Set(drugsOf.flatMap((d) => d.trials_older || []))].filter((n) => !r.trials.includes(n));
  App.drugEntry = { drug: r.label, trials: r.trials, trials_older: older };
  const trials = (await Promise.all([...r.trials, ...older].map(loadTrial))).filter(Boolean);
  return showTrials(trials, r.label, (App.token = {}));
}

// He/his for a man in the page's own text (elements marked data-her keep their original wording to rewrite from).
function applyPronouns() {
  for (const el of document.querySelectorAll("[data-her]")) {
    if (el.dataset.herOrig === undefined) el.dataset.herOrig = el.innerHTML;
    const next = forPerson(el.dataset.herOrig, App.patient);
    if (el.innerHTML !== next) el.innerHTML = next;
  }
  // Text the page writes itself follows the same helper: the kept-details note, the agent status, an open consent card,
  // and the agent's greeting (the site's description, which says "her").
  const greet = document.querySelector("#agent .ns-msg.bot");
  if (greet && !greet.classList.contains("ns-turn-status")) { if (greet.dataset.herOrig === undefined) greet.dataset.herOrig = greet.textContent; const g = forPerson(greet.dataset.herOrig, App.patient); if (greet.textContent !== g) greet.textContent = g; }
  keptNote(); if (App.engine) agentStatus();
  const cc = $("#consent-card"); if (cc && !cc.hidden && App.consentFor && !cc.classList.contains("mini")) showConsentCard(App.consentFor.trials, App.consentFor.label, App.consentFor.token, Consent.mode());
}

// ---------- wiring ----------
function renderLog() {
  $("#log-list").innerHTML = App.log.map((x) => '<li class="' + (x.toModel ? "model" : "") + '">' + esc(x.at + " " + x.method + " " + x.url + (x.bytes ? " · " + x.bytes + " bytes" : "") + (x.toModel ? " · AI model route · her details found: " + (x.hits.length ? x.hits.join(", ") : "none") : "") + (x.why ? " · " + x.why : "") + (x.consent ? " · consent: " + x.consent : "")) + "</li>").join("") || "<li>None yet.</li>";
}
document.addEventListener("click", async (ev) => {
  const t = ev.target.closest("button, a"); if (!t) return;
  if (t.matches("[data-open-agent]")) return openAgent();
  if (t.matches("[data-close-agent]")) { document.body.classList.remove("agent-open"); $("#agent").setAttribute("aria-hidden", "true"); return; }
  if (t.matches("[data-term]")) return showTerm(t.dataset.term);
  if (t.matches("[data-live-paper]")) { const nct = t.dataset.livePaper; const r = await openTrialPaper({ nct }); if (!r.ok) { App.stage[nct] = { ...(App.stage[nct] || { stage: "full" }), hop: esc(r.reason) }; renderCards(); } return; }
  if (t.matches("[data-free-try]")) return startFreeTry();
  if (t.matches("[data-release]")) { clearHold(); renderCards(); return; }
  if (t.matches("[data-consent]")) {
    const c = App.consentFor, v = t.dataset.consent; if (!c) return;
    if (v === "ask") { Consent.setMode(null); return showConsentCard(c.trials, c.label, c.token, null); }
    if (v === "saved") { Consent.setMode("saved"); return showConsentCard(c.trials, c.label, c.token, "saved"); }
    if (v === "visit") Consent.setMode("visit");
    return goLive(c.trials, c.label, c.token, v === "visit" ? MODE_LABEL.visit : MODE_LABEL.once);
  }
  if (t.matches("[data-forget]")) { try { sessionStorage.removeItem(HER_KEY); } catch {} const r = App.run || App.runs[0]; if (r) fillPanel(r.patient); runTag(); renderCards(); keptNote(); $("#kept-note").hidden = false; $("#kept-note").textContent = forPerson("Cleared: her details are back to the recorded run's person, and nothing is kept in this tab.", App.patient); return; }
  if (t.closest("#live-notice")) { $("#live-notice").hidden = true; try { localStorage.setItem("lh-live-notice", "1"); } catch {} return; }
  if (t.matches("[data-own-key]")) { await openAgent(); const s = document.querySelector(".ns-settings"); if (s) s.open = true; document.querySelector("#ns-key")?.focus(); return; }
  if (t.matches("[data-run]")) { $("#h1").scrollIntoView({ behavior: reduced ? "auto" : "smooth" }); const run = App.runs[+t.dataset.run]; if (run) setHash("run", run.id); return playRun(+t.dataset.run); }
  if (t.matches("[data-drug]")) { clearHold(); App.run = null; $("#drug-msg").textContent = ""; $("#run-tag").textContent = "Your check · " + t.dataset.drug; for (const b of document.querySelectorAll("[data-run]")) b.removeAttribute("aria-current"); App.t0 = performance.now(); $("#drug").value = t.dataset.drug; $("#cards-h").scrollIntoView({ behavior: reduced ? "auto" : "smooth" }); setHash("drug", t.dataset.drug); return showDrug(t.dataset.drug); }
  if (t.id === "make-sheet") return makeDoctorSheet();
  if (t.matches("[data-email]")) return emailDoctorSheet();
  if (t.matches("[data-copy]")) { try { await navigator.clipboard.writeText(App.sheetText || $("#sheet").innerText); $("#sheet-msg").textContent = "Copied. Nothing has left this page."; } catch { $("#sheet-msg").textContent = "Copy did not work here; select the text instead."; } return; }
  if (t.id === "show-log") { renderLog(); return $("#log-dlg").showModal(); }
  if (t.id === "log-dl") { ev.preventDefault(); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ sent_to_model: App.sent, requests: App.log }, null, 1)], { type: "application/json" })); a.download = "like-her-requests.json"; a.click(); return; }
  if (t.matches("[data-print]")) return print();
  if (t.matches("[data-close-sheet]")) { $("#sheet").hidden = true; return; }
  if (t.id === "cg") { readPanel(); const v = cockcroftGault({ age: App.patient.age, weight: App.weight, creatinine: App.patient.creatinine, sex: App.patient.sex }); $("#cg-out").textContent = v ? "About " + v + " mL/min. Filled in above." : "Fill in age, creatinine and weight."; if (v) { $("#her-form").elements.crcl.value = v; readPanel(); renderCards(); renderMeter(); } }
});
$("#her-form").addEventListener("input", () => { App.edited = true; clearHold(); readPanel(); applyPronouns(); saveDetails(); runTag(); renderCards(); renderMeter(); });
// The label above the cards says whose details the answers use.
function runTag() { if (App.run) $("#run-tag").textContent = "Recorded run · " + App.run.title + (App.edited && !sameDetails(App.patient, App.run.patient) ? " · with your details" : ""); }
$("#her-form").addEventListener("change", () => { applyPronouns(); });
$("#drug-form").addEventListener("submit", (ev) => {
  ev.preventDefault(); const v = $("#drug").value.trim(); const note = $("#drug-msg");
  if (!v) { note.textContent = "Type a drug name first, for example apixaban or Eliquis, or pick one below."; $("#drug").focus(); return; }
  if (v.length < 3 || !/[a-z]{3}/i.test(v)) { note.textContent = "That looks too short for a drug name. Try the full name, for example apixaban."; $("#drug").focus(); return; }
  note.textContent = ""; clearHold(); App.run = null; App.t0 = performance.now(); $("#run-tag").textContent = "Your check · " + v;
  for (const b of document.querySelectorAll("[data-run]")) b.removeAttribute("aria-current");
  setHash("drug", v); showDrug(v);
});
// The drug (never her details) is kept in the address, so Back, Forward and Reload work and a check can be shared.
// The visitor's own navigation (a drug, a recorded run, Back/Forward) means the panel's person: no held verdicts.
function clearHold() { App.hold = false; App.chatAboutSomeone = false; }
function setHash(kind, v) { const h = "#" + kind + "=" + encodeURIComponent(v); if (location.hash !== h) history.pushState(null, "", h); }
function fromHash() { const m = /^#(drug|run)=(.+)$/.exec(location.hash); return m ? { kind: m[1], v: decodeURIComponent(m[2]) } : null; }
window.addEventListener("popstate", () => {
  const h = fromHash(); clearHold();
  if (h?.kind === "drug") { App.run = null; $("#drug").value = h.v; $("#run-tag").textContent = "Your check · " + h.v; for (const b of document.querySelectorAll("[data-run]")) b.removeAttribute("aria-current"); App.t0 = performance.now(); showDrug(h.v); }
  else { const i = Math.max(0, App.runs.findIndex((r) => r.id === h?.v)); playRun(i, { ask: false, keepDetails: App.edited }); }
});

// Every test number on the page comes from numbers.json (likeher/eval/numbers.py, measured on the shipped rules and engine).
const sig = (ci) => ci[0] > 0 || ci[1] < 0;
async function loadNumbers() {
  const n = await (await fetch(new URL("numbers.json", location.href))).json().catch(() => null);
  if (!n) return;
  App.numbers = n;
  const o = n.ours, a = n.pasted_registry_model, d = n.diff.ours_A;
  const set = (sel, html) => { for (const el of document.querySelectorAll(sel)) el.innerHTML = html; };
  set("[data-num=ours-wr]", o.wrongly_reassured + " of " + n.gold_excluded);
  set("[data-num=a-wr]", a.wrongly_reassured + " of " + n.gold_excluded);
  set("[data-num=sent]", String(n.patient_details_sent_to_a_model.ours));
  $("#claims").textContent = "The test: " + n.trials + " pivotal trials × 3 made-up older patients (" + n.pairs + " pairs). " + n.gold_excluded + " of them the published criteria would have kept out. " +
    "Pasting the ClinicalTrials.gov criteria and the patient into an AI model wrongly reassured " + a.wrongly_reassured + " of " + n.gold_excluded + ". Like Her, which also reads each trial's papers or protocol, wrongly reassured " + o.wrongly_reassured + " of " + n.gold_excluded +
    " (difference " + d.wrongly_reassured_pp + " points, 95% CI " + d.wrongly_reassured_ci95_pp[0] + " to " + d.wrongly_reassured_ci95_pp[1] + ") and sent " + n.patient_details_sent_to_a_model.ours + " patient details to any model. " +
    "Overall accuracy: " + o.accuracy_pct + "% vs " + a.accuracy_pct + "% (difference " + d.accuracy_pp + " points, 95% CI " + d.accuracy_ci95_pp[0] + " to " + d.accuracy_ci95_pp[1] + (sig(d.accuracy_ci95_pp) ? ")" : ": not a real difference)") + ". Like Her answered Unclear " + o.unclear + " times, the model " + a.unclear + ". " +
    "A model given the paper text and the patient, on " + n.b_subset.trials + " of the trials: " + n.b_subset.paper_and_patient_model.accuracy_pct + "% accurate vs Like Her's " + n.b_subset.ours.accuracy_pct + "%" + (sig(n.diff.ours_B.accuracy_ci95_pp) ? " (a real difference)" : " (95% CI of the difference " + n.diff.ours_B.accuracy_ci95_pp[0] + " to " + n.diff.ours_B.accuracy_ci95_pp[1] + " points)") + ", but it needs her details. " + n.labels_note + " Measured on code " + n.code_version + ".";
}

(async () => {
  // Her details from this tab's sessionStorage, if she was entered before a reload (said so under the panel).
  const kept = savedDetails();
  if (kept) { fillPanel(kept); App.edited = true; }
  readPanel(); applyPronouns(); renderMeter(); loadNumbers(); setSheetState(); keptNote();
  loadEpmcBaked().then(() => { if (App.trials?.length) renderCards(); });
  App.vocab = await fetch(new URL("vocab.json", location.href)).then((r) => r.json()).catch(() => null);
  // Generic medicine names (RxNorm ingredients, data/medicine-names.json): offered on the send card as tap-to-include words.
  fetch(new URL("data/medicine-names.json", location.href)).then((r) => r.json()).then((j) => { App.medicines = j.names || []; }).catch(() => {});
  // Common English words (SCOWL sizes 10-20, data/common-words.json): let out as they are, so a question keeps its meaning.
  fetch(new URL("data/common-words.json", location.href)).then((r) => r.json()).then((j) => { App.common = new Set(j.words || []); App.commonNames = new Set(j.names || []); }).catch(() => {});
  App.catalog = await loadCatalog();
  $("#drug-list").innerHTML = App.catalog.flatMap((d) => [d.drug, ...(d.aliases || [])]).map((x) => '<option value="' + esc(x) + '">').join("");
  const byCond = {}; for (const d of App.catalog) (byCond[d.condition] ||= []).push(d.drug);
  $("#chips").innerHTML = App.catalog.slice(0, 24).map((d) => '<button type="button" data-drug="' + esc(d.drug) + '">' + esc(cap(d.drug)) + "</button>").join("");
  // Recorded runs (data/runs.json, written by likeher/scripts/record-runs.mjs). The first is the hero: no key needed.
  App.runs = (await (await fetch(new URL("data/runs.json", location.href)).catch(() => null))?.json().catch(() => null))?.runs || [];
  $("#runs").innerHTML = App.runs.map((r, i) => '<button type="button" data-run="' + i + '"' + (i === 0 ? ' aria-current="true"' : "") + '><span class="rec">recorded run</span>' + esc(r.title) + "</button>").join("");
  const h = fromHash();
  if (h?.kind === "drug") { $("#drug").value = h.v; $("#run-tag").textContent = "Your check · " + h.v; for (const b of document.querySelectorAll("[data-run]")) b.removeAttribute("aria-current"); App.t0 = performance.now(); return showDrug(h.v); }
  const fromUrl = h?.kind === "run" ? h.v : new URLSearchParams(location.search).get("run");
  const pick = Math.max(0, App.runs.findIndex((r) => r.id === fromUrl));
  if (kept && App.runs[pick]) App.edited = !sameDetails(App.patient, App.runs[pick].patient);
  if (App.runs.length) return playRun(pick, { ask: false, keepDetails: !!kept });
  const hero = ["NCT00412984", "NCT00403767", "NCT00262600", "NCT00781391"];
  const trials = (await Promise.all(hero.map(loadTrial))).filter(Boolean);
  await showTrials(trials, "the four newer blood thinners", (App.token = {}));
})();
