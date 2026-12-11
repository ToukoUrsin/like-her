// Builds likeher/site/data/medicine-names.json: generic (ingredient) medicine names the chat's send card may offer as
// words the visitor can tap to include. Default is still removed; only the visitor's tap lets one out.
// Source: RxNorm, U.S. National Library of Medicine, Current Prescribable Content, ingredient names (TTY=IN), through the
// RxNav API (https://rxnav.nlm.nih.gov/REST/Prescribe/allconcepts.json?tty=IN). RxNorm's own content (SAB=RXNORM) and the
// Prescribable subset are free to use without a UMLS licence; NLM asks for attribution and is not responsible for this use.
// Kept: one-word names that end in a WHO INN stem (e.g. -pril, -sartan, -xaban, -statin) or are on the COMMON list below
// (medicine names without a stem). That leaves out excipients and words that are also names, places or plain English.
// Usage: node likeher/scripts/medicine_vocab.mjs [saved RxNav JSON]
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const URL_IN = "https://rxnav.nlm.nih.gov/REST/Prescribe/allconcepts.json?tty=IN";
const src = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : await (await fetch(URL_IN)).json();
const STEMS = ("pril sartan olol alol ilol dipine statin azole conazole mab tinib parin xaban gatran grel floxacin cillin mycin cycline prazole tidine setron triptan lukast gliflozin gliptin glutide tide " +
  "azepam azolam oxetine pramine triptyline faxine profen fenac coxib sone solone olone semide thiazide afil navir tegravir previr buvir caine barbital dronate terol tropium formin glinide zosin " +
  "terone estradiol vudine ciclovir parib zomib lisib ciclib rafenib metinib tasvir sertib relin gestrel trel gest dazole bendazole quine vastatin pidem zepine peridone apine iramine amine " +
  "dopa fibrate phylline thromycin floxacine bactam penem cef cefa kinase plase teplase epoetin poetin fentanil orphan oxone codone morphone flurane mustine platin rubicin taxel trexate " +
  "sartan zolamide lamide pamil tiazem darone arone flecainide aminide nitrate stigmine acrine mantine clidine dronic ronate").split(" ");
const COMMON = ("aspirin warfarin heparin digoxin amiodarone metformin insulin levothyroxine liothyronine furosemide torsemide bumetanide spironolactone eplerenone finerenone allopurinol febuxostat colchicine " +
  "acetaminophen paracetamol ibuprofen naproxen diclofenac celecoxib morphine codeine tramadol oxycodone gabapentin pregabalin donepezil memantine galantamine rivastigmine lecanemab donanemab " +
  "clopidogrel prasugrel ticagrelor dipyridamole cilostazol apixaban rivaroxaban edoxaban dabigatran enoxaparin dalteparin fondaparinux " +
  "atorvastatin rosuvastatin simvastatin pravastatin ezetimibe inclisiran evolocumab alirocumab icosapent " +
  "lisinopril ramipril enalapril perindopril losartan valsartan candesartan irbesartan olmesartan telmisartan amlodipine nifedipine felodipine diltiazem verapamil " +
  "bisoprolol metoprolol carvedilol atenolol nebivolol propranolol hydrochlorothiazide chlorthalidone indapamide doxazosin hydralazine sacubitril ivabradine vericiguat " +
  "empagliflozin dapagliflozin canagliflozin ertugliflozin sitagliptin linagliptin saxagliptin alogliptin semaglutide liraglutide dulaglutide tirzepatide exenatide glipizide gliclazide glimepiride pioglitazone acarbose " +
  "alendronate risedronate ibandronate zoledronate denosumab teriparatide abaloparatide romosozumab raloxifene calcitriol " +
  "omeprazole esomeprazole lansoprazole pantoprazole ranitidine famotidine sertraline citalopram escitalopram fluoxetine paroxetine mirtazapine trazodone venlafaxine duloxetine amitriptyline nortriptyline " +
  "quetiapine risperidone olanzapine haloperidol lorazepam diazepam alprazolam zopiclone zolpidem melatonin levodopa carbidopa ropinirole pramipexole rasagiline " +
  "tamsulosin finasteride dutasteride mirabegron vibegron oxybutynin solifenacin tolterodine prednisone prednisolone methylprednisolone dexamethasone hydrocortisone " +
  "amoxicillin doxycycline azithromycin clarithromycin ciprofloxacin levofloxacin nitrofurantoin trimethoprim cephalexin metronidazole fluconazole " +
  "salbutamol albuterol tiotropium formoterol salmeterol budesonide fluticasone montelukast methotrexate hydroxychloroquine sulfasalazine adalimumab " +
  "levetiracetam lamotrigine carbamazepine valproate phenytoin sotalol flecainide dronedarone propafenone nitroglycerin isosorbide ranolazine " +
  "potassium magnesium calcium cholecalciferol cyanocobalamin folic thiamine iron").split(" ");
// Words in RxNorm that are also everyday words, names or places: never offered.
const NEVER = new Set("iron calcium potassium magnesium sodium water oxygen alcohol sugar honey sage rose lavender ginger garlic olive lemon orange apple mint camphor menthol talc silver gold zinc copper sulfur lithium carbon nitrogen helium".split(" "));
const names = (src.minConceptGroup?.minConcept || []).map((c) => c.name);
const one = new Set(names.filter((n) => /^[A-Za-z][a-z-]{3,}$/.test(n)).map((n) => n.toLowerCase()));
const keep = [...one].filter((n) => !NEVER.has(n) && (COMMON.includes(n) || STEMS.some((s) => s.length >= 4 && n.endsWith(s) && n.length >= s.length + 3))).sort();
// COMMON names RxNorm lists under another form (e.g. a salt) are kept too, so the list always has the everyday names.
for (const n of COMMON) if (!NEVER.has(n) && !keep.includes(n)) keep.push(n);
keep.sort();
const out = { about: "Generic (ingredient) medicine names. The chat's send card offers these as words the visitor may tap to include; by default every word not in the public vocabulary is removed.",
  source: "RxNorm, U.S. National Library of Medicine: Current Prescribable Content, ingredient names (TTY=IN), via RxNav " + URL_IN + ", plus a hand list of common medicine names (likeher/scripts/medicine_vocab.mjs).",
  licence: "RxNorm's own content (SAB=RXNORM, Current Prescribable Content) is free to use without a UMLS licence. Courtesy of the U.S. National Library of Medicine; NLM is not responsible for this product and does not endorse it.",
  retrieved: new Date().toISOString().slice(0, 10), rxnorm_ingredients: names.length, count: keep.length, names: keep };
writeFileSync(join(here, "..", "site", "data", "medicine-names.json"), JSON.stringify(out) + "\n");
console.log(JSON.stringify({ rxnorm_ingredients: names.length, one_word: one.size, kept: keep.length }));
