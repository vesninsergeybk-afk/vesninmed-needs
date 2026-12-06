// Shared profile contract. Numeric bounds are technical validation limits, not clinical targets.
const SCHEMA="needs-profile-0.1";
const tri=Object.freeze(["yes","no","unknown"]);
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const dateOK=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const num=x=>typeof x==="number"&&Number.isFinite(x)?x:null;
const spec=(units,min,max,groups=[],fields=[])=>Object.freeze({units:Array.isArray(units)?Object.freeze(units):units,min,max,groups:Object.freeze(groups),fields:Object.freeze(["value","unit","date","usable",...fields])});
const definitions=Object.freeze({
 height:spec("cm",80,250,["mass","functional"],[]),
 actualMass:spec("kg",10,400,["mass"],[]),
 dryMass:spec("kg",10,400,["mass"],[]),
 clinicianMass:spec("kg",10,400,["mass"],[]),
 creatinine:spec(["umol/L","mg/dL"],0.01,10000,["labs"],[]),
 cystatin:spec("mg/L",0.05,30,["labs"],[]),
 reportedEgfr:spec("mL/min/1.73m2",0,250,["labs"],[]),
 acr:spec(["mg/g","mg/mmol"],0,100000,["labs"],[]),
 potassium:spec("mmol/L",0.1,15,["labs"],["lowerRef","upperRef"]),
 phosphate:spec("mmol/L",0.01,20,["labs"],["lowerRef","upperRef"]),
 magnesium:spec("mmol/L",0.01,20,["labs"],["lowerRef","upperRef"]),
 serumAlbumin:spec("g/L",1,100,["labs"],["lowerRef","upperRef"]),
 asm:spec("kg",0.1,100,["functional"],["method","metric","quantity"]),
 grip:spec("kg",0,150,["functional"],[]),
 chair5:spec("s",0.1,600,["functional"],[]),
 gait:spec("m/s",0,5,["functional"],[]),
 sppb:spec("points",0,12,["functional"],[]),
 calf:spec("cm",5,100,["functional"],[]),
 calciumTotal:spec("mmol/L",0.1,10,["labs"],["lowerRef","upperRef"]),
 pth:spec("pg/mL",0,10000,["labs"],["lowerRef","upperRef"]),
 sodiumSerum:spec("mmol/L",50,250,["labs"],["lowerRef","upperRef"]),
 bicarbonate:spec("mmol/L",1,100,["labs"],[]),
 urine24h:spec("mL/24h",0,20000,[],[]),
 pdAbsorbedEnergy:spec("kcal/24h",0,5000,[],[]),
 waist:spec("cm",30,250,[],[]),
 fatPct:spec("%",0.1,99.9,[],["method"]),
 hdPreviousPostMass:spec("kg",10,400,[],[]),
 pdNetUF24h:spec("mL/24h",-5000,10000,[],[]),
});
export function profileObservationSpec(key){return Object.hasOwn(definitions,key)?definitions[key]:null;}
export function profileObservationKeys(){return Object.keys(definitions);}
// Clinical validation and grouped confirmation have historically differed in their
// treatment of optional quantity. Preserve that policy; a confirmation never bypasses validation.
export function compositionMetadataValid(key,x,{checkQuantity=true}={}){
 const s=profileObservationSpec(key);
 if(!s?.fields.includes("method"))return true;
 return ["DXA","BIA"].includes(x.method)&&(!s.fields.includes("metric")||["ASM","ASMI"].includes(x.metric))&&(!checkQuantity||!s.fields.includes("quantity")||x.quantity==null||["ALM","ASMM"].includes(x.quantity));
}
export function addProfileIssue(errors,issues,code,message,fields=[]){
 issues.push({index:errors.length,code,fields:[...fields]});errors.push(message);
}
const ctxTri="stable aki pew catabolic frailty sarcopeniaDiagnosed otherConflict edema diabetes saltWasting ecgChanges hydrationStable contextReviewed labsReviewed reportedEgfrApplicable creatinineApplicable cystatinApplicable creatinineStandardized cystatinStandardized combinedApplicable sourcesReviewed massConfirmed bmiReliable ru2009Applicable".split(" ");
const ctxEnum={ckd:["confirmed","suspected","no","unknown"],stage:["G1","G2","G3a","G3b","G4","G5","G5D","unknown"],modality:["none","hd","pd","transplant","unknown"],egfrMethod:["none","2021-cr","2021-cr-cys","2012-cys","ru-2009","unknown"],renalSource:["RU-469_3-2024","KDIGO-2024","KDOQI-2020","KDIGO-2022-DM","unknown"],electrolyteSource:["RU-469_3-2024","KDIGO-2024","KDIGO-2022-DM","unknown"],acrSource:["RU-469_3-2024","KDIGO-2024","unknown"],massBasis:["actual","dry","recommended","unknown"],bmiReference:["non-asian","asian","unknown"]};
const nutTri="historyReviewed expectedLowIntake refeedingHistory poorAbsorptionOrCatabolism assimilationImpaired inflammationCriterion usualIntakeReviewed usualHalfLastWeek intentionalDietReduction severeNutritionImpact".split(" ");
const nutNum="lossWithin6mPct lossBeyond6mPct loss3to6mPct lowIntakeDays negligibleDays halfIntakeDays lessThanHalfIntakeDays reducedIntakeDays usualReducedDays".split(" ");
const nutStrings="screeningTool historyBasis inflammationBasis nutritionImpactBasis".split(" ");
const nutEnum={ruleSet:["GLIM-2025","RU-615_3-2025","GLIM-2026-intake","unknown"],screening:["positive","negative","unknown"]};
const funTri="referenceApplicable symptoms riskCondition glimMassReferenceApplicable".split(" ");
const detailTri="mineralContextReviewed serialMineralsReviewed mineralMedicinesReviewed activeVitaminD fluidContextReviewed pdEnergyReviewed potassiumContextReviewed".split(" ");
const detailEnum={phosphorusRule:["RU-469_3-2024-text","RU-469_3-2024-table18","KDIGO-2017","KDOQI-2020","unknown"],calciumRule:["KDOQI-2020-6.2.1","unknown"]};
export function validateUnifiedInput(input,errors,issues,observations,used){
 const issue=(code,message,fields=[])=>addProfileIssue(errors,issues,code,message,fields);
 const section=k=>{if(!obj(input?.[k])){issue("profile.section_required","Отсутствует раздел "+k);return {};}return input[k];};
 const keys=(o,allowed,label)=>{for(const k of Object.keys(o))if(!allowed.includes(k))issue("profile.unknown_field",label+": неизвестное или повторное поле "+k);};
 const validate=(o,t,e,label,path)=>{for(const k of t)if(o[k]!=null&&!tri.includes(o[k]))issue("profile.invalid_option",label+": неверное поле "+k,[path+"."+k]);for(const [k,v] of Object.entries(e))if(o[k]!=null&&!v.includes(o[k]))issue("profile.invalid_option",label+": неверное поле "+k,[path+"."+k]);};
 if(!obj(input)){issue("profile.invalid_format","Неверный формат профиля");return null;}
 keys(input,["schema","asOf","demographics","context","observations","nutrition","function","renalDetails","massHistory","massPlan","sarcopenicObesity","frailtyScreen","volumeAssessment"],"Профиль");
 if(input.schema!==SCHEMA)issue("profile.schema_mismatch","Неизвестная версия профиля");
 if(!dateOK(input.asOf))issue("profile.invalid_date","Неверная дата оценки",["asOf"]);
 const d=section("demographics"),c=section("context"),o=section("observations"),n={...section("nutrition")},u=section("function");
 const rd=input.renalDetails==null?{}:section("renalDetails");
 keys(rd,[...detailTri,...Object.keys(detailEnum)],"Дополнительная оценка ХБП");validate(rd,detailTri,detailEnum,"Дополнительная оценка ХБП","renalDetails");
 keys(d,["age","sex","pregnancy","lactation"],"Демография");validate(d,["pregnancy","lactation"],{sex:["male","female"]},"Демография","demographics");
 if(!Number.isInteger(d.age)||d.age<0||d.age>120)issue("profile.invalid_age","Неверный возраст",["demographics.age"]);
 if(d.sex==="male"&&(d.pregnancy==="yes"||d.lactation==="yes"))issue("profile.physiological_conflict","Противоречивый физиологический профиль",["demographics.sex"]);
 keys(c,[...ctxTri,...Object.keys(ctxEnum)],"Контекст");validate(c,ctxTri,ctxEnum,"Контекст","context");
 keys(n,[...nutTri,...nutNum,...nutStrings,...Object.keys(nutEnum),"historyEnd"],"Питание");validate(n,nutTri,nutEnum,"Питание","nutrition");
 for(const k of nutNum)if(n[k]!=null&&(num(n[k])===null||n[k]<0||k.startsWith("loss")&&n[k]>=100||!k.startsWith("loss")&&(!Number.isInteger(n[k])||n[k]>365)))issue("nutrition.invalid_number","Неверное число "+k,["nutrition."+k]);
 for(const k of nutStrings)if(n[k]!=null&&(typeof n[k]!=="string"||!n[k].trim()||n[k].length>300))issue("nutrition.invalid_description","Неверное описание "+k,["nutrition."+k]);
 if(n.historyEnd!=null&&(!dateOK(n.historyEnd)||!dateOK(input.asOf)||n.historyEnd>input.asOf))issue("nutrition.invalid_history_date","Неверная дата истории массы",["nutrition.historyEnd"]);
 for(const [a,b] of [["loss3to6mPct","lossWithin6mPct"],["negligibleDays","lowIntakeDays"],["lessThanHalfIntakeDays","halfIntakeDays"],["halfIntakeDays","reducedIntakeDays"],["lessThanHalfIntakeDays","reducedIntakeDays"]])if(n[a]!=null&&n[b]!=null&&n[a]>n[b])issue("nutrition.inconsistent_intervals","Несогласованные интервалы "+a+"/"+b,["nutrition."+a,"nutrition."+b]);
 // Only infer a missing nested duration from an explicitly zero enclosing
 // duration. These fields refer to the same assessed episode (contract).
 // Never replace an entered value, never derive absence from missing data.
 const derived=[];
 const inferZero=(target,parent,basis)=>{
  if(n[target]==null&&n[parent]===0){n[target]=0;derived.push({field:"nutrition."+target,value:0,from:"nutrition."+parent,basis});}
 };
 inferZero("negligibleDays","lowIntakeDays","Практически полное отсутствие питания входит в период малого питания.");
 if(["GLIM-2025","RU-615_3-2025"].includes(n.ruleSet)){
  inferZero("halfIntakeDays","reducedIntakeDays","Период питания не более половины потребности входит в период любого снижения относительно потребности.");
  inferZero("lessThanHalfIntakeDays","halfIntakeDays","Период питания менее половины потребности входит в период питания не более половины.");
 }
 keys(u,[...funTri,"chairCompletion","glimMassBasis","glimMassMode","glimMassCutoff","glimMassCutoffUnit","glimMassComparison"],"Функция");
 validate(u,funTri,{chairCompletion:["completed","not_completed","unknown"],glimMassMode:["ewgsop2","reviewed-cutoff","unknown"],glimMassCutoffUnit:["kg","kg/m2"],glimMassComparison:["lt","le"]},"Функция","function");
 if(u.glimMassCutoff!=null&&(num(u.glimMassCutoff)===null||u.glimMassCutoff<=0||u.glimMassCutoff>100))issue("nutrition.invalid_muscle_cutoff","Некорректный порог мышечной массы",["function.glimMassCutoff"]);
 if(u.glimMassMode!=="reviewed-cutoff"&&["glimMassCutoff","glimMassCutoffUnit","glimMassComparison"].some(k=>u[k]!=null))issue("nutrition.cutoff_mode_required","Укажите режим клинически проверенного порога GLIM",["function.glimMassMode"]);
 if(u.glimMassBasis!=null&&(typeof u.glimMassBasis!=="string"||!u.glimMassBasis.trim()||u.glimMassBasis.length>300))issue("nutrition.invalid_muscle_basis","Неверное основание оценки мышечной массы",["function.glimMassBasis"]);
 keys(o,profileObservationKeys(),"Измерения");
 for(const k of profileObservationKeys()){
  const s=profileObservationSpec(k),{units,min,max}=s;
  const x=o[k];if(x==null)continue;if(!obj(x)){issue("observation.invalid_format","Неверное наблюдение "+k);continue;}
  keys(x,s.fields,"Измерение "+k);
  const valueOK=num(x.value)!==null&&x.value>=min&&x.value<=max&&(k!=="sppb"||Number.isInteger(x.value)),unitOK=(Array.isArray(units)?units:[units]).includes(x.unit);
  if(!valueOK||!unitOK){
   issue("observation.invalid_value_or_unit","Неверное значение или единица "+k,[...(!valueOK?["observations."+k+".value"]:[]),...(!unitOK?["observations."+k+".unit"]:[])]);
   // Preserve potentially critical observations even outside the technical range;
   // never classify the unverified numeric value as current or clinically usable.
   if(k==="potassium"&&x.unit==="mmol/L"&&num(x.value)!==null&&(x.value>max||x.value>0&&x.value<min))observations[k]={...x,applicable:false};
   continue;
  }
  if(x.usable!=null&&!tri.includes(x.usable))issue("observation.invalid_applicability","Неверная пригодность "+k,["observations."+k+".usable"]);
  if(x.lowerRef!=null&&(num(x.lowerRef)===null||x.lowerRef<0||x.lowerRef>max))issue("observation.invalid_lower_reference","Неверный референс "+k,["observations."+k+".lowerRef"]);
  if(x.upperRef!=null&&(num(x.upperRef)===null||x.upperRef<=0||x.upperRef>max||x.lowerRef!=null&&x.upperRef<=x.lowerRef))issue("observation.invalid_upper_reference","Неверный верхний референс "+k,["observations."+k+".upperRef"]);
  const meta=compositionMetadataValid(k,x);
  if(!meta)issue("observation.invalid_composition_metadata","Уточните метод и метрику состава тела: "+k,s.fields.filter(f=>f==="method"||f==="metric"||f==="quantity").map(f=>"observations."+k+"."+f));
  const dated=dateOK(x.date)&&dateOK(input.asOf)&&x.date<=input.asOf;
  if(x.date!=null&&!dated)issue("observation.invalid_date","Недопустимая дата "+k,["observations."+k+".date"]);
  observations[k]={...x,applicable:dated&&x.usable==="yes"&&meta};
  if(observations[k].applicable)used[k]=observations[k];
 }
 return {d,c,n,u,rd,derived};
}
export {SCHEMA,tri,obj,dateOK,num};
