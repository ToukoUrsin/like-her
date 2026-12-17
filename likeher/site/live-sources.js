// The live core path. On every drug check, each trial's rules are read live, in parallel, with a time limit:
//  - registry: ClinicalTrials.gov API v2 (CORS-open), by trial id; every registry rule's quote is found again, word for
//    word, in the text it returns (age and sex rules in its structured fields);
//  - paper: the trial paper's own agentic site, on another origin, through its action bridge (the spec runtime's
//    hidden frame; the paper site lists the read for any caller origin, callerOrigins "*"). The read is deterministic:
//    no AI model, no tokens. It is asked by trial id only. Its rule quotes are checked word for word here, and the
//    paper text's SHA-256 it reports is compared with the one pinned in this site's catalog. (Both are this project's,
//    so the page also checks each paper quote against Europe PMC's own copy: app.js checkEpmc.)
// Nothing here runs without the visitor's consent for the origin (consent.js, spec §3.2).
// eligibility.js then binds the verdict from the rules confirmed live. A source that does not answer in time falls
// back to the saved copy in the catalog, and the card says so. Nothing about her is in any of these requests.
import { ActionBridgeClient } from "./runtime/action-transport.js";
import { quoteIn } from "./eligibility.js";
import { Consent } from "./consent.js";
import { CITEGUARD, RETRACTION_TIMEOUT_MS, mapAudit, doiOf } from "./retraction.js";

export const TIMEOUT_MS = 6000;
const RULE_ACTION = "get_eligibility_rules"; // the paper sites' deterministic read (falls back to find_passages)
const cache = new Map(); // per trial, per page load: the reads ask by trial id, so her edits never need a new read

const pmcOf = (r) => r?.pmcid || (String(r?.source_url || "").match(/PMC\d+/) || [""])[0];
const withTimeout = (p, ms, onTimeout) => new Promise((resolve, reject) => {
  const t = setTimeout(() => { onTimeout?.(); reject(new Error("no answer in " + (ms / 1000) + " s")); }, ms);
  p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

/** Every rule source of a trial: the registry, plus one paper site per paper that has an agent. */
export function sourcesOf(t) {
  const papers = new Map();
  for (const r of t.rules || []) {
    if (r.source !== "paper") continue;
    const id = pmcOf(r); const agent = r.agent_url || [t.paper, ...(t.papers || [])].find((p) => p?.pmcid === id)?.agent_url || "";
    if (!papers.has(id)) papers.set(id, { pmcid: id, agent: agent, doi: doiOf(t, id), rules: [] });
    papers.get(id).rules.push(r);
  }
  return { papers: [...papers.values()], protocol: (t.rules || []).filter((r) => r.source === "protocol") };
}

/** The SHA-256 this site's catalog pinned for a paper's text (set by the data build), if any. */
function pinnedSha(t, pmcid) {
  for (const p of [t.paper, ...(t.papers || []), t.age_result]) if (p && p.pmcid === pmcid && (p.text_sha256 || p.sha256)) return p.text_sha256 || p.sha256;
  for (const r of t.rules || []) if (pmcOf(r) === pmcid && r.text_sha256) return r.text_sha256;
  return "";
}

async function readRegistry(t, log) {
  const url = "https://clinicaltrials.gov/api/v2/studies/" + t.nct + "?fields=EligibilityModule";
  const t0 = performance.now(); const ctl = new AbortController();
  const out = { kind: "registry", host: "clinicaltrials.gov", label: "ClinicalTrials.gov", status: "saved", ms: 0, confirmed: [], missing: [] };
  if (!Consent.allowed("clinicaltrials.gov")) { out.error = "no consent"; return out; }
  try {
    const j = await withTimeout(fetch(url, { signal: ctl.signal }).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }), TIMEOUT_MS, () => ctl.abort());
    const em = j.protocolSection?.eligibilityModule || {}; const text = em.eligibilityCriteria || "";
    out.ms = Math.round(performance.now() - t0);
    for (const r of (t.rules || []).filter((x) => x.source === "registry")) {
      const f = r.source_field;
      const ok = f === "minimumAge" || f === "maximumAge" || f === "sex" ? String(em[f] || "").toUpperCase() === String(r.quote || "").toUpperCase() : quoteIn(r.quote, text);
      (ok ? out.confirmed : out.missing).push(r.id);
    }
    out.status = "live";
  } catch (e) { out.ms = Math.round(performance.now() - t0); out.error = e.message; }
  log?.({ method: "GET", url, why: "registry rules, by trial id", ms: out.ms, ok: out.status === "live" });
  return out;
}

import { bridgeUrl } from "./bridge-url.js";
export { bridgeUrl };
// One connected bridge per paper site for the whole page: a second read of the same site (another drug that cites the
// paper, Back, a fresh check) reuses the open frame instead of loading it again.
const bridges = new Map();
function bridgeFor(bridge, host) {
  if (!bridges.has(bridge)) {
    const c = new ActionBridgeClient(bridge, host);
    const p = c.connect().then(() => c.request("catalog")).then((cat) => ({ c, cat }));
    p.catch(() => { c.dispose(); bridges.delete(bridge); });
    bridges.set(bridge, p);
  }
  return bridges.get(bridge);
}
/** Start loading the bridge frames of these trials' paper sites now, in parallel (after consent only). */
export function warmBridges(trials, log) {
  if (Consent.allowed(CITEGUARD.host) && trials.some((t) => sourcesOf(t).papers.some((p) => p.doi))) citeguard(log).catch(() => {});
  for (const t of trials) for (const src of sourcesOf(t).papers) {
    if (!src.agent) continue; const base = src.agent.replace(/\/?$/, "/");
    if (Consent.allowed(new URL(base).host)) bridgeFor(bridgeUrl(base), new URL(base).host + new URL(base).pathname.replace(/\/$/, "")).catch(() => {});
  }
}

async function readPaper(t, src, log) {
  const base = src.agent.replace(/\/?$/, "/");
  const bridge = bridgeUrl(base);
  const host = new URL(base).host + new URL(base).pathname.replace(/\/$/, "");
  const out = { kind: "paper", pmcid: src.pmcid, host, agent: base, status: "saved", ms: 0, confirmed: [], missing: [], rules: null, sha: { pinned: pinnedSha(t, src.pmcid), got: "", ok: false }, action: "" };
  if (!Consent.allowed(new URL(base).host)) { out.error = "no consent"; return out; }
  const consent = Consent.label(new URL(base).host);
  const t0 = performance.now(); let c = null; out.reused = bridges.has(bridge);
  try {
    await withTimeout((async () => {
      const b = await bridgeFor(bridge, host); c = b.c; const cat = b.cat;
      const read = cat.find((a) => a.name === RULE_ACTION && a.effect === "read");
      if (read) {
        const key = (read.inputSchema?.required || Object.keys(read.inputSchema?.properties || {}))[0] || "trial";
        out.action = RULE_ACTION + " {" + key + ": " + t.nct + "}";
        const v = await c.request("execute", { name: RULE_ACTION, args: { [key]: t.nct }, requestId: crypto.randomUUID() });
        const got = Array.isArray(v?.rules) ? v.rules : [];
        out.sha.got = v?.text?.sha256 || v?.text_sha256 || "";
        // The site reports the SHA-256 of the paper text its rules were read from; it must be the one pinned in this
        // site's catalog. (The page does not fetch that text: Europe PMC's own copy is the independent check.)
        out.sha.ok = !!out.sha.pinned && out.sha.got === out.sha.pinned;
        for (const r of src.rules) {
          const m = got.find((g) => quoteIn(r.quote, g.quote || "") || quoteIn(r.quote, g.exact || ""));
          (m ? out.confirmed : out.missing).push(r.id);
        }
        out.answered = got.length;
      } else {
        // Older paper sites: the deterministic passage search, asked with each rule's own words (public text only).
        out.action = "find_passages";
        for (const r of src.rules) {
          const v = await c.request("execute", { name: "find_passages", args: { query: String(r.quote).slice(0, 300) }, requestId: crypto.randomUUID() });
          const said = (v?.passages || []).map((p) => p.text).join("\n");
          (quoteIn(r.quote, said) ? out.confirmed : out.missing).push(r.id);
        }
      }
    })(), TIMEOUT_MS);
    out.status = "live";
  } catch (e) { out.error = e.message; bridges.get(bridge)?.then((b) => b.c.dispose(), () => {}); bridges.delete(bridge); }
  finally { out.ms = Math.round(performance.now() - t0); }
  log?.({ method: "BRIDGE", url: bridge, why: "paper site read " + (out.action || RULE_ACTION) + ", by trial id, through its action bridge; no AI model", ms: out.ms, ok: out.status === "live", consent });
  return out;
}

// The retraction gate (retraction.js): CiteGuard Desk, another team's agent, called through its shared action bridge the
// way the page calls the glossary peer (app.js explainTerm): its agent-manifest.json names the bridge, the bridge's
// catalog lists audit_doi, and execute runs it. One connected frame for the whole page. Only a DOI is sent.
let cgClient = null;
function citeguard(log) {
  if (!cgClient) {
    cgClient = (async () => {
      const t0 = performance.now(); const murl = CITEGUARD.base + "agent-manifest.json"; let man = {}, ok = false;
      try { man = await (await fetch(murl)).json(); ok = true; } catch { /* the default bridge path below */ }
      log?.({ method: "GET", url: murl, why: "CiteGuard Desk's manifest (another team's agent), to find its action bridge", ms: Math.round(performance.now() - t0), ok, noSaved: true });
      const bridge = new URL(man.actions?.bridge || "./bridge/action-bridge.html", CITEGUARD.base).href;
      const c = new ActionBridgeClient(bridge, man.brand || CITEGUARD.name);
      try {
        await c.connect();
        const cat = await c.request("catalog");
        const act = (cat || []).find((a) => a.name === CITEGUARD.action && a.effect === "read");
        if (!act) throw new Error("its bridge shares no read action " + CITEGUARD.action);
        const key = (act.inputSchema?.required || Object.keys(act.inputSchema?.properties || {}))[0] || "query";
        return { c, bridge, key, queue: Promise.resolve() };
      } catch (e) { c.dispose(); throw e; }
    })();
    cgClient.catch(() => { cgClient = null; });
  }
  return cgClient;
}
// Its bridge runs one action at a time (a second request while one runs gets "Invalid or concurrent action request."),
// so the page sends its audit_doi requests one after another. Each has RETRACTION_TIMEOUT_MS from the moment it is sent;
// one still waiting for its turn after QUEUE_LIMIT_MS is not sent (and counts as no answer). The next request goes when
// the one before has answered, or RETRACTION_TIMEOUT_MS after it timed out.
const QUEUE_LIMIT_MS = 20000;
function cgAudit(g, doi, t0) {
  const prev = g.queue; let release; g.queue = new Promise((r) => (release = r)); // the next request waits for this one
  return prev.then(async () => {
    if (performance.now() - t0 > QUEUE_LIMIT_MS) { release(); throw new Error("not sent: still waiting for its turn after " + QUEUE_LIMIT_MS / 1000 + " s"); }
    const sent = performance.now(); let req;
    try { req = g.c.request("execute", { name: CITEGUARD.action, args: { [g.key]: doi }, requestId: crypto.randomUUID() }); } catch (e) { release(); throw e; }
    // The bridge is free again when it answers, or, if it never does, twice the time limit after the request was sent.
    Promise.race([req.then(() => {}, () => {}), new Promise((r) => setTimeout(r, 2 * RETRACTION_TIMEOUT_MS))]).then(release);
    const ans = await withTimeout(req, RETRACTION_TIMEOUT_MS);
    return { ans, ms: performance.now() - sent };
  });
}
// Per DOI per tab: an answer (clean or retracted) is kept in sessionStorage and reused; a missing answer is asked again
// on the next live check.
const RKEY = "lh-retraction";
const retractions = new Map(); // doi -> Promise<check>
function keptCheck(doi) { try { return JSON.parse(sessionStorage.getItem(RKEY) || "{}")[doi] || null; } catch { return null; } }
function keepCheck(doi, chk) { try { const all = JSON.parse(sessionStorage.getItem(RKEY) || "{}"); all[doi] = chk; sessionStorage.setItem(RKEY, JSON.stringify(all)); } catch {} }
/** Ask CiteGuard Desk's audit_doi for one DOI (after consent only). Resolves a check from retraction.js mapAudit. */
export function checkRetraction(doi, log) {
  if (!doi) return Promise.resolve({ status: "no-doi", ms: 0 });
  if (!Consent.allowed(CITEGUARD.host)) return Promise.resolve({ status: "not-asked", ms: 0 });
  if (retractions.has(doi)) return retractions.get(doi);
  const kept = keptCheck(doi);
  if (kept && (kept.status === "clean" || kept.status === "retracted")) { const p = Promise.resolve({ ...kept, cached: true }); retractions.set(doi, p); return p; }
  const consent = Consent.label(CITEGUARD.host);
  const p = (async () => {
    const t0 = performance.now(); let chk, bridge = CITEGUARD.base + "bridge/action-bridge.html";
    try {
      const g = await withTimeout(citeguard(log), RETRACTION_TIMEOUT_MS); bridge = g.bridge;
      const { ans, ms } = await cgAudit(g, doi, t0);
      chk = mapAudit(ans, { ms }); // ms: from sending the request to its answer
    } catch (e) { chk = mapAudit(null, { ms: performance.now() - t0, error: e.message }); }
    chk.doi = doi;
    log?.({ method: "BRIDGE", url: bridge, why: "CiteGuard Desk (another team's agent) " + CITEGUARD.action + " {query: " + doi + "}: was this paper retracted? Only the DOI is sent; " + (chk.status === "clean" || chk.status === "retracted" ? "it answered " + chk.verdict : chk.status === "malformed" ? "no usable answer (" + (chk.error || "") + "), the rule is used as before" : "no answer (" + (chk.error || "") + "), the rule is used as before"), ms: chk.ms, ok: chk.status === "clean" || chk.status === "retracted", consent, noSaved: true });
    if (chk.status === "clean" || chk.status === "retracted") keepCheck(doi, chk); else retractions.delete(doi);
    return chk;
  })();
  retractions.set(doi, p);
  return p;
}

/** Read every source of a trial live, in parallel. Resolves {registry, papers[], protocol[]}; calls onPart as each answers. */
export function readTrialLive(t, { log, onPart, fresh = false } = {}) {
  if (!fresh && cache.has(t.nct)) return cache.get(t.nct);
  const s = sourcesOf(t);
  const res = { nct: t.nct, registry: null, papers: s.papers.map((p) => ({ kind: "paper", pmcid: p.pmcid, host: p.agent ? new URL(p.agent).host : "", status: p.agent ? "asking" : "none", confirmed: [], missing: [] })), protocol: s.protocol, done: false,
    // per paper (by PMCID): CiteGuard Desk's retraction check of its DOI (retraction.js)
    retractions: Object.fromEntries(s.papers.map((p) => [p.pmcid, { status: !p.doi ? "no-doi" : Consent.allowed(CITEGUARD.host) ? "asking" : "not-asked", ms: 0, doi: p.doi }])) };
  const p = (async () => {
    const reg = readRegistry(t, log).then((r) => { res.registry = r; onPart?.(res); });
    const paps = s.papers.map((src, i) => src.agent ? readPaper(t, src, log).then((r) => { res.papers[i] = r; onPart?.(res); }) : Promise.resolve());
    const rets = s.papers.filter((src) => src.doi).map((src) => checkRetraction(src.doi, log).then((chk) => { res.retractions[src.pmcid] = { ...chk, doi: src.doi }; onPart?.(res); }));
    await Promise.all([reg, ...paps, ...rets]);
    res.done = true; return res;
  })();
  cache.set(t.nct, p); p.res = res;
  p.then((r) => { if (r.registry?.error === "no consent") cache.delete(t.nct); });
  return p;
}
export const liveState = (nct) => cache.get(nct)?.res || null;

/** The rules eligibility.js binds: a rule whose source answered live counts only if its quote was found again;
 *  a rule whose source did not answer (or has no agent site) is the saved copy, marked so. */
export function boundRules(t, live) {
  if (!live) return (t.rules || []).map((r) => ({ ...r, from: "saved" }));
  const byPaper = new Map(live.papers.map((p) => [p.pmcid, p]));
  const bound = (r) => {
    let src = null;
    if (r.source === "registry") src = live.registry;
    else if (r.source === "paper") src = byPaper.get(pmcOf(r));
    if (!src || src.status !== "live") return { ...r, from: src && src.status === "asking" ? "pending" : "saved" }; // pending: the saved copy until it answers
    const ok = src.confirmed.includes(r.id);
    return { ...r, from: "live", verified: r.verified === true && ok, live_missing: !ok };
  };
  // A paper CiteGuard Desk says was retracted: its rules do not bind (eligibility.js says why, naming the notice).
  return (t.rules || []).map((r) => {
    const b = bound(r); const chk = r.source === "paper" ? live.retractions?.[pmcOf(r)] : null;
    return chk?.status === "retracted" ? { ...b, verified: false, retracted: { by: "CiteGuard Desk, another team's agent", notice: chk.notice || "" } } : b;
  });
}
/** CiteGuard Desk's retraction check of the paper a rule was quoted from, if one was asked. */
export function retractionOf(nct, pmcid) { return cache.get(nct)?.res?.retractions?.[pmcid] || null; }
