import {evaluateNICECriteria} from './refeeding-core.mjs';
import {profileObservationSpec} from './profile-schema.mjs';
import {flatRenalNutrientKeys} from './nutrient-results.mjs';
// Research-only; candidates, not prescriptions. Not included in the Windows release.
const sources=Object.freeze({
 ruCKD:"КР Минздрава РФ «Хроническая болезнь почек», 2024, ID 469_3, разд. 3.2, табл. 12 и 18",
 kdigo:"KDIGO 2024, 3.3.1.1, PP 3.3.1.3–5; 3.3.2.1",
 kdigoDM:"KDIGO 2022 Diabetes in CKD, 3.1.1, PP 3.1.2, 3.1.2",
 kdoqi:"KDOQI 2020, 3.0.3–4, 3.1.1 (AJKD S20)",
 nice:"NICE CG32, 1.3.1–2, 1.4.5–8, Box 1",
 niddk:"NIDDK, CKD-EPI 2021 eGFRcr / eGFRcr-cys, CKD-EPI cystatin C 2012",
 albumin:"ASPEN 2021, doi:10.1002/ncp.10588"
});
const yesNo=["yes","no"];
// Shared technical observation bounds/units; flat-only cross-field checks remain below.
const measurementRange=k=>{const {min,max}=profileObservationSpec(k);return [min,max];};
const measurementUnits=k=>{const {units}=profileObservationSpec(k);return Array.isArray(units)?units:[units];};
const enums={sex:["male","female"],pregnancy:yesNo,lactation:yesNo,ckd:["confirmed","suspected","no"],modality:["none","hd","pd","transplant"],stage:["G1","G2","G3a","G3b","G4","G5","G5D"],stable:yesNo,aki:yesNo,pew:yesNo,catabolic:yesNo,frailty:yesNo,sarcopenia:yesNo,otherConflict:yesNo,edema:yesNo,diabetes:yesNo,weightBasis:["actual","dry","recommended"],expectedLowIntake:yesNo,lowElectrolytes:yesNo,refeedingHistory:yesNo,kidneyEstimateReliable:yesNo,creatinineUnit:measurementUnits("creatinine"),cystatinUnit:measurementUnits("cystatin"),egfrMethod:["2021-cr","2021-cr-cys","2012-cys","ru-2009"],acrUnit:measurementUnits("acr"),potassiumUnit:measurementUnits("potassium"),ecgChanges:yesNo,saltWasting:yesNo,labsCurrent:yesNo,serumAlbuminUnit:measurementUnits("serumAlbumin")};
const numeric={age:[0,120,true],weight:measurementRange("actualMass"),height:measurementRange("height"),referenceMass:measurementRange("clinicianMass"),lossPct:[0,100],lowIntakeDays:[0,365,true],creatinine:measurementRange("creatinine"),cystatin:measurementRange("cystatin"),reportedEgfr:measurementRange("reportedEgfr"),potassium:measurementRange("potassium"),acr:measurementRange("acr"),serumAlbumin:measurementRange("serumAlbumin"),albuminLowerRef:[1,100]};
const missing=x=>x===undefined||x===null||x===""||x==="unknown";
function number(x){if(typeof x==="number")return Number.isFinite(x)?x:null;if(typeof x!=="string"||! /^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(x))return null;const n=Number(x.replace(",","."));return Number.isFinite(n)?n:null}
function parse(input){if(!input||typeof input!=="object"||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input)))return {errors:["Неверный формат профиля"],p:{}};const p={},errors=[];for(const [k,v] of Object.entries(input)){if(!Object.hasOwn(enums,k)&&!Object.hasOwn(numeric,k)){errors.push("Неизвестный параметр: "+k);continue}if(missing(v)){p[k]=null;continue}if(Object.hasOwn(enums,k)){if(!enums[k].includes(v))errors.push("Недопустимое значение "+k);else p[k]=v;}else{const n=number(v),[lo,hi,integer]=numeric[k];if(n===null||n<lo||n>hi||integer&&!Number.isInteger(n))errors.push("Недопустимое число "+k);else p[k]=n;}}
for(const [value,unit] of [["creatinine","creatinineUnit"],["cystatin","cystatinUnit"],["acr","acrUnit"],["potassium","potassiumUnit"],["serumAlbumin","serumAlbuminUnit"]])if(!missing(p[value])&&missing(p[unit]))errors.push("Укажите единицу: "+value);
if(p.creatinine!=null&&((p.creatinineUnit==="mg/dL"&&p.creatinine>100)||(p.creatinineUnit==="umol/L"&&p.creatinine<1)))errors.push("Креатинин вне технического диапазона выбранной единицы; перепроверьте исходные данные");
if(p.lossPct===100)errors.push("Потеря 100% массы невозможна для текущего профиля");
return {p,errors};}
function egfr2021(age,sex,creatinine,unit,cystatin=null){if(!Number.isInteger(age)||age<18||age>120||!["male","female"].includes(sex)||!["umol/L","mg/dL"].includes(unit)||!Number.isFinite(creatinine)||creatinine<=0||(cystatin!==null&&(!Number.isFinite(cystatin)||cystatin<=0)))return null;const f=sex==="female",x=creatinine/(unit==="umol/L"?88.4:1)/(f?.7:.9);if(cystatin!==null){const y=cystatin/.8;return 135*Math.min(x,1)**(f?-.219:-.144)*Math.max(x,1)**-.544*Math.min(y,1)**-.323*Math.max(y,1)**-.778*.9961**age*(f?.963:1)}return 142*Math.min(x,1)**(f?-.241:-.302)*Math.max(x,1)**-1.2*.9938**age*(f?1.012:1)}
function egfrCys2012(age,sex,cys){if(!Number.isInteger(age)||age<18||age>120||!["male","female"].includes(sex)||!Number.isFinite(cys)||cys<=0)return null;const y=cys/.8;return 133*Math.min(y,1)**-.499*Math.max(y,1)**-1.328*.996**age*(sex==="female"?.932:1)}
// Literal Russian 2024 Appendix G item 7; distinct from the 2021 equations.
// Only the specifically described reference population, when clinically confirmed.
function egfrRU2009(age,sex,creatinine,unit){
 if(!Number.isInteger(age)||age<18||age>120||!["male","female"].includes(sex)||!["umol/L","mg/dL"].includes(unit)||!Number.isFinite(creatinine)||creatinine<=0)return null;
 const f=sex==="female",umol=unit==="umol/L"?creatinine:creatinine*88.4,x=umol/88.4/(f?0.7:0.9);
 return (f?144:141)*0.993**age*x**(umol<=(f?62:80)+1e-10?(f?-.328:-.412):-1.210);
}
function category(g){return !Number.isFinite(g)||g<0?null:g>=90?"G1":g>=60?"G2":g>=45?"G3a":g>=30?"G3b":g>=15?"G4":"G5"}
function acrClass(value,unit){if(!Number.isFinite(value)||value<0||!["mg/g","mg/mmol"].includes(unit))return null;const [a,b,c]=unit==="mg/g"?[30,300,2200]:[3,30,220];return value<a?"A1":value<=b?"A2":value<=c?"A3":"A4"}
function acrClassKDIGO(value,unit){
 if(!Number.isFinite(value)||value<0||!["mg/g","mg/mmol"].includes(unit))return null;
 const [lo,hi]=unit==="mg/g"?[30,300]:[3,30];
 return value<lo?"A1":value<=hi?"A2":"A3";
}
// Compatibility adapter for the historical flat profile. No NICE threshold
// is defined here. The unified path supplies its already assessed evidence.
function legacyRiskView(evidence,risk=null){
 if(!evidence)return {risk:"uncertain",malnutrition:"uncertain",major:[],minor:[],source:sources.nice,staged:null};
 const status=risk===null?(evidence.highRisk?"high":evidence.possibleHighRisk?"uncertain":"not_high"):risk==="high"?"high":risk==="not_met"?"not_high":"uncertain";
 // Historical property name: includes indications for support, not a diagnosis.
 const mal=evidence.supportIndication;
 return {risk:status,malnutrition:mal==="present"?"positive":mal==="absent"?"negative":"uncertain",major:evidence.major.map(x=>x[1]),minor:evidence.minor.map(x=>x[1]),source:sources.nice,staged:evidence.staged,clinicalMalnutrition:evidence.malnutrition,supportRisk:evidence.supportRisk};
}
function riskReview(p,bmi){
 const yn=x=>missing(x)?null:x==="yes";
 const e=evaluateNICECriteria({bmi:bmi??null,lossPct:p.lossPct??null,lowIntakeDays:p.lowIntakeDays??null,lowElectrolytes:yn(p.lowElectrolytes),alcoholOrDrugs:yn(p.refeedingHistory),expectedLowIntake:yn(p.expectedLowIntake),poorAbsorptionOrCatabolism:false});
 return legacyRiskView(e);
}
// Single source of coefficients for candidate calculations and conditional
// references in reconciliation. Stage/source matching alone is not clinical approval.
export function renalMacroRules({stage,modality,diabetes,source}){
 if(!["none","hd","pd"].includes(modality))return {};
 const dial=["hd","pd"].includes(modality);
 if(dial?stage!=="G5D":!["G1","G2","G3a","G3b","G4","G5"].includes(stage))return {};
 const rule=(id,reference,condition,reason,coefficient,targetUnit)=>({id,reference,condition,reason,coefficient,targetUnit});
 if(source==="KDIGO-2022-DM"&&diabetes==="yes"&&["G1","G2","G3a","G3b","G4","G5","G5D"].includes(stage)){
  return {protein:rule(dial?"kdigo2022.dm.dialysis_protein":"kdigo2022.dm.protein",{min:dial?1:0.8,max:dial?1.2:0.8,unit:"г/кг/сут",source:sources.kdigoDM},"ХБП с диабетом; учитывать вид лечения, нутритивное состояние и пригодность расчётной массы.","Условный белковый ориентир для стабильного пациента с диабетом и ХБП. Не определяет потребность в энергии, углеводах или дозу сахароснижающей терапии.",dial?"1,0–1,2 г/кг/сут":"0,8 г/кг/сут","г/сут")};
 }
 if(!dial&&source==="KDIGO-2024"&&["G3a","G3b","G4","G5"].includes(stage)){
  return {protein:rule("kdigo2024.3.3.1.1",{min:0.8,max:0.8,unit:"г/кг/сут",source:sources.kdigo},"Взрослые с ХБП G3–G5 без диализа; при астении, саркопении или метаболической нестабильности требуется отдельное решение.","Ориентир KDIGO 3.3.1.1; не назначение","0,8 г/кг/сут","г/сут")};
 }
 if(!dial&&source==="RU-469_3-2024"&&["G3b","G4","G5"].includes(stage)){
  const condition="ХБП С3б–С5 без проявлений БЭН и тяжёлых гиперкатаболических состояний; необходим контроль достаточности питания.";
  return {
   protein:rule("ru469_3.3.2.protein",{max:0.8,maxExclusive:true,unit:"г/кг/сут",source:sources.ruCKD},condition,"Верхняя граница по российским КР, не назначение минимально возможного количества. Нижняя граница не задана.","<0,8 г/кг/сут","г/сут"),
   energy:rule("ru469_3.3.2.energy",{min:30,max:35,unit:"ккал/кг/сут",source:sources.ruCKD},condition,"Диапазон для стабильного недиализного пациента без БЭН и гиперкатаболизма; окончательный выбор по состоянию и динамике.","30–35 ккал/кг/сут","ккал/сут")
  };
 }
 if(dial&&source==="KDOQI-2020"){
  const condition="Метаболически стабильный взрослый на поддерживающем ГД или ПД; индивидуальная оценка массы и нутритивного статуса.";
  return {
   protein:rule("kdoqi2020.3.0.3_4",{min:1,max:1.2,unit:"г/кг/сут",source:sources.kdoqi},condition,"Ориентир международного KDOQI для стабильного поддерживающего гемодиализа/ПД. Не российская норма; не применять при нестабильности.","1,0–1,2 г/кг/сут","г/сут"),
   energy:rule("kdoqi2020.3.1.1",{min:25,max:35,unit:"ккал/кг/сут",source:sources.kdoqi},condition,modality==="pd"?"Общая энергия, включая всосавшуюся глюкозу диализата; пероральная доля отдельно не вычислена.":"Общая энергетическая потребность; выбор внутри диапазона индивидуален.","25–35 ккал/кг/сут","ккал/сут")
  };
 }
 return {};
}
function clinicalReview(input, {allowCalculatedEgfr=true,ru2009Applicable=false,renalSource=null,electrolyteSource=null,acrSource="RU-469_3-2024",massByNutrient=null,assessedNutrition=null,assessedBmi=undefined}={}){
const {p,errors}=parse(input);
const result={version:"research-0.1",errors,egfr:null,category:null,acrCategory:null,risk:null,bmi:null,measurements:{},notes:[],perKg:{},nutrients:{}};
const n=result.nutrients,add=(key,status,reason,extra={})=>n[key]={status,reason,...extra}, all=(status,reason,extra={})=>flatRenalNutrientKeys().forEach(k=>add(k,status,reason,extra));
if(errors.length){all("blocked","Исправьте некорректные данные");if(p.labsCurrent==="yes"&&p.potassiumUnit==="mmol/L"&&p.potassium!=null&&(p.potassium>=6||p.potassium>5.5&&p.ecgChanges==="yes")){add("potassium","urgent","Введённый калий требует немедленной клинической оценки независимо от ошибки в другом поле.",{source:sources.ruCKD});}return result}
const d=["hd","pd"].includes(p.modality),adult=p.age!=null&&p.age>=18&&["male","female"].includes(p.sex);
const pregnancyPossible=p.pregnancy!=="no"&&p.sex==="female",lactationPossible=p.lactation!=="no"&&p.sex==="female";
if(p.sex==="male"&&(p.pregnancy==="yes"||p.lactation==="yes")){result.errors.push("Противоречивый физиологический профиль");all("blocked","Исправьте профиль");if(p.labsCurrent==="yes"&&p.potassiumUnit==="mmol/L"&&p.potassium!=null&&(p.potassium>=6||p.potassium>5.5&&p.ecgChanges==="yes"))add("potassium","urgent","Введённый калий требует немедленной клинической оценки независимо от противоречия в другом поле.",{source:sources.ruCKD});return result}
if(allowCalculatedEgfr===true&&adult&&!pregnancyPossible&&p.aki==="no"&&p.labsCurrent==="yes"&&p.modality==="none"&&p.kidneyEstimateReliable==="yes"){
if(p.egfrMethod==="ru-2009"&&ru2009Applicable===true&&p.creatinine!=null)result.egfr=egfrRU2009(p.age,p.sex,p.creatinine,p.creatinineUnit);
if(p.egfrMethod==="2021-cr"&&p.creatinine!=null)result.egfr=egfr2021(p.age,p.sex,p.creatinine,p.creatinineUnit);
if(p.egfrMethod==="2021-cr-cys"&&p.creatinine!=null&&p.cystatin!=null)result.egfr=egfr2021(p.age,p.sex,p.creatinine,p.creatinineUnit,p.cystatin);
if(p.egfrMethod==="2012-cys"&&p.cystatin!=null)result.egfr=egfrCys2012(p.age,p.sex,p.cystatin);
if(result.egfr!==null)result.notes.push("Расчётная СКФ: "+p.egfrMethod+", "+(p.egfrMethod==="ru-2009"?sources.ruCKD+", приложение Г, п. 7":sources.niddk)+". Не диагноз ХБП.");
}
if(p.reportedEgfr!=null&&adult&&!pregnancyPossible&&p.aki==="no"&&p.labsCurrent==="yes"&&p.modality==="none"&&p.kidneyEstimateReliable==="yes"){result.measurements.reportedEgfr=p.reportedEgfr;result.notes.push("СКФ из лаборатории введена отдельно; формула лаборатории не устанавливается программой.")}
result.category=category(result.egfr??result.measurements.reportedEgfr);
if(p.acr!=null&&p.labsCurrent==="yes"){
 result.acrCategory=acrSource==="RU-469_3-2024"?acrClass(p.acr,p.acrUnit):acrSource==="KDIGO-2024"?acrClassKDIGO(p.acr,p.acrUnit):null;
 if(result.acrCategory!==null)result.notes.push("Категория ACR: "+acrSource+". Пороги применены в исходной единице. Одно измерение не подтверждает хроническое заболевание.");
 else result.notes.push("Для классификации ACR выберите конкретную методику.");
}
if(p.serumAlbumin!=null){result.measurements.serumAlbumin=p.serumAlbumin;result.notes.push("Сывороточный альбумин не равен альбуминурии и не является самостоятельным показателем потребности в белке. "+sources.albumin);}
if(adult&&!pregnancyPossible&&p.weight!=null&&p.height!=null&&p.edema==="no")result.bmi=p.weight/(p.height/100)**2;
if(adult&&!pregnancyPossible){
 const bmi=assessedBmi!==undefined?assessedBmi:result.bmi??(p.weightBasis==="dry"&&p.referenceMass!=null&&p.height!=null?p.referenceMass/(p.height/100)**2:null);
 if(assessedBmi!==undefined)result.bmi=assessedBmi;
 const rr=assessedNutrition===null?riskReview(p,bmi):legacyRiskView(assessedNutrition.evidence,assessedNutrition.risk);
 result.risk=rr.risk;result.malnutrition=rr.malnutrition;result.riskDetails=rr;
}
const K=p.labsCurrent==="yes"?p.potassium:null;
const urgent=K!=null&&(K>=6||(K>5.5&&p.ecgChanges==="yes"));
if(urgent){all("blocked","Сначала неотложная оценка гиперкалиемии");add("potassium","urgent","Калий требует срочной клинической оценки, а не только изменения рациона. Порог ≥6,0 выбран консервативно; КР: >6,0 или >5,5 с ЭКГ-изменениями.",{source:sources.ruCKD});return result;}
if(K!=null&&K>5.5&&p.ecgChanges!=="no"){all("blocked","Уточните неотложный контекст гиперкалиемии и ЭКГ; пока обычные цели не рассчитываются.");add("potassium","review","Требуется клиническая оценка срочности",{source:sources.ruCKD});return result;}
if(!adult||pregnancyPossible||lactationPossible||p.aki==="yes"||p.stable==="no"){all("blocked","Возраст/беременность/лактация/острое или нестабильное состояние не входят в область пилота");return result}
if(p.modality==="transplant"){all("review","Трансплантация: требуется отдельный сценарий с учётом срока и иммуносупрессии");return result}
if(p.ckd!=="confirmed"||missing(p.stage)||missing(p.modality)||p.labsCurrent!=="yes"||p.stable!=="yes"||p.aki!=="no"){all("missing","Нужны подтверждённая ХБП, стадия, вид лечения, клиническая стабильность и актуальность оценки");return result}
if((d&&p.stage!=="G5D")||(!d&&p.stage==="G5D")||(result.category&&result.category!==p.stage)||(result.egfr!==null&&result.measurements.reportedEgfr!=null&&category(result.egfr)!==category(result.measurements.reportedEgfr))){all("conflict","Введённая стадия противоречит данным функции почек или виду лечения; требуется уточнение",{reasonCode:"renal.stage_conflict"});return result}
if(result.risk==="high"||result.riskDetails?.staged===true||p.expectedLowIntake==="yes"){all("blocked","Риск возобновления питания: обычная полная цель не является стартом питания. "+sources.nice);return result}
// This marks the shared renal scope only, not nutritional eligibility.
// The unified profile also enforces its stronger safety/validation gates.
result.renalScopeEstablished=true;
const selectedElectrolytes=electrolyteSource??"RU-469_3-2024";
const sodiumRule=selectedElectrolytes==="RU-469_3-2024"?{max:2.4,maxExclusive:true,unit:"г натрия/сут",source:sources.ruCKD,reason:"Российская таблица 18: верхняя граница натрия, не массы соли."}:selectedElectrolytes==="KDIGO-2024"&&!d?{max:2,maxExclusive:true,unit:"г натрия/сут",source:sources.kdigo,reason:"KDIGO 3.3.2.1: верхняя граница натрия, не массы соли."}:selectedElectrolytes==="KDIGO-2022-DM"&&p.diabetes==="yes"?{max:2,maxExclusive:true,unit:"г натрия/сут",source:sources.kdigoDM,reason:"KDIGO 2022 Diabetes in CKD, 3.1.2: верхняя граница натрия, не массы соли."}:null;
const potassiumRule=selectedElectrolytes==="RU-469_3-2024"&&K!=null&&K>5&&["G3a","G3b","G4","G5","G5D"].includes(p.stage)?{min:2,max:3,unit:"г/сут",source:sources.ruCKD,reason:"Основной текст КР: при K>5,0; в примечании таблицы 18 указано >5,5. Использован текст рекомендации; необходима оценка причин и мониторинг."}:null;
const addSodium=()=>{
 if(p.saltWasting==="no"&&p.edema==="no"&&sodiumRule){
  const {reason,...bounds}=sodiumRule;add("sodium","candidate",reason,bounds);
 }
};
const albuminConcern=p.serumAlbumin!=null&&(p.albuminLowerRef==null||p.serumAlbumin<p.albuminLowerRef);
// A volume or albumin concern warrants clinical review, not automatic
// dietary restriction. References require established stage and exclusion
// of competing general safety/nutrition conditions.
const contextualElectrolytes=()=>{
 if(!(p.edema==="yes"||albuminConcern))return;
 if(!(d||result.category===p.stage&&p.kidneyEstimateReliable==="yes")||result.risk!=="not_high"||result.malnutrition!=="negative"||!["pew","catabolic","otherConflict","frailty","sarcopenia"].every(k=>p[k]==="no")||!yesNo.includes(p.edema)||!yesNo.includes(p.diabetes))return;
 const conditions=[...(p.edema==="yes"?["отёки и водный баланс"]:[]),...(albuminConcern?["причину отклонения альбумина"]:[])].join("; ");
 for(const [key,rule] of [["sodium",p.saltWasting==="no"&&["G3a","G3b","G4","G5","G5D"].includes(p.stage)?sodiumRule:null],["potassium",potassiumRule]]){
  if(!rule)continue;
  const {reason,...bounds}=rule;
  add(key,"review","Уточните "+conditions+". "+(key==="sodium"?"Согласуйте натрий с волемией и потерями соли.":"Оцените причины гиперкалиемии, лечение и динамику калия.")+" "+reason+" Справочное значение не является индивидуальной целью.",{reasonCode:"renal.electrolyte_reconciliation",sourceReference:{kind:"clinical_rule",...bounds}});
 }
};
if(p.edema==="yes"&&p.weightBasis!=="dry"){all("blocked","При отёках нужна установленная специалистом сухая масса; текущую массу не использовать");contextualElectrolytes();return result}
if(["pew","catabolic","frailty","sarcopenia","otherConflict"].some(k=>p[k]==="yes")||result.malnutrition==="positive"){
 all("conflict","Недостаточность питания, гиперкатаболизм, старческая астения, саркопения или другая конфликтующая патология: требуется совместное решение");
 // Isolated diagnosed muscle/frailty condition does not negate a separately
 // applicable sodium orientation. No restoration with uncertain nutrition,
 // PEW, abnormal albumin, volume concerns or other conflicting conditions.
 if((p.frailty==="yes"||p.sarcopenia==="yes")&&["pew","catabolic","otherConflict"].every(k=>p[k]==="no")&&["frailty","sarcopenia","diabetes"].every(k=>yesNo.includes(p[k]))&&result.risk==="not_high"&&result.malnutrition==="negative"&&(p.serumAlbumin==null||p.albuminLowerRef!=null&&p.serumAlbumin>=p.albuminLowerRef)){
  addSodium();
  if(n.sodium.status==="candidate")n.sodium.reason+=" Белковая и энергетическая цели требуют отдельного согласования; не ухудшать достаточность питания.";
 }
 return result;
}
if(result.risk==="uncertain"||result.malnutrition==="uncertain"||["pew","catabolic","frailty","sarcopenia","otherConflict","edema","diabetes"].some(k=>!yesNo.includes(p[k]))){
 all("missing","Уточните риск питания и клинические ограничения");
 // An unresolved frailty/sarcopenia diagnosis alone does not determine a
 // sodium limit; retain uncertainty and the existing sodium safety criteria.
 if(result.risk==="not_high"&&result.malnutrition==="negative"&&["pew","catabolic","otherConflict","edema"].every(k=>p[k]==="no")&&yesNo.includes(p.diabetes)&&(p.serumAlbumin==null||p.albuminLowerRef!=null&&p.serumAlbumin>=p.albuminLowerRef)){
  addSodium();
  if(n.sodium.status==="candidate")n.sodium.reason+=" Мышечный и гериатрический статус пока не уточнён; ограничение не должно ухудшать питание.";
 }
 return result;
}
if(albuminConcern){all("review","Уточните референс лаборатории и причины снижения альбумина; низкое значение не доказывает БЭН");contextualElectrolytes();return result}
const m=p.referenceMass, massMissing=m==null||missing(p.weightBasis)||d&&p.weightBasis!=="dry";
if(!massMissing&&p.weightBasis==="actual"&&(p.weight==null||m!==p.weight)){all("conflict","Фактическая и расчётная массы расходятся");return result}
if(massByNutrient===null&&result.bmi!==null&&result.bmi>=40){all("review","Тяжёлое ожирение: способ выбора массы требует отдельного методического решения; граница пилота, не клинический запрет");return result}
all("review","Отдельная индивидуальная цель по этому показателю не обоснована в пилоте",{reasonCode:"rule.not_implemented"});
// Independent, validated calculation bases supplied by the unified profile.
// A missing/invalid one is not replaced by the other nutrient or actual weight.
const massFor=k=>{
 // Legacy callers still require a shared mass. The unified profile passes
 // separately validated bases; do not make them depend on that legacy field.
 if(massByNutrient===null)return massMissing?null:m;
 if(d&&massMissing)return null;
 const x=massByNutrient[k];
 return Number.isFinite(x)&&x>=10&&x<=400?x:null;
};
const pm=massFor("protein"),em=massFor("energy");
const selected=renalSource??(d?"KDOQI-2020":"RU-469_3-2024");
const rules=renalMacroRules({stage:p.stage,modality:p.modality,diabetes:p.diabetes,source:selected});
for(const [key,rule] of Object.entries(rules)){
 const {reference,reason,coefficient,targetUnit}=rule;
 result.perKg[key]={status:"reference",...reference};
 const mass=key==="protein"?pm:em;
 if(mass!==null){
  const {min,max,maxExclusive,source}=reference;
  add(key,"candidate",reason,{...(min!=null?{min:mass*min}:{}),...(max!=null?{max:mass*max}:{}),...(maxExclusive?{maxExclusive:true}:{}),unit:targetUnit,source,mass,coefficient});
 }
}
if(!Object.keys(rules).length&&p.stage==="G3a"){add("protein","review","KDIGO 2024: ориентир 0,8 г/кг для G3–G5; российское правило <0,8 относится к G3b–G5. С3а требует отдельного согласования источника.",{source:sources.kdigo})}
if(pm===null&&(result.perKg.protein||renalSource===null))add("protein","missing","Нужна подтверждённая расчётная масса; при диализе — сухая основа",{reasonCode:"mass.required"});
if(em===null&&(result.perKg.energy||renalSource===null))add("energy","missing","Нужна подтверждённая расчётная масса; при диализе — сухая основа",{reasonCode:"mass.required"});
addSodium();
if(K==null)add("potassium","missing","Нет актуального калия; не назначать ограничение по одной стадии.",{reasonCode:"renal.potassium_required",reviewObservation:"potassium"});
else if(potassiumRule){
 if(K>5.5&&p.ecgChanges!=="no")add("potassium","review","Уточните ЭКГ и клиническую срочность, не заменять лечение диетой.");
 else{const {reason,...bounds}=potassiumRule;add("potassium","candidate",reason,bounds);}
}else if(K<4)add("potassium","review","Низкий калий: не использовать ограничение без оценки причины.");
else if(d)add("potassium","review","КР С5Д: <3 г/сут, но индивидуальная переносимость и риск гипокалиемии требуют оценки; числовая цель в пилоте не назначается.",{source:sources.ruCKD});
contextualElectrolytes();
return result;
}

export {clinicalReview,egfr2021,egfrCys2012,egfrRU2009,category,acrClass,acrClassKDIGO,riskReview,sources};
