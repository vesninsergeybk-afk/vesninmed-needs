import fs from 'node:fs';
import {replaceObservation,confirmObservation,confirmObservationBatch,profileInvalidationPlan,invalidateProfileChange} from './profile-edit.mjs';
import {reviewUnifiedProfile} from './unified-profile.mjs';
export function run(base){
 const failures=[];let assertions=0;
 const check=(actual,expected,label)=>{assertions++;if(actual!==expected)failures.push({label,actual,expected});};
 const obs=(value,unit,extra={})=>({value,unit,date:base.asOf,usable:"yes",...extra});
 const before=JSON.stringify(base);
 check(reviewUnifiedProfile(base).nutrients.protein.status,"candidate","baseline");
 for(const [key,measurement,flags] of [
 ["actualMass",obs(65,"kg"),[["context","massConfirmed"],["context","bmiReliable"],["nutrition","historyReviewed"],["nutrition","screening"]]],
 ["creatinine",obs(88.4,"umol/L"),[["context","labsReviewed"],["context","creatinineApplicable"],["context","creatinineStandardized"],["context","combinedApplicable"]]],
 ["cystatin",obs(4,"mg/L"),[["context","labsReviewed"],["context","cystatinApplicable"],["context","cystatinStandardized"],["context","combinedApplicable"]]],
 ["reportedEgfr",obs(50,"mL/min/1.73m2"),[["context","reportedEgfrApplicable"]]],
 ["asm",obs(18,"kg",{method:"BIA",metric:"ASMI"}),[["function","glimMassReferenceApplicable"],["function","referenceApplicable"],["context","creatinineApplicable"]]],
 ["height",obs(200,"cm"),[["context","massConfirmed"],["context","bmiReliable"],["function","glimMassReferenceApplicable"]]],
 ["chair5",obs(18,"s"),[["function","chairCompletion"],["function","referenceApplicable"]]],
 ["phosphate",obs(1.2,"mmol/L",{lowerRef:.8,upperRef:1.45}),[["renalDetails","mineralContextReviewed"],["renalDetails","serialMineralsReviewed"]]],
 ["urine24h",obs(500,"mL/24h"),[["renalDetails","fluidContextReviewed"]]],
 ["pdAbsorbedEnergy",obs(400,"kcal/24h"),[["renalDetails","pdEnergyReviewed"]]]
 ]){
  const next=replaceObservation(base,key,measurement);
  check(next.observations[key].usable,"unknown",key+" confirmation reset");
  check(next.context.contextReviewed,"unknown",key+" context reset");
  check(reviewUnifiedProfile(next).nutrients.protein.status,"blocked",key+" old goal removed");
  for(const [section,flag] of flags)check(next[section][flag],"unknown",key+" "+section+"."+flag);
  const confirmed=confirmObservation(next,key);
  check(confirmed.observations[key].usable,"yes",key+" explicit confirmation");
  check(confirmed.context.contextReviewed,"unknown",key+" no implicit context approval");
  check(reviewUnifiedProfile(confirmed).nutrients.protein.status,"blocked",key+" no old goal after confirmation alone");
 }
 const newK=replaceObservation(base,"potassium",obs(6.1,"mmol/L",{lowerRef:3.5}));
 check(reviewUnifiedProfile(newK).nutrients.potassium.status,"review_urgent_observation","unconfirmed new high K preserved");
 const yesK=confirmObservation(newK,"potassium");
 check(reviewUnifiedProfile(yesK).nutrients.potassium.status,"urgent","confirmed high K preserved");
 const oldEcg={...base,context:{...base.context,ecgChanges:"yes"}};
 check(replaceObservation(oldEcg,"potassium",obs(4.5,"mmol/L")).context.ecgChanges,"yes","do not erase urgent ECG");
 const partial=replaceObservation(base,"asm",{value:18,unit:"kg"});
 check(Object.hasOwn(partial.observations.asm,"method"),false,"method never inherited");
 check(Object.hasOwn(partial.observations.asm,"date"),false,"date never inherited");
 check(reviewUnifiedProfile(partial).nutrients.protein.status,"blocked","partial measurement rejected");
 const deleted=replaceObservation(base,"phosphate",null);
 check(Object.hasOwn(deleted.observations,"phosphate"),false,"delete");
 check(reviewUnifiedProfile(deleted).assessments.refeeding.risk,"incomplete","deleted result not normal");
 check(JSON.stringify(base),before,"original profile unchanged");
 for(const key of ["constructor","__proto__","notAField"]){let failed=false;try{replaceObservation(base,key,obs(1,"kg"))}catch{failed=true}check(failed,true,"reject unknown "+key);}
 const withExtras={...base,massHistory:{reviewDate:base.asOf,coverage:{within6m:"yes",beyond6m:"yes"},samples:[{date:"2026-09-05",kind:"actual",value:75,unit:"kg",comparable:"yes",unintentional:"yes"}]},massPlan:{protein:{applicable:"yes"},energy:{applicable:"yes"}},sarcopenicObesity:{screenBMI:{applicable:"yes"},screenWaist:{applicable:"yes"},strength:{applicable:"yes"},fat:{applicable:"yes"},muscle:{applicable:"yes"},complications:"yes"},frailtyScreen:{score:5,date:base.asOf,usable:"yes"}};
 for(const path of ["observations.potassium.value","observations.potassium.date","observations.bicarbonate.value","context.stage","context.modality","context.electrolyteSource","asOf"]){
  check(profileInvalidationPlan(path).resets.some(x=>x.path==="renalDetails.potassiumContextReviewed"),true,"K treatment review reset: "+path);
 }
 for(const path of ["massPlan.protein.referenceMassKg","observations.asm.value","renalDetails.calciumRule"]){
  check(profileInvalidationPlan(path).resets.some(x=>x.path==="renalDetails.potassiumContextReviewed"),false,"K treatment review retained: "+path);
 }
 const proteinChange=profileInvalidationPlan("massPlan.protein.referenceMassKg");
 check(proteinChange.resets.some(x=>x.path==="massPlan.protein.applicable"),true,"changed protein method needs own review");
 check(proteinChange.resets.some(x=>x.path==="massPlan.energy.applicable"),false,"protein method does not reset energy method");
 const energyChange=profileInvalidationPlan("massPlan.energy.referenceMassKg");
 check(energyChange.resets.some(x=>x.path==="massPlan.energy.applicable"),true,"changed energy method needs own review");
 check(energyChange.resets.some(x=>x.path==="massPlan.protein.applicable"),false,"energy method does not reset protein method");
 const changedMass=replaceObservation(withExtras,"actualMass",obs(65,"kg"));
 check(changedMass.massHistory.reviewDate,null,"series review reset");
 check(changedMass.massHistory.coverage.within6m,"unknown","series coverage reset");
 check(changedMass.massHistory.samples[0].comparable,"unknown","new endpoint comparability reset");
 check(changedMass.massHistory.samples[0].unintentional,"unknown","new endpoint intent reset");
 check(changedMass.massPlan.protein.applicable,"unknown","protein reference reset");
 check(changedMass.massPlan.energy.applicable,"unknown","energy reference reset");
 check(changedMass.sarcopenicObesity.muscle.applicable,"unknown","relative muscle reference reset");
 check(changedMass.sarcopenicObesity.fat.applicable,"unknown","fat reference reset");
 check(changedMass.frailtyScreen.usable,"unknown","frailty result review reset");
 const changedFat=replaceObservation(withExtras,"fatPct",obs(38,"%",{method:"DXA"}));
 check(changedFat.sarcopenicObesity.complications,"unknown","stage reassessment");
 check(changedFat.sarcopenicObesity.fat.applicable,"unknown","fat method applicability reset");
 const changedGrip=replaceObservation(withExtras,"grip",obs(20,"kg"));
 check(changedGrip.sarcopenicObesity.strength.applicable,"unknown","SO strength reference reset");
 check(withExtras.massHistory.samples[0].comparable,"yes","history immutable");
 const batch={...base,observations:{...base.observations,creatinine:{value:530.4,unit:"umol/L",usable:"unknown"},potassium:{value:6.1,unit:"mmol/L",usable:"unknown"},phosphate:{value:1.2,unit:"mmol/L",date:"2026-12-01",usable:"no"}}};
 const batchBefore=JSON.stringify(batch),next=confirmObservationBatch(batch,["creatinine","potassium"],base.asOf);
 check(next.observations.creatinine.date,base.asOf,"batch explicit date");
 check(next.observations.potassium.usable,"yes","batch explicit usability");
 check(next.observations.phosphate.usable,"no","batch does not touch unselected no");
 check(next.observations.phosphate.date,"2026-12-01","batch retains another date");
 check(next.context.contextReviewed,"unknown","batch context invalidated");
 check(next.context.labsReviewed,"unknown","batch lab context invalidated");
 check(next.context.creatinineStandardized,"unknown","batch no inferred standardization");
 check(next.context.creatinineApplicable,"unknown","batch no inferred formula applicability");
 check(next.context.sourcesReviewed,base.context.sourcesReviewed,"batch no new source confirmation");
 check(reviewUnifiedProfile(next).nutrients.potassium.status,"urgent","batch preserves urgent K");
 check(JSON.stringify(batch),batchBefore,"batch input unchanged");
 for(const [keys,date,patch] of [[["creatinine","phosphate"],base.asOf,null],[["creatinine","creatinine"],base.asOf,null],[["creatinine"],"2026-12-06",null],[["creatinine"],"2026-02-30",null],[[],base.asOf,null],[["unknown"],base.asOf,null],[["creatinine"],base.asOf,{date:"2026-12-01"}],[["creatinine"],base.asOf,{unit:""}],[["creatinine"],base.asOf,{value:null}],[["asm"],base.asOf,{value:24,unit:"kg",method:"unknown",metric:"ASMI",usable:"unknown"}]]){
  const p={...batch,observations:{...batch.observations,...(patch?{[keys[0]]:{...batch.observations[keys[0]],...patch}}:{})}};
  const original=JSON.stringify(p);let rejected=false;try{confirmObservationBatch(p,keys,date)}catch{rejected=true}
  check(rejected,true,"batch rejects "+JSON.stringify([keys,date,patch]));check(JSON.stringify(p),original,"rejected batch atomic");
 }
 const extended={...withExtras,renalDetails:{pdEnergyReviewed:"yes",mineralMedicinesReviewed:"yes",fluidContextReviewed:"yes"},volumeAssessment:{hdComparable:"yes",hdActualIsPredialysis:"yes",pdSame24h:"yes"},observations:{...base.observations,dryMass:obs(65,"kg"),pdAbsorbedEnergy:obs(500,"kcal/24h"),pdNetUF24h:obs(700,"mL/24h"),hdPreviousPostMass:obs(65,"kg")}};
 const frozen=JSON.stringify(extended);
 const afterModality=invalidateProfileChange({...extended,context:{...extended.context,modality:"pd"}},"context.modality");
 check(afterModality.context.modality,"pd","retain explicit modality change");
 check(afterModality.observations.pdAbsorbedEnergy.usable,"unknown","previous PD energy stale");
 check(afterModality.observations.hdPreviousPostMass.usable,"unknown","hidden HD observation stale");
 check(afterModality.renalDetails.pdEnergyReviewed,"unknown","PD review stale");
 check(afterModality.volumeAssessment.pdSame24h,"unknown","old volume review stale");
 check(afterModality.massHistory.samples[0].comparable,"unknown","modality changes comparability");
 check(afterModality.observations.creatinine.value,base.observations.creatinine.value,"retain unrelated actual result");
 check(afterModality.observations.creatinine.usable,"yes","retain independent observation confirmation");
 check(afterModality.context.labsReviewed,"unknown","reassess labs in new context");
 const afterMethod=invalidateProfileChange({...extended,context:{...extended.context,egfrMethod:"2012-cys"}},"context.egfrMethod");
 check(afterMethod.context.creatinineStandardized,"yes","method change retains lab standardization");
 check(afterMethod.context.cystatinApplicable,"unknown","new formula applicability reviewed");
 check(afterMethod.observations.creatinine.usable,"yes","method does not replace measurement");
 check(afterMethod.context.sourcesReviewed,"unknown","review source");
 const afterAge=invalidateProfileChange({...extended,demographics:{...extended.demographics,age:71}},"demographics.age");
 check(afterAge.demographics.age,71,"retain changed age");
 check(afterAge.frailtyScreen.usable,"unknown","age-dependent screen review");
 check(afterAge.sarcopenicObesity.strength.applicable,"unknown","age reference review");
 check(afterAge.observations.potassium.usable,"yes","age does not change measured K");
 const afterDate=invalidateProfileChange({...extended,asOf:"2026-12-06"},"asOf");
 check(afterDate.asOf,"2026-12-06","retain assessment date");
 check(afterDate.observations.potassium.usable,"unknown","date-dependent usability reset");
 check(afterDate.observations.potassium.date,base.asOf,"measurement date not replaced");
 check(afterDate.massHistory.reviewDate,null,"history review date reset");
 check(afterDate.context.labsReviewed,"unknown","date lab context reset");
 check(afterDate.renalDetails.mineralMedicinesReviewed,"unknown","medications reassess");
 const screen=invalidateProfileChange({...extended,nutrition:{...extended.nutrition,screeningTool:"Other"}},"nutrition.screeningTool");
 check(screen.nutrition.screening,"unknown","new tool cannot inherit screen result");
 check(screen.observations.potassium.usable,"yes","screen does not reset independent measurement");
 const changedMed=invalidateProfileChange({...extended,renalDetails:{...extended.renalDetails,activeVitaminD:"yes"}},"renalDetails.activeVitaminD");
 check(changedMed.renalDetails.activeVitaminD,"yes","explicit medication change");
 check(changedMed.renalDetails.mineralMedicinesReviewed,"unknown","med review reset");
 check(changedMed.renalDetails.mineralContextReviewed,"unknown","mineral context reset");
 check(changedMed.observations.creatinine.usable,"yes","mineral medication retains independent lab");
 const pure=invalidateProfileChange(base,"context.modality");
 check(Object.hasOwn(pure.observations,"pdAbsorbedEnergy"),false,"no phantom observation");
 check(Object.hasOwn(pure,"sarcopenicObesity"),false,"no phantom SO assessment");
 check(JSON.stringify(extended),frozen,"all original objects remain unchanged");
 for(const bad of ["observations.__proto__.value","observations.invalid.value","context.constructor","__proto__"]){let failed=false;try{profileInvalidationPlan(bad)}catch{failed=true}check(failed,true,"reject unsafe path "+bad);}
 return {cases:37,assertions,failures};
}
const result=run(JSON.parse(fs.readFileSync(new URL('./unified-profile-cases.json',import.meta.url),'utf8')).base);
console.log(JSON.stringify(result,null,2));if(result.failures.length)process.exitCode=1;
