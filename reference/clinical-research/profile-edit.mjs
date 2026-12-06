// UI-independent, immutable observation editing. These helpers do not persist data
// and never allow a new measurement to inherit clinical confirmation.
const known=new Set("height actualMass dryMass clinicianMass creatinine cystatin reportedEgfr acr potassium phosphate magnesium serumAlbumin asm grip chair5 gait sppb calf calciumTotal pth sodiumSerum bicarbonate urine24h pdAbsorbedEnergy waist fatPct hdPreviousPostMass pdNetUF24h".split(" "));
const labs=new Set("creatinine cystatin reportedEgfr acr potassium phosphate magnesium serumAlbumin calciumTotal pth sodiumSerum bicarbonate".split(" "));
const mass=new Set("height actualMass dryMass clinicianMass".split(" "));
const functional=new Set("height asm grip chair5 gait sppb calf".split(" "));
const clone=x=>JSON.parse(JSON.stringify(x));
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
function prepare(profile,key){
 if(!obj(profile)||profile.schema!=="needs-profile-0.1"||!obj(profile.observations)||!obj(profile.context)||!obj(profile.nutrition)||!obj(profile.function))throw new TypeError("Invalid unified profile");
 if(!known.has(key))throw new TypeError("Unknown observation: "+key);
 return clone(profile);
}
// Authoritative dependency policy. The UI applies the same reset plan to
// every control, including currently hidden fields. Native consumers apply
// it to the profile after a change. No clinical calculation lives in the UI.
const confirmation=/\.(?:usable|applicable|.*Reviewed|.*Applicable|.*Confirmed|.*Reliable|.*Standardized)$/;
const contextReviewFlags="contextReviewed sourcesReviewed labsReviewed reportedEgfrApplicable creatinineApplicable cystatinApplicable creatinineStandardized cystatinStandardized combinedApplicable ru2009Applicable massConfirmed bmiReliable".split(" ");
const mineralReviewFlags="mineralContextReviewed serialMineralsReviewed mineralMedicinesReviewed fluidContextReviewed pdEnergyReviewed potassiumContextReviewed".split(" ");
const nutritionReviewFlags="historyReviewed usualIntakeReviewed".split(" ");
const soRefs=["screenBMI","screenWaist","strength","fat","muscle"];
export function profileInvalidationPlan(path){
 if(typeof path!=="string"||!path||path.split(".").some(k=>["__proto__","constructor","prototype"].includes(k)))throw new TypeError("Invalid change path");
 const resets=new Map();let resetHistoryComparisons=false;
 const reset=(...paths)=>paths.forEach(path=>resets.set(path,{path,value:"unknown"}));
 const clear=(...paths)=>paths.forEach(path=>resets.set(path,{path,value:null}));
 const history=(comparisons=false)=>{
  reset("nutrition.historyReviewed","nutrition.screening","massHistory.coverage.within6m","massHistory.coverage.beyond6m");
  clear("nutrition.historyEnd","massHistory.reviewDate");
  resetHistoryComparisons||=comparisons;
 };
 const massRefs=()=>reset("massPlan.protein.applicable","massPlan.energy.applicable");
 const renalEstimate=()=>reset("context.creatinineApplicable","context.cystatinApplicable","context.reportedEgfrApplicable","context.combinedApplicable","context.ru2009Applicable");
 const soReset=(...keys)=>reset(...keys.map(k=>"sarcopenicObesity."+k+".applicable"));
 const volumes=()=>reset("volumeAssessment.hdComparable","volumeAssessment.hdActualIsPredialysis","volumeAssessment.pdSame24h");
 if(!confirmation.test(path)||path.startsWith("observations."))reset("context.contextReviewed");
 if(path.startsWith("observations.")){
  const [,key,field]=path.split(".");
  if(!known.has(key)||path.split(".").length!==3)throw new TypeError("Unknown observation change");
  if(field!=="usable")reset("observations."+key+".usable");
  if(labs.has(key))reset("context.labsReviewed");
  if(key==="creatinine")reset("context.creatinineApplicable","context.creatinineStandardized","context.combinedApplicable");
  if(key==="cystatin")reset("context.cystatinApplicable","context.cystatinStandardized","context.combinedApplicable");
  if(key==="reportedEgfr")reset("context.reportedEgfrApplicable");
  if(key==="potassium")resets.set("context.ecgChanges",{path:"context.ecgChanges",value:"unknown",preserve:"yes"});
  if(["potassium","bicarbonate","creatinine","cystatin","reportedEgfr","urine24h","sodiumSerum"].includes(key))reset("renalDetails.potassiumContextReviewed");
  if(mass.has(key)){
   reset("context.massConfirmed","context.bmiReliable","renalDetails.fluidContextReviewed");
   history(["actualMass","dryMass"].includes(key));massRefs();
  }
  if(functional.has(key)){
   reset("function.referenceApplicable","context.creatinineApplicable","context.combinedApplicable");
   if(["height","asm"].includes(key))reset("function.glimMassReferenceApplicable","nutrition.screening");
  }
  if(key==="chair5")reset("function.chairCompletion");
  if(["phosphate","calciumTotal","pth","serumAlbumin"].includes(key))reset("renalDetails.mineralContextReviewed","renalDetails.serialMineralsReviewed");
  if(["sodiumSerum","urine24h","potassium","bicarbonate","pdNetUF24h","hdPreviousPostMass"].includes(key))reset("renalDetails.fluidContextReviewed");
  if(key==="pdAbsorbedEnergy")reset("renalDetails.pdEnergyReviewed");
  if(["height","actualMass","dryMass","waist"].includes(key))soReset("screenBMI","screenWaist");
  if(["actualMass","dryMass","asm","fatPct"].includes(key)){soReset("fat","muscle");reset("sarcopenicObesity.complications");}
  if(["grip","chair5"].includes(key)){soReset("strength");reset("sarcopenicObesity.complications");}
  if(["actualMass","dryMass","hdPreviousPostMass"].includes(key))reset("volumeAssessment.hdComparable","volumeAssessment.hdActualIsPredialysis");
  if(["urine24h","pdNetUF24h"].includes(key))reset("volumeAssessment.pdSame24h");
  if(["actualMass","dryMass","grip","chair5","gait","sppb"].includes(key))reset("frailtyScreen.usable");
 }else{
  if(path.startsWith("massPlan.")&&!path.endsWith(".applicable")&&["protein","energy"].includes(path.split(".")[1]))reset(path.split(".").slice(0,2).join(".")+".applicable");
  if(path.startsWith("sarcopenicObesity.")&&path.split(".").length===3&&!path.endsWith(".applicable")&&soRefs.includes(path.split(".")[1])){reset(path.split(".").slice(0,2).join(".")+".applicable","sarcopenicObesity.complications");}
  if(path.startsWith("frailtyScreen.")&&!path.endsWith(".usable"))reset("frailtyScreen.usable");
  if(path.startsWith("nutrition.loss")||["nutrition.historyEnd","nutrition.historyBasis"].includes(path))reset("nutrition.historyReviewed","nutrition.screening");
  if(path==="nutrition.screeningTool")reset("nutrition.screening");
  if(["context.renalSource","context.electrolyteSource","context.acrSource","context.egfrMethod","context.modality","context.stage","context.ckd","context.diabetes"].includes(path)){reset("context.sourcesReviewed");massRefs();}
  // Selection of a different equation does not alter the underlying
  // measurement or standardization. Reconfirm formula-specific applicability.
  if(path==="context.egfrMethod")renalEstimate();
  if(["context.ckd","context.stage","context.modality","context.aki","context.stable","context.diabetes","context.edema","context.hydrationStable","context.electrolyteSource","context.egfrMethod","context.ecgChanges","context.creatinineApplicable","context.cystatinApplicable","context.reportedEgfrApplicable","context.combinedApplicable","context.labsReviewed","context.otherConflict","context.catabolic","context.pew"].includes(path)||path.startsWith("demographics.")||path.startsWith("nutrition.")&&!confirmation.test(path))reset("renalDetails.potassiumContextReviewed");
  if(["context.edema","context.hydrationStable","context.modality","context.massBasis"].includes(path)){
   reset("context.massConfirmed","context.bmiReliable","function.glimMassReferenceApplicable","function.referenceApplicable","nutrition.historyReviewed","renalDetails.fluidContextReviewed");massRefs();soReset("fat","muscle");
  }
  if(path.startsWith("demographics.")){
   reset("context.sourcesReviewed","context.massConfirmed","context.bmiReliable","function.referenceApplicable","function.glimMassReferenceApplicable","frailtyScreen.usable","nutrition.screening","sarcopenicObesity.complications");renalEstimate();massRefs();soReset(...soRefs);
  }
  if(["context.edema","context.hydrationStable","context.modality"].includes(path)){history(true);volumes();soReset("screenBMI","screenWaist");reset("sarcopenicObesity.complications");}
  if(path==="context.modality"){
   reset("context.labsReviewed","renalDetails.pdEnergyReviewed","renalDetails.mineralContextReviewed","renalDetails.serialMineralsReviewed","renalDetails.mineralMedicinesReviewed");
   renalEstimate();
   for(const k of ["pdAbsorbedEnergy","pdNetUF24h","hdPreviousPostMass","dryMass","urine24h"])reset("observations."+k+".usable");
  }
  if(["context.aki","context.stable"].includes(path)){reset("context.labsReviewed","context.sourcesReviewed");renalEstimate();}
  if(["context.frailty","context.sarcopeniaDiagnosed"].includes(path))reset("context.creatinineApplicable","context.combinedApplicable");
  if(["nutrition.ruleSet","renalDetails.phosphorusRule","renalDetails.calciumRule"].includes(path))reset("context.sourcesReviewed");
  if(path==="nutrition.ruleSet")reset("nutrition.screening");
  if(path==="function.glimMassMode"||path.startsWith("function.glimMassCutoff")||["function.glimMassComparison","function.glimMassBasis"].includes(path))reset("function.glimMassReferenceApplicable");
  if(["renalDetails.activeVitaminD"].includes(path))reset("renalDetails.mineralMedicinesReviewed","renalDetails.mineralContextReviewed");
  if(path==="historyMode"||path==="massHistory.samples")history();
  if(path==="asOf"){
   reset(...contextReviewFlags.map(k=>"context."+k),...mineralReviewFlags.map(k=>"renalDetails."+k),...nutritionReviewFlags.map(k=>"nutrition."+k),"function.referenceApplicable","function.glimMassReferenceApplicable","frailtyScreen.usable");
   massRefs();soReset(...soRefs);history(true);volumes();
   for(const k of known)reset("observations."+k+".usable");
  }
 }
 return {resets:[...resets.values()],resetHistoryComparisons};
}
function applyPlan(p,plan){
 for(const {path,value,preserve} of plan.resets){
  const parts=path.split("."),key=parts.pop();
  let parent=p;
  for(const name of parts){
   // Required profile sections are present; legacy renal details may be
   // initialized. Never create phantom measurement or optional assessments.
   if(!obj(parent[name])&&name==="renalDetails"&&parent===p)parent[name]={};
   if(!obj(parent[name])){parent=null;break;}
   parent=parent[name];
  }
  if(parent&&!(preserve!==undefined&&parent[key]===preserve))parent[key]=value;
 }
 if(plan.resetHistoryComparisons&&p.massHistory)for(const x of p.massHistory.samples??[]){x.comparable="unknown";x.unintentional="unknown";}
 return p;
}
// For non-DOM consumers: apply after changing one field of a profile.
// The changed value itself is supplied by the caller, not inferred here.
export function invalidateProfileChange(profile,path){
 const p=prepare(profile,"height");
 return applyPlan(p,profileInvalidationPlan(path));
}
export function replaceObservation(profile,key,measurement){
 const p=prepare(profile,key);
 if(measurement!==null&&!obj(measurement))throw new TypeError("Use a complete new observation or null");
 if(measurement===null)delete p.observations[key];
 else p.observations[key]={...clone(measurement),usable:"unknown"};
 return applyPlan(p,profileInvalidationPlan("observations."+key+".value"));
}
// Explicit confirmation of the *current* observation, only after its full
// clinical review. This does not confirm the whole profile or source selection.
export function confirmObservation(profile,key){
 const p=prepare(profile,key);
 const x=p.observations[key];
 if(!obj(x))throw new TypeError("No current observation to confirm");
 x.usable="yes";
 return p;
}

// Explicit user-reviewed group of measurements from the same date.
// This edits only the named observations; it cannot approve the clinical
// context, formula, lab standardization or clinical source. Atomic rejection
// if a selected measurement is missing, marked unusable or has another date.
export function confirmObservationBatch(profile,selected,date){
 const dateOK=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 if(!Array.isArray(selected)||selected.length===0||selected.length>known.size||new Set(selected).size!==selected.length||selected.some(k=>!known.has(k)))throw new TypeError("Invalid selected observations");
 let p=prepare(profile,selected[0]);
 if(!dateOK(date)||!dateOK(p.asOf)||date>p.asOf)throw new TypeError("Invalid shared measurement date");
 for(const k of selected){
  const x=p.observations[k];
  if(!obj(x)||typeof x.value!=="number"||!Number.isFinite(x.value)||typeof x.unit!=="string"||!x.unit.trim()||x.usable!=null&&!["unknown","yes"].includes(x.usable)||x.date!=null&&x.date!==""&&x.date!==date)throw new TypeError("Cannot confirm selected measurement: "+k);
  if(k==="asm"&&(!["DXA","BIA"].includes(x.method)||!["ASM","ASMI"].includes(x.metric))||k==="fatPct"&&!["DXA","BIA"].includes(x.method))throw new TypeError("Missing composition method: "+k);
 }
 for(const k of selected)p=replaceObservation(p,k,{...p.observations[k],date});
 for(const k of selected)p=confirmObservation(p,k);
 return p;
}
