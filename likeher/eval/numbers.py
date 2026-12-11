#!/usr/bin/env python3
"""Re-run the baseline test on the shipped catalog + engine and write likeher/site/numbers.json.
Ours = verdicts from likeher/eval/verdicts.mjs (shipped rules x eligibility.js). A and B = the cached model outputs from the
baseline test (they do not change). Gold, metrics and bootstrap (resample trials, 2000 reps, seed 7) as in the baseline's evaluate.py.
  python3 likeher/eval/numbers.py            # writes likeher/site/numbers.json and likeher/eval/out/rows.json
"""
import json, os, random, subprocess, sys, datetime
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
def ld(f): return json.load(open(os.path.join(HERE, "baseline", f)))
GOLD = ld("gold.json"); A = ld("out_base_a.json"); Bb = ld("out_base_b.json"); BSUB = set(ld("b_subset.json")); pairs = ld("pairs.json")
def run_ours(env=None):
    e = dict(os.environ, **(env or {}))
    return {(r["nct"], r["p"]): r for r in json.loads(subprocess.run(["node", os.path.join(HERE, "verdicts.mjs")], capture_output=True, text=True, check=True, env=e).stdout)["rows"]}
OURS = run_ours(); NODAYS = run_ours({"NO_DAYS": "1"})
def base(out, nct, pid):
    p = ((out.get(nct) or {}).get("parsed") or {}).get(pid) or {}
    v = (p.get("verdict") or "").strip().lower()
    return "E" if v.startswith("excluded") else "N" if v.startswith("not") else "U"
rows = []
for _, acr, nct, _ in pairs:
    for pid in ["P1", "P2", "P3"]:
        o = OURS[(nct, pid)]
        rows.append({"nct": nct, "trial": acr, "p": pid, "gold": GOLD["labels"][nct][pid]["label"], "ours": o["ours"], "ours_regonly": o["ours_regonly"], "ours_no_dates": NODAYS[(nct, pid)]["ours"],
                     "A": base(A, nct, pid), "B": base(Bb, nct, pid) if nct in BSUB else None, "why": o["why"]})
def metrics(rs, systems):
    m = {}
    gE = [r for r in rs if r["gold"] == "E"]; gD = [r for r in rs if r["gold"] in "EN"]
    for s in systems:
        wr = sum(r[s] == "N" for r in gE); fa = sum(r["gold"] == "N" and r[s] == "E" for r in rs)
        acc = sum(r[s] == r["gold"] for r in gD); dec = [r for r in gD if r[s] in "EN"]
        m[s] = {"wrong_reassure": wr, "gold_E": len(gE), "wr_rate": round(wr / len(gE), 4) if gE else 0, "false_alarm": fa, "gold_N": sum(r["gold"] == "N" for r in rs),
                "acc_gold_decided": acc, "n_gold_decided": len(gD), "acc_rate": round(acc / len(gD), 4) if gD else 0,
                "unclear_on_gold_decided": sum(r[s] == "U" for r in gD), "unclear_all": sum(r[s] == "U" for r in rs),
                "acc_both_decided": sum(r[s] == r["gold"] for r in dec), "n_both_decided": len(dec), "n": len(rs), "trials": len({r["nct"] for r in rs})}
    return m
SUB = [r for r in rows if r["nct"] in BSUB]
M = {"all41": metrics(rows, ["ours", "ours_regonly", "ours_no_dates", "A"]), "bsub": metrics(SUB, ["ours", "A", "B"])}
def ci(xs): xs = sorted(xs); return [round(xs[int(0.025 * len(xs))], 4), round(xs[int(0.975 * len(xs)) - 1], 4)]
COMP = {"ours_A": (rows, "ours", "A", "all41"), "ours_regonly": (rows, "ours", "ours_regonly", "all41"), "ours_B": (SUB, "ours", "B", "bsub")}
diff = {}
for name, (rs0, s1, s2, grp) in COMP.items():
    by = {}
    for r in rs0: by.setdefault(r["nct"], []).append(r)
    keys = sorted(by); random.seed(7); bw, ba = [], []
    for _ in range(2000):
        rs = [r for k in (random.choice(keys) for _ in keys) for r in by[k]]
        mm = metrics(rs, [s1, s2]); bw.append(mm[s1]["wr_rate"] - mm[s2]["wr_rate"]); ba.append(mm[s1]["acc_rate"] - mm[s2]["acc_rate"])
    diff[name] = {"wrongly_reassured_pp": round(100 * (M[grp][s1]["wr_rate"] - M[grp][s2]["wr_rate"]), 1), "wrongly_reassured_ci95_pp": [round(100 * x, 1) for x in ci(bw)],
                  "accuracy_pp": round(100 * (M[grp][s1]["acc_rate"] - M[grp][s2]["acc_rate"]), 1), "accuracy_ci95_pp": [round(100 * x, 1) for x in ci(ba)]}
def git(*a): return subprocess.run(["git", "-C", REPO] + list(a), capture_output=True, text=True).stdout.strip()
dirty = git("status", "--porcelain", "--", "likeher/site/eligibility.js", "likeher/site/data/trials", "likeher/eval")
o, a = M["all41"]["ours"], M["all41"]["A"]
num = {
    "code_version": git("rev-parse", "--short", "HEAD") + ("+uncommitted" if dirty else ""),
    "measured_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
    "how": "41 pivotal trials x 3 made-up older patients = 123 pairs. Ours: the catalog's quote-verified rules (registry + the trial's own paper or protocol) applied by eligibility.js to the patient as entered in the panel; no model sees the patient. A: one model call per trial with the ClinicalTrials.gov criteria and the patients. B: one call with the registry text, the paper/protocol text and the patients (29 trials). Gold: one AI annotator (not clinicians) reading the published criteria. Bootstrap: resample trials, 2000 reps, seed 7.",
    "trials": o["trials"], "pairs": o["n"], "gold_excluded": o["gold_E"], "gold_decided": o["n_gold_decided"],
    "ours": {"wrongly_reassured": o["wrong_reassure"], "false_alarm": o["false_alarm"], "correct": o["acc_gold_decided"], "accuracy_pct": round(100 * o["acc_rate"], 1), "unclear": o["unclear_all"], "unclear_on_gold_decided": o["unclear_on_gold_decided"]},
    "ours_without_event_dates": {"wrongly_reassured": M["all41"]["ours_no_dates"]["wrong_reassure"], "accuracy_pct": round(100 * M["all41"]["ours_no_dates"]["acc_rate"], 1), "unclear": M["all41"]["ours_no_dates"]["unclear_all"], "note": "Same, when the visitor ticks a heart attack or stroke but leaves 'how many days ago' empty."},
    "registry_only": {k: M["all41"]["ours_regonly"][k] for k in ("wrong_reassure", "false_alarm", "acc_gold_decided", "unclear_all")},
    "pasted_registry_model": {"wrongly_reassured": a["wrong_reassure"], "false_alarm": a["false_alarm"], "correct": a["acc_gold_decided"], "accuracy_pct": round(100 * a["acc_rate"], 1), "unclear": a["unclear_all"]},
    "b_subset": {"trials": M["bsub"]["ours"]["trials"], "gold_excluded": M["bsub"]["ours"]["gold_E"], "gold_decided": M["bsub"]["ours"]["n_gold_decided"],
                 "ours": {"wrongly_reassured": M["bsub"]["ours"]["wrong_reassure"], "accuracy_pct": round(100 * M["bsub"]["ours"]["acc_rate"], 1), "unclear": M["bsub"]["ours"]["unclear_all"]},
                 "paper_and_patient_model": {"wrongly_reassured": M["bsub"]["B"]["wrong_reassure"], "accuracy_pct": round(100 * M["bsub"]["B"]["acc_rate"], 1), "unclear": M["bsub"]["B"]["unclear_all"]}},
    "diff": diff,
    "patient_details_sent_to_a_model": {"ours": 0, "pasted_registry_model_profiles": 41 * 3, "paper_and_patient_model_profiles": 29 * 3},
    "labels_note": "Labels were read by one AI annotator, not by clinicians.",
    # Gold is kept unchanged from the baseline. Where a later open text contradicts a gold label, it is said here, not fixed.
    "gold_notes": ["ROCKET AF, patient 3 (aspirin plus clopidogrel): gold says let in because the open texts it used were silent on antiplatelet drugs. "
                   "An open paper found later (PMC4265383, CC BY-NC) says ROCKET AF excluded 'concurrent antithrombotic drugs other than aspirin', "
                   "so Like Her now says kept out; against the unchanged gold this counts as 1 false alarm."],
}
os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
json.dump(rows, open(os.path.join(HERE, "out", "rows.json"), "w"), indent=1)
json.dump(num, open(os.path.join(REPO, "likeher", "site", "numbers.json"), "w"), indent=1)
print(json.dumps(num, indent=1))
if "-v" in sys.argv:
    for r in rows:
        if r["ours"] != r["gold"]: print(r["nct"], r["trial"], r["p"], "gold", r["gold"], "ours", r["ours"], "A", r["A"], r["why"][:2])
