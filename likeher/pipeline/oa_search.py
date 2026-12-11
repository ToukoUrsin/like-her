
import json, urllib.request, urllib.parse, time, re, sys
drugs = json.load(open("drugs.json"))
F = "NCTId,BriefTitle,OfficialTitle,Acronym,OverallStatus,Phase,MinimumAge,MaximumAge,EnrollmentCount,HasResults,InterventionName,Condition,ReferencePMID,ReferenceType,CompletionDate,LeadSponsorName"
def get(params):
    url = "https://clinicaltrials.gov/api/v2/studies?" + urllib.parse.urlencode(params)
    for i in range(3):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent":"likeher-build/0.1"}), timeout=60))
        except Exception as e:
            print("retry", e, file=sys.stderr); time.sleep(2)
    return {"studies": []}
def years(s):
    m = re.match(r"(\d+)\s*(Year|Month|Week|Day)", s or "")
    if not m: return None
    n = int(m.group(1)); u = m.group(2)
    return n if u == "Year" else n/12 if u == "Month" else 0
out = {}
for d in drugs:
    name = d["drug"].split(" (")[0]
    if name in ("intensive blood pressure lowering",): continue
    names = [name] + [a for a in (d.get("aliases") or []) if len(a) > 4][:2]
    found = {}
    for nm in names[:1]:
        for extra in [{"filter.advanced": "AREA[MinimumAge]RANGE[65 years, MAX]"}, {"query.term": "elderly OR older adults OR aged 75 OR octogenarian OR very old"}]:
            p = {"query.intr": nm, "filter.overallStatus": "COMPLETED", "pageSize": 100, "format": "json", **extra}
            r = get(p)
            for s in r.get("studies", []):
                ps = s["protocolSection"]; idm = ps["identificationModule"]; nct = idm["nctId"]
                dm = ps.get("designModule", {}); el = ps.get("eligibilityModule", {}); refs = ps.get("referencesModule", {}).get("references", [])
                found[nct] = {"nct": nct, "title": idm.get("briefTitle"), "official": idm.get("officialTitle"), "acronym": idm.get("acronym"),
                    "phases": dm.get("phases", []), "min_age": el.get("minimumAge"), "min_years": years(el.get("minimumAge")), "max_age": el.get("maximumAge"),
                    "enrollment": dm.get("enrollmentInfo", {}).get("count"), "has_results": s.get("hasResults", False),
                    "result_refs": [x.get("pmid") for x in refs if x.get("type") == "RESULT" and x.get("pmid")],
                    "interventions": [i.get("name") for i in ps.get("armsInterventionsModule", {}).get("interventions", [])],
                    "conditions": ps.get("conditionsModule", {}).get("conditions", []), "completed": ps.get("statusModule", {}).get("completionDateStruct", {}).get("date"),
                    "sponsor": ps.get("sponsorCollaboratorsModule", {}).get("leadSponsor", {}).get("name"), "via": list(extra.keys())[0]}
            time.sleep(0.3)
    out[d["drug"]] = list(found.values())
    print(d["drug"], len(found), flush=True)
json.dump(out, open("oa_candidates.json", "w"), indent=1)
