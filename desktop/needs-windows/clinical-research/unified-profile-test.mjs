import fs from 'node:fs';
import {reviewUnifiedProfile} from './unified-profile.mjs';
import {renalMacroRules} from './renal-core.mjs';
export function run(data){
 const failures=[];let assertions=0;
 for(const [id,patch,expect] of data.cases){
  const p={...data.base,...patch,...Object.fromEntries(["demographics","context","observations","nutrition","function"].map(k=>[k,{...data.base[k],...patch[k]}]))};
  const y=reviewUnifiedProfile(p);
  const a={derivedCount:y.derivedInputs?.length??0,derivedNegligible:y.derivedInputs?.find(x=>x.field==="nutrition.negligibleDays")?.value??null,protein:y.nutrients.protein.status,energy:y.nutrients.energy.status,potassium:y.nutrients.potassium.status,sodium:y.nutrients.sodium.status,sodiumMax:y.nutrients.sodium.max,proteinMin:y.nutrients.protein.min,proteinMax:y.nutrients.protein.max,proteinMass:y.nutrients.protein.mass,energyMass:y.nutrients.energy.mass,energyMin:y.nutrients.energy.min,energyMax:y.nutrients.energy.max,loss6:y.assessments.massHistory?.lossWithin6mPct,lossLong:y.assessments.massHistory?.lossBeyond6mPct,lossNICE:y.assessments.massHistory?.lossNICEPct,lossNICELower:y.assessments.massHistory?.lossNICELowerBoundPct,category:y.category,egfr:y.egfr,acr:y.assessments.renal?.acrCategory,bmi:y.bmi,glim:y.assessments.glim?.assessment,severity:y.assessments.glim?.severity?.status,sarc:y.assessments.sarcopenia?.assessment,so:y.assessments.sarcopenicObesity?.assessment,soEvidence:y.assessments.sarcopenicObesity?.evidence,soStage:y.assessments.sarcopenicObesity?.stage,relativeALM:y.assessments.sarcopenicObesity?.measurements?.muscle?.value,frailty:y.assessments.frailty?.assessment,volume:y.assessments.volume?.assessment,idwg:y.assessments.volume?.observations.interdialyticGain?.percent,removal:y.assessments.volume?.observations.measuredRemoval?.value,risk:y.assessments.refeeding?.risk,renalRisk:y.assessments.renal?.risk,renalBMI:y.assessments.renal?.bmi,niceMalnutrition:y.assessments.refeeding?.evidence?.malnutrition,niceSupportRisk:y.assessments.refeeding?.evidence?.supportRisk,muscle:y.assessments.glim?.criteria?.lowMuscleMass,pdFood:y.pdFoodEnergy.status,phosphorus:y.nutrients.phosphorus.status,phosphorusMin:y.nutrients.phosphorus.min,phosphorusMax:y.nutrients.phosphorus.max,phosphorusExclusive:y.nutrients.phosphorus.maxExclusive,calcium:y.nutrients.calcium.status,calciumMin:y.nutrients.calcium.min,calciumMax:y.nutrients.calcium.max,calciumScope:y.nutrients.calcium.scope,water:y.nutrients.water.status,nonDialysate:y.nonDialysateEnergy.status,nonDialysateMin:y.nonDialysateEnergy.min,nonDialysateMax:y.nonDialysateEnergy.max};
  for(const [k,v] of Object.entries(expect)){assertions++;if(!(typeof a[k]==="number"&&typeof v==="number"?Math.abs(a[k]-v)<=1e-10*Math.max(1,Math.abs(v)):a[k]===v))failures.push({id,key:k,expected:v,actual:a[k],errors:y.errors});}
  for(const [k,v] of Object.entries({...y.nutrients,nonDialysateEnergy:y.nonDialysateEnergy})){assertions++;if(v.status!=="candidate"&&("min" in v||"max" in v))failures.push({id,key:k,reason:"noncandidate numeric target leaked"});}
 }
 return {cases:data.cases.length,assertions,failures};
}
const data=JSON.parse(fs.readFileSync(new URL('./unified-profile-cases.json',import.meta.url),'utf8'));
const result=run(data);
// KDOQI 2020 6.2.1: total elemental calcium, 800–1000 mg/day,
// CKD G3–G4 without active vitamin D analogs; no protein mass dependency.
// doi:10.1053/j.ajkd.2020.05.006. Preserve prior nutrition and safety gates.
const fixture=data.cases.find(([id])=>id==="RU G4 phosphorus table <800 and calcium total");
if(!fixture)throw new Error("Missing calcium baseline");
const patch=fixture[1];
const base={...data.base,...patch,...Object.fromEntries(["demographics","context","observations","nutrition","function"].map(k=>[k,{...data.base[k],...patch[k]}]))};
const noMass={...base,context:{...base.context,massConfirmed:"no"}};
const expect=(id,actual,expected)=>{result.assertions++;if(actual!==expected)result.failures.push({id,actual,expected});};
const independent=reviewUnifiedProfile(noMass);
expect("mass only: no protein target",independent.nutrients.protein.status,"missing");
expect("mass only: calcium status",independent.nutrients.calcium.status,"candidate");
expect("mass only: calcium min",independent.nutrients.calcium.min,800);
expect("mass only: calcium max",independent.nutrients.calcium.max,1000);
expect("mass only: total elemental scope",independent.nutrients.calcium.scope,"total_elemental");
expect("mass only: phosphorus remains review",independent.nutrients.phosphorus.status,"review");
expect("mass only: phosphorus reference kind",independent.nutrients.phosphorus.sourceReference?.kind,"clinical_rule");
expect("mass only: phosphorus table reference",independent.nutrients.phosphorus.sourceReference?.max,800);
expect("mass only: phosphorus strict limit",independent.nutrients.phosphorus.sourceReference?.maxExclusive,true);
expect("mass only: no phosphorus target",independent.nutrients.phosphorus.max,undefined);
const textRule=reviewUnifiedProfile({...noMass,renalDetails:{...noMass.renalDetails,phosphorusRule:"RU-469_3-2024-text"}});
expect("RU text independent reference",textRule.nutrients.phosphorus.sourceReference?.max,1000);
for(const rule of ["KDIGO-2017","KDOQI-2020","unknown"]){
 const r=reviewUnifiedProfile({...noMass,renalDetails:{...noMass.renalDetails,phosphorusRule:rule}});
 expect(rule+": no universal numeric reference",r.nutrients.phosphorus.sourceReference,undefined);
}
const noProteinRule=reviewUnifiedProfile({...base,context:{...base.context,renalSource:"unknown"}});
expect("no protein rule: calcium independent",noProteinRule.nutrients.calcium.status,"candidate");
expect("no protein rule: phosphorus reference",noProteinRule.nutrients.phosphorus.sourceReference?.max,800);
expect("no protein rule: no phosphorus target",noProteinRule.nutrients.phosphorus.max,undefined);
for(const [id,p] of [
 ["active vitamin D",{...noMass,renalDetails:{...noMass.renalDetails,activeVitaminD:"yes"}}],
 ["unknown vitamin D",{...noMass,renalDetails:{...noMass.renalDetails,activeVitaminD:"unknown"}}],
 ["missing PTH",{...noMass,observations:{...noMass.observations,pth:null}}],
 ["stage conflict",{...noMass,context:{...noMass.context,stage:"G5"}}],
 ["unreviewed context",{...noMass,context:{...noMass.context,contextReviewed:"no"}}],
 ["urgent potassium",{...noMass,observations:{...noMass.observations,potassium:{...noMass.observations.potassium,value:6.1}}}],
 ["refeeding",{...noMass,nutrition:{...noMass.nutrition,negligibleDays:12,lowIntakeDays:12}}],
 ["catabolism",{...noMass,context:{...noMass.context,catabolic:"yes"}}],
 ["abnormal calcium",{...noMass,observations:{...noMass.observations,calciumTotal:{...noMass.observations.calciumTotal,value:2.7}}}]
]){
 const r=reviewUnifiedProfile(p);
 expect(id+": no calcium candidate",r.nutrients.calcium.status==="candidate",false);
 expect(id+": no numeric calcium",("min" in r.nutrients.calcium)||("max" in r.nutrients.calcium),false);
 if(["missing PTH","stage conflict","unreviewed context","urgent potassium","refeeding","catabolism"].includes(id)){
  expect(id+": no phosphorus reference",r.nutrients.phosphorus.sourceReference,undefined);
  expect(id+": no phosphorus target",r.nutrients.phosphorus.max,undefined);
 }
 if(id==="urgent potassium")expect(id+": urgency preserved",r.nutrients.potassium.status,"urgent");
}
// Independent masses with no confirmed shared basis. Keep measured actual
// weight, BMI and all nutrition and safety assessments unchanged.
const massFixture=id=>{
 const fixture=data.cases.find(([key])=>key===id);
 if(!fixture)throw new Error("Missing mass fixture "+id);
 const patch=fixture[1];
 return {...data.base,...patch,...Object.fromEntries(["demographics","context","observations","nutrition","function"].map(k=>[k,{...data.base[k],...patch[k]}]))};
};
const independentMass=massFixture("independent reference masses");
const dropShared=p=>({...p,context:{...p.context,massBasis:"unknown",massConfirmed:"unknown"}});
const independentNoShared=dropShared(independentMass);
let mResult=reviewUnifiedProfile(independentNoShared);
expect("no shared basis: protein candidate",mResult.nutrients.protein.status,"candidate");
expect("no shared basis: protein 75kg",mResult.nutrients.protein.mass,75);
expect("no shared basis: protein 60g",mResult.nutrients.protein.max,60);
expect("no shared basis: energy candidate",mResult.nutrients.energy.status,"candidate");
expect("no shared basis: energy 80kg",mResult.nutrients.energy.mass,80);
expect("no shared basis: energy min",mResult.nutrients.energy.min,2400);
expect("no shared basis: energy max",mResult.nutrients.energy.max,2800);
expect("no shared basis: independent sodium",mResult.nutrients.sodium.status,"candidate");
const onlyEnergy=reviewUnifiedProfile(dropShared(massFixture("energy reference only independent")));
expect("no shared basis: energy-only candidate",onlyEnergy.nutrients.energy.status,"candidate");
expect("no shared basis: no protein mass borrowed",onlyEnergy.nutrients.protein.max,undefined);
const changedProtein={...independentNoShared,massPlan:{...independentNoShared.massPlan,protein:{...independentNoShared.massPlan.protein,referenceMassKg:70}}};
mResult=reviewUnifiedProfile(changedProtein);
expect("protein change: protein max",mResult.nutrients.protein.max,56);
expect("protein change: energy minimum unchanged",mResult.nutrients.energy.min,2400);
expect("protein change: energy maximum unchanged",mResult.nutrients.energy.max,2800);
const missingConfirmation={...independentNoShared,massPlan:{...independentNoShared.massPlan,protein:{...independentNoShared.massPlan.protein,applicable:"unknown"}}};
mResult=reviewUnifiedProfile(missingConfirmation);
expect("protein method unconfirmed: no protein target",mResult.nutrients.protein.max,undefined);
expect("protein method unconfirmed: energy unaffected",mResult.nutrients.energy.min,2400);
const normalized=reviewUnifiedProfile(dropShared(massFixture("DM normalized reference protein only")));
expect("KDIGO normalized no shared basis: protein candidate",normalized.nutrients.protein.status,"candidate");
expect("KDIGO normalized no shared basis: 73.5kg",normalized.nutrients.protein.mass,73.5);
expect("KDIGO normalized no shared basis: 58.8g",Math.round(normalized.nutrients.protein.min*10)/10,58.8);
const ideal=reviewUnifiedProfile(dropShared(massFixture("DM ideal documented mass")));
expect("KDIGO ideal no shared basis: 52g",ideal.nutrients.protein.min,52);
const reviewedMass=reviewUnifiedProfile(dropShared(massFixture("RU documented clinician mass for obesity")));
expect("clinician mass explicitly selected for protein: 64g",reviewedMass.nutrients.protein.max,64);
expect("clinician mass explicitly selected for energy: 2400kcal",reviewedMass.nutrients.energy.min,2400);
for(const [id,p] of [
 ["edema",{...independentNoShared,context:{...independentNoShared.context,edema:"yes",hydrationStable:"no"}}],
 ["acute",{...independentNoShared,context:{...independentNoShared.context,aki:"yes"}}],
 ["urgent potassium",{...independentNoShared,observations:{...independentNoShared.observations,potassium:{...independentNoShared.observations.potassium,value:6.1}}}],
 ["refeeding",{...independentNoShared,nutrition:{...independentNoShared.nutrition,negligibleDays:12,lowIntakeDays:12}}],
 ["dialysis missing dry anchor",dropShared(massFixture("obese dialysis dry basis individualized"))]
]){
 const r=reviewUnifiedProfile(p);
 expect(id+": no protein target",r.nutrients.protein.status==="candidate",false);
 expect(id+": no energy target",r.nutrients.energy.status==="candidate",false);
 if(id==="urgent potassium")expect(id+": urgency",r.nutrients.potassium.status,"urgent");
}
// Navigation contract is attached at the actual rule, not inferred from prose.
expect("missing mass code",independent.nutrients.protein.reasonCode,"mass.required");
expect("missing PTH code",reviewUnifiedProfile({...base,observations:{...base.observations,pth:null}}).nutrients.calcium.reasonCode,"renal.mineral_context_required");
const vitaminDUnknown=reviewUnifiedProfile({...base,renalDetails:{...base.renalDetails,activeVitaminD:"unknown"}});
expect("vitamin D code",vitaminDUnknown.nutrients.calcium.reasonCode,"renal.active_vitamin_d_required");
expect("vitamin D field",vitaminDUnknown.nutrients.calcium.reviewFields?.[0],"renalDetails.activeVitaminD");
const contextMissing=reviewUnifiedProfile({...base,context:{...base.context,contextReviewed:"no"}});
expect("context review code",contextMissing.nutrients.protein.reasonCode,"context.review_required");
expect("only missing context field",JSON.stringify(contextMissing.nutrients.protein.reviewFields),JSON.stringify(["context.contextReviewed"]));
const methodMissing=reviewUnifiedProfile(missingConfirmation);
expect("mass method code",methodMissing.nutrients.protein.reasonCode,"mass.method_review_required");
expect("mass method own field",methodMissing.nutrients.protein.reviewFields?.[0],"massPlan.protein.applicable");
// KDOQI 6.2.1 requires the mineral context, not a DXA/BIA result.
const missingMuscle=reviewUnifiedProfile({...base,observations:{...base.observations,asm:null}});
expect("no DXA: protein still unresolved",missingMuscle.nutrients.protein.status,"review");
expect("no DXA: calcium candidate",missingMuscle.nutrients.calcium.status,"candidate");
expect("no DXA: calcium total max",missingMuscle.nutrients.calcium.max,1000);
expect("no DXA: phosphate remains review",missingMuscle.nutrients.phosphorus.status,"review");
expect("no DXA: phosphate source not hidden",missingMuscle.nutrients.phosphorus.sourceReference?.max,800);
expect("no DXA: no phosphate target",missingMuscle.nutrients.phosphorus.max,undefined);
expect("no DXA: phosphate reconciliation",missingMuscle.reconciliation?.some(x=>x.code==="nutrition.phosphorus_reconciliation"),true);
const onlyUnknownDiagnosis=reviewUnifiedProfile({...base,context:{...base.context,frailty:"unknown",sarcopeniaDiagnosed:"unknown"}});
expect("unknown muscle diagnosis: protein not candidate",onlyUnknownDiagnosis.nutrients.protein.status==="candidate",false);
expect("unknown muscle diagnosis: sodium independent",onlyUnknownDiagnosis.nutrients.sodium.status,"candidate");
expect("unknown muscle diagnosis: sodium cap",onlyUnknownDiagnosis.nutrients.sodium.max,2.4);
expect("unknown muscle diagnosis: calcium independent",onlyUnknownDiagnosis.nutrients.calcium.status,"candidate");
const diagnosedFrailty=reviewUnifiedProfile({...base,context:{...base.context,frailty:"yes"}});
expect("frailty: protein conflict",diagnosedFrailty.nutrients.protein.status,"conflict");
expect("frailty: calcium is source only",diagnosedFrailty.nutrients.calcium.sourceReference?.max,1000);
expect("frailty: no calcium target",diagnosedFrailty.nutrients.calcium.max,undefined);
expect("frailty: phosphate is source only",diagnosedFrailty.nutrients.phosphorus.sourceReference?.max,800);
expect("frailty: no phosphate target",diagnosedFrailty.nutrients.phosphorus.max,undefined);
expect("frailty: clinical reconciliation",diagnosedFrailty.reconciliation?.some(x=>x.code==="nutrition.renal_vs_nutritional_status"),true);
const unknownSalt=reviewUnifiedProfile({...base,context:{...base.context,frailty:"unknown",saltWasting:"unknown"}});
expect("uncertain salt wasting: no sodium target",unknownSalt.nutrients.sodium.status==="candidate",false);
const diabetesNoEnergy=reviewUnifiedProfile({...base,context:{...base.context,diabetes:"yes",renalSource:"KDIGO-2022-DM"}});
expect("diabetes: protein candidate",diabetesNoEnergy.nutrients.protein.status,"candidate");
expect("diabetes: no energy candidate",diabetesNoEnergy.nutrients.energy.status==="candidate",false);
expect("diabetes: phosphate only source despite protein candidate",diabetesNoEnergy.nutrients.phosphorus.sourceReference?.max,800);
expect("diabetes: no phosphate target",diabetesNoEnergy.nutrients.phosphorus.max,undefined);
for(const [id,p] of [
 ["unsafe K",{...base,observations:{...base.observations,asm:null,potassium:{...base.observations.potassium,value:6.1}}}],
 ["refeeding",{...base,observations:{...base.observations,asm:null},nutrition:{...base.nutrition,negligibleDays:12,lowIntakeDays:12}}],
 ["acute",{...base,context:{...base.context,aki:"yes"}}],
 ["stage mismatch",{...base,context:{...base.context,stage:"G5"}}],
 ["PEW unknown",{...base,context:{...base.context,pew:"unknown"}}],
 ["catabolism",{...base,context:{...base.context,catabolic:"yes"}}],
 ["other conflict",{...base,context:{...base.context,otherConflict:"yes"}}],
 ["edema",{...base,context:{...base.context,edema:"yes"}}],
 ["missing PTH",{...base,observations:{...base.observations,asm:null,pth:null}}]
]){
 const r=reviewUnifiedProfile(p);
 for(const key of ["calcium","phosphorus"]){
  expect(id+": no "+key+" candidate",r.nutrients[key].status==="candidate",false);
  expect(id+": no "+key+" reference",r.nutrients[key].sourceReference,undefined);
 }
}
// The selected renal rule is preserved for professional review, without
// converting a coefficient into a patient target or fabricating a competing dose.
const frailtyDecision=diagnosedFrailty.reconciliation?.find(x=>x.code==="nutrition.renal_vs_nutritional_status");
expect("frailty decision type",frailtyDecision?.kind,"clinical_conflict");
const renalProtein=frailtyDecision?.alternatives.find(x=>x.nutrient==="protein");
expect("frailty renal coefficient",renalProtein?.reference.max,0.8);
expect("frailty renal coefficient exclusive",renalProtein?.reference.maxExclusive,true);
expect("frailty conditional rule id",renalProtein?.ruleId,"ru469_3.3.2.protein");
expect("frailty renal energy coefficient",frailtyDecision?.alternatives.find(x=>x.nutrient==="energy")?.reference.min,30);
expect("frailty alternative no fabricated numeric goal",frailtyDecision?.alternatives.find(x=>x.kind==="clinical_consideration")?.reference,undefined);
expect("frailty alternative source",frailtyDecision?.alternatives.find(x=>x.kind==="clinical_consideration")?.source,"KDIGO 2024 PP 3.3.1.5");
expect("frailty no protein target",diagnosedFrailty.nutrients.protein.max,undefined);
const ordinaryRule=renalMacroRules({stage:"G4",modality:"none",diabetes:"no",source:"RU-469_3-2024"});
expect("same rule for calculation and reference",ordinaryRule.protein.reference.max*70,reviewUnifiedProfile(base).nutrients.protein.max);
const frailtyUrgent=reviewUnifiedProfile({...base,context:{...base.context,frailty:"yes"},observations:{...base.observations,potassium:{...base.observations.potassium,value:6.1}}});
expect("urgent no ordinary reconciliation",frailtyUrgent.reconciliation,undefined);
const frailtyCatabolic=reviewUnifiedProfile({...base,context:{...base.context,frailty:"yes",catabolic:"yes"}});
expect("catabolic no numeric alternatives",frailtyCatabolic.reconciliation?.some(x=>x.alternatives.some(a=>a.kind==="conditional_rule")),false);
for(const [stage,modality] of [["G4","transplant"],["G4","hd"],["G5D","none"],["unknown","pd"],["G4","unknown"]]){
 const rules=renalMacroRules({stage,modality,diabetes:"yes",source:"KDIGO-2022-DM"});
 expect("rule registry rejects incompatible "+stage+"/"+modality,Object.keys(rules).length,0);
}
// Isolated albumin/volume concerns: source-level electrolyte guidance only.
const albuminProfile={...base,observations:{...base.observations,serumAlbumin:{value:25,unit:"g/L",date:base.asOf,usable:"yes",lowerRef:35},potassium:{...base.observations.potassium,value:5.2}}};
const checkElectrolyteRefs=(id,r)=>{
 expect(id+" sodium review",r.nutrients.sodium.status,"review");
 expect(id+" sodium source cap",r.nutrients.sodium.sourceReference?.max,2.4);
 expect(id+" sodium strict",r.nutrients.sodium.sourceReference?.maxExclusive,true);
 expect(id+" sodium no target",r.nutrients.sodium.max,undefined);
 expect(id+" potassium review",r.nutrients.potassium.status,"review");
 expect(id+" potassium source min",r.nutrients.potassium.sourceReference?.min,2);
 expect(id+" potassium source max",r.nutrients.potassium.sourceReference?.max,3);
 expect(id+" potassium no target",r.nutrients.potassium.max,undefined);
 expect(id+" protein no candidate",r.nutrients.protein.status==="candidate",false);
 expect(id+" energy no candidate",r.nutrients.energy.status==="candidate",false);
};
checkElectrolyteRefs("isolated low albumin",reviewUnifiedProfile(albuminProfile));
const edemaProfile={...base,context:{...base.context,edema:"yes",hydrationStable:"no"},observations:{...base.observations,dryMass:{value:68,unit:"kg",date:base.asOf,usable:"yes"},potassium:{...base.observations.potassium,value:5.2}}};
checkElectrolyteRefs("edema actual calculation basis",reviewUnifiedProfile(edemaProfile));
const saltUnknown=reviewUnifiedProfile({...albuminProfile,context:{...albuminProfile.context,saltWasting:"unknown"}});
expect("no sodium reference with salt wasting unresolved",saltUnknown.nutrients.sodium.sourceReference,undefined);
expect("independent potassium source retained",saltUnknown.nutrients.potassium.sourceReference?.max,3);
for(const [id,p] of [
 ["acute",{...albuminProfile,context:{...albuminProfile.context,aki:"yes"}}],
 ["stage conflict",{...albuminProfile,context:{...albuminProfile.context,stage:"G5"}}],
 ["unknown PEW",{...albuminProfile,context:{...albuminProfile.context,pew:"unknown"}}],
 ["urgent",{...albuminProfile,observations:{...albuminProfile.observations,potassium:{...albuminProfile.observations.potassium,value:6.1}}}],
 ["refeeding",{...albuminProfile,nutrition:{...albuminProfile.nutrition,negligibleDays:12,lowIntakeDays:12}}],
 ["unconfirmed context",{...albuminProfile,context:{...albuminProfile.context,contextReviewed:"no"}}]
]){
 const r=reviewUnifiedProfile(p);
 for(const key of ["sodium","potassium"])expect(id+" no "+key+" source",r.nutrients[key].sourceReference,undefined);
}
// KDIGO 2024 PP 3.11.5.1: diet and pharmacologic context must be
// considered together. Preserve the RU rule and urgent thresholds.
const kProfile={...base,observations:{...base.observations,potassium:{...base.observations.potassium,value:5.2}}};
for(const flag of [undefined,"unknown","no","yes"]){
 const r=reviewUnifiedProfile({...kProfile,renalDetails:{...kProfile.renalDetails,...(flag===undefined?{}:{potassiumContextReviewed:flag})}});
 expect("K treatment review "+flag,r.nutrients.potassium.status,flag==="yes"?"candidate":"review");
 expect("K target "+flag,r.nutrients.potassium.max,flag==="yes"?3:undefined);
 expect("K reference "+flag,r.nutrients.potassium.sourceReference?.max,flag==="yes"?undefined:3);
 expect("K treatment does not change protein "+flag,r.nutrients.protein.status,"candidate");
 if(flag!=="yes")expect("K review field "+flag,r.nutrients.potassium.reviewFields?.[0],"renalDetails.potassiumContextReviewed");
}
for(const [value,ecg,expected] of [[5,"no","review"],[5.5,"unknown","candidate"],[5.6,"no","candidate"],[5.6,"unknown","review_urgent_observation"],[6,"no","urgent"]]){
 const r=reviewUnifiedProfile({...kProfile,context:{...kProfile.context,ecgChanges:ecg},observations:{...kProfile.observations,potassium:{...kProfile.observations.potassium,value}},renalDetails:{...kProfile.renalDetails,potassiumContextReviewed:"yes"}});
 if(value===5)expect("K=5 no restriction",r.nutrients.potassium.status==="candidate",false);
 else expect("K boundary "+value+"/"+ecg,r.nutrients.potassium.status,expected);
 if(value>=6||value>5.5&&ecg==="unknown")expect("urgent K no reference "+value,r.nutrients.potassium.sourceReference,undefined);
}
console.log(JSON.stringify(result,null,2));if(result.failures.length)process.exitCode=1;
