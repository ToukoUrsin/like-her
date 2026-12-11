# Like Her: catalog build

Builds the precomputed catalog the site reads: `likeher/site/data/drugs.json` and `likeher/site/data/trials/<NCT>.json`
plus the paper agent sites in `likeher/papers-out/`.

## What it does
1. `catalog_in.json`: the hand-picked list: 51 drugs commonly offered to people over 75, 13 conditions, 61 pivotal trials (NCT + acronym).
2. `fetch_ctgov.py`: full ClinicalTrials.gov API v2 record of each trial -> `cache/ctgov/`.
3. `crawl_papers.py`: the hop text for trials not in the earlier baseline test: open-access PMC papers on the trial's own data
   (the trial's registry references + a PMC search), methods paragraphs that state eligibility -> `cache/papers/`, `cache/paper_text_new.json`.
   Trials from the baseline test reuse `cache/paper_text_spike.json` and `cache/prot_sections_spike.json` (protocol criteria sections
   from the protocol PDFs posted on ClinicalTrials.gov).
4. `extract.py`: rule extraction with Claude (claude-sonnet-5-5, temperature 0, sequential), cached by prompt hash
   in `cache/extract.json`. Prompts (`prompts.py`) are copied verbatim from the measured baseline test. The model sees only
   public trial text, never a patient. `seed_cache.py` loads the baseline test's 80 extractions (same model, prompt and text).
5. `build_catalog.py`: assembles the trial files: registry fields; rules mapped to the site's field vocabulary; every quote
   verified by code against its source (registry text, the PMC full text it came from, or the protocol section); the hop
   (only when the registry text is abridged or lacks a kidney, anticoagulant or age rule, as in the measured baseline);
   age bands and mean age from the posted baseline; the verbatim 75+/80+ result sentence from `age_results_in.json`
   (hand-picked by reading, verified by code). `quarantine.json` drops rules whose paragraph is about another trial or a substudy.
   Fail closed: an unverified quote is stored with `verified:false` (the engine shows Unclear); vague wording maps to a
   `*_qualitative` field, never to an invented threshold.
6. `build_paper_sites.sh`: a paper agent site (kit/agentify-paper.mjs) for every CC-licensed paper used, then the spec
   validator (`build_network.mjs --check`) on every generated network.
7. `check_quotes.py`: re-verifies every quote in the catalog; exits 1 on any miss. `--live` checks registry quotes against
   a fresh ClinicalTrials.gov record.

## Older-adult trials, indications, plain labels, paper-site reads (after build_catalog.py)
- `oa_search.py` (run from a folder holding drugs.json): ClinicalTrials.gov search for older-adult trials of each catalog drug -> `cache/oa_candidates.json`;
  the 10 picked are in `catalog_in.json` (`older_adult_search` says how). New trials' hop papers: `CRAWL_ONLY="NCT..." python3 crawl_papers.py cache/paper_text_spike.json` (the paper must name the NCT id).
- `inclusion.py` (model call on public registry text, cached in `cache/inclusion.json` like extract.py): indication key + main inclusion requirement per trial -> `cache/inclusion.json`.
- `enrich.py`: trial.group "older_adults" / group_label "made for older adults" / older_adults.why; drug.trials_older, drug.indication_key;
  trial.indication {key, label}; trial.main_inclusion {plain, quote, source, verified, checks?} (quote verified, `inclusion_overrides.json` for hand entries);
  rule.plain (`plain_overrides.json`, found by `audit_plain.mjs`); time windows quoted (rule.quote_extended, quote_short); trial.counts {enrolled, analysed}.
- `clause_audit.py` (helpers in `check_quotes_lib.py`): finds each rule quote in its source unit (registry/protocol line, paper
  sentence or paragraph) and flags quotes that leave out an "or", "and", "unless", "except", a second time window or an
  allowance -> `cache/clause_audit.json`. Remaining flags are list items quoted whole (reviewed; reasons in `clause_fixes.json` "keep").
- `apply_clause_fixes.py` (after enrich.py, before agent_rules.py; idempotent): makes every quote its whole clause. Flagged registry
  quotes are extended to their whole bullet; hand fixes, additions and removals come from `clause_fixes.json`, each with its reason
  (rule.clause_fix; the cut quote kept as rule.quote_short; added rules carry added_by_clause_audit; removed ones move to
  trial.removed_rules with removed_because). Every new quote is verified word for word; it stops on a miss.
  Unit cases: `likeher/eval/clause_cases.json` (`node likeher/eval/clause_cases.mjs`).
- `epmc_verify.py` (likeher/eval/europepmc/; run it with drun): fetches every quoted paper from Europe PMC's REST API
  (`/webservices/rest/<PMCID>/fullTextXML`, a copy independent of the PMC XML the catalog was built from) and checks each paper
  quote in it word for word; `merge_europepmc.py` writes rule.europepmc / age_result.europepmc / main_inclusion.europepmc
  {pmcid, url, verified, how, checked_at} and papers[].europepmc_url.
- `trial_rank.mjs`: ranking of ClinicalTrials.gov search results for a drug not in the catalog (the site copies it): drops
  extension, long-term safety, open-label extension, rollover and follow-up studies; randomized controlled phase 3 with posted
  results first, then enrolment.
- `agent_rules.py`: `agent_rules/<PMCID>.json` (copied by the kit to each paper site as rules.json) + rule.at / age_result.at / *.text_sha256 in the trial files.
- `build_paper_sites.sh` (kit with --reuse-text --rules; the kit inlines rules.json into each site's bridge-actions.js and site-actions.js, so the bridge reads answer without fetching it), `deploy_papers.py` (Netlify digest deploy of lh/ only), `check_quotes.py` (also checks pinned offsets).
- Read timing: `likeher/eval/paper_reads_timing/` (playwright caller page on another origin -> each site's bridge).

## Rebuild
```sh
cd likeher/pipeline
python3 fetch_ctgov.py
python3 crawl_papers.py cache/paper_text_spike.json
python3 seed_cache.py <baseline dir>                # optional: reuse the baseline test's 80 extractions
ANTHROPIC_BASE_URL=https://api.anthropic.com ANTHROPIC_API_KEY=... python3 extract.py   # only calls for uncached prompts
python3 build_catalog.py
cd ../.. && sh likeher/pipeline/build_paper_sites.sh   # PAPER_BASE=... to change the hosting URL
cd likeher/pipeline && python3 build_catalog.py && python3 check_quotes.py   # second build records in_agent_text
```
`cache/papers/` (PMC XML, ~40 MB) is not committed; `crawl_papers.py` refetches it.

## Rule fields (match likeher/site/eligibility.js)
- `age` (years), `crcl` (mL/min), `egfr`, `creatinine` (mg/dL; µmol/L values converted, `converted_from` kept).
- `sex` op `has` "female"|"male". `meds` / `conditions` op `has`; `value` may be a list = has any of them
  (e.g. ["warfarin","doac"]).
- `qualifier` (string): the rule covers only a subset the form does not ask about (e.g. "severe, disabling" stroke); a match gives
  Unclear, never Kept out. `allowance: true`: the quote allows something up to a limit (aspirin up to 100 mg a day); always with a
  qualifier. `when` {field: "sex", value}: the rule applies to one sex only (sex not given: Unclear; the other sex: does not apply).
- Fail-closed fields the patient never has (engine gives U, or N when the patient clearly lacks the thing):
  `kidney_qualitative` (value = severity; the measured baseline gave U when min(CrCl, eGFR) < 30 for "severe", < 60 otherwise, else N),
  `anticoag_qualitative` (U if on warfarin/doac, else N), `antiplatelet_qualitative` (U if on any antiplatelet, else N),
  `event_qualitative` (value recent_acs/recent_stroke with a `within_days` shorter than the patient flag's window: U if she has the flag, else N).
- Registry structured fields become rules with `source_field` (minimumAge/maximumAge/sex) and the field value as quote.
- `source`: registry | paper | protocol (a protocol PDF posted on ClinicalTrials.gov; no agent site, not CC).
- Paper identity: `paper_kinds.json` says what each paper is (primary | design | secondary, default secondary; `other_study` = a
  paper about a different study, e.g. an acronym clash, which never verifies a quote). `trial.paper` = the one paper the live hop
  goes to: the candidate holding the most verified quotes on the dims that made the hop needed (kidney first), so the hop asks the
  same paper the deciding quote is shown from; `paper.kind`, `paper.label` ("a paper from this trial's data (secondary analysis,
  2016)"), `paper.hop_rule` / `hop_dim` (the rule the hop asks for). Every paper rule has `pmcid`, `agent_url`, `source_label`;
  `trial.papers` lists every paper a rule cites. `rule_overrides.json`: hand mappings of an extracted quote to rule fields (each
  with its reason; the quote is still verified by code).
- `in_agent_text` on hop rules: whether the paper agent site's own text.json contains the quote (the live hop can re-fetch it).
