# Extraction prompts, copied verbatim from the baseline test's extractor, so the catalog uses the
# same measured extractor. The model sees only public trial text, never a patient.
DIMS = """Only these kinds of criteria matter: AGE limits; SEX restriction; KIDNEY FUNCTION (eGFR, creatinine clearance, serum creatinine, dialysis, end-stage renal disease, renal impairment wording); ANTICOAGULANT use (warfarin, vitamin K antagonists, oral anticoagulants, need for anticoagulation); ANTIPLATELET use (aspirin dose, clopidogrel/prasugrel/ticagrelor, P2Y12 inhibitors, dual antiplatelet therapy); RECENT CARDIOVASCULAR EVENTS (myocardial infarction, acute coronary syndrome, unstable angina, PCI/stent, CABG/revascularization, stroke) within a time window. Ignore everything else (disease definition, labs other than kidney, other drugs, pregnancy, cancer...)."""
SCHEMA = """Return ONLY JSON: {"rules":[ ... ]} where each rule is one of:
{"dim":"age","kind":"require"|"exclude_if","op":"<"|"<="|">"|">=","value":number,"quote":"..."}
{"dim":"sex","only":"MALE"|"FEMALE","quote":"..."}
{"dim":"kidney","kind":"require"|"exclude_if","measure":"eGFR"|"CrCl"|"creatinine_mg_dl"|"creatinine_umol_l"|"dialysis"|"qualitative","op":"<"|"<="|">"|">="|null,"value":number|null,"severity":"severe"|"moderate"|"any"|null,"quote":"..."}
{"dim":"anticoagulant","kind":"exclude_if","scope":"any_oral_anticoagulant"|"anticoagulation_for_other_indication"|"qualitative","trial_indication":"short name of the condition the trial itself anticoagulates for, else null","quote":"..."}
{"dim":"antiplatelet","kind":"exclude_if","scope":"dual_antiplatelet"|"p2y12_inhibitor"|"any_antiplatelet"|"aspirin_above_mg"|"qualitative","mg":number|null,"quote":"..."}
{"dim":"recent_cv_event","kind":"exclude_if","events":["MI","ACS","unstable_angina","PCI","CABG","revascularization","stroke","TIA"],"within_days":number|null,"quote":"..."}
Conventions: "require" = a participant must satisfy op/value (inclusion "eGFR >= 30" -> require eGFR >= 30; inclusion "aged 60-90" -> two age rules require >= 60 and require <= 90). "exclude_if" = excluded when op/value holds ("CrCl < 30" exclusion -> exclude_if CrCl < 30). A number written in another unit: convert (weeks x7, months x30). Vague wording without a number ("severe renal impairment", "significant kidney disease", investigator judgement about organ function) -> measure "qualitative" with severity. "Need for / ongoing oral anticoagulation", "treated with anticoagulants that cannot be stopped" -> any_oral_anticoagulant; "other indication for anticoagulation than the trial's own condition" -> anticoagulation_for_other_indication with trial_indication. Age or sex that is only one OR-option among risk factors for inclusion is NOT a limit; skip it. Each "quote" must be copied character-for-character from the text (a short exact span, no ellipses). Return {"rules":[]} if nothing applies."""
SYSTEM = "You convert clinical-trial eligibility text into machine-checkable rules. You never see any patient. " + DIMS
def unesc(t):
    import re
    return re.sub(r"\\([<>\[\]^*_~#|])", r"\1", t or "")
def reg_block(nct, elig):
    return "Registry structured fields: sex=%s minimumAge=%s maximumAge=%s\n\nEligibility criteria text (ClinicalTrials.gov %s):\n<<<\n%s\n>>>" % (elig.get("sex"), elig.get("minimumAge"), elig.get("maximumAge"), nct, unesc(elig.get("eligibilityCriteria")))
def paper_block(p):
    return "Eligibility/methods text from the trial's published %s (%s):\n<<<\n%s\n>>>" % (p["kind"], p["source"], p["text"])
