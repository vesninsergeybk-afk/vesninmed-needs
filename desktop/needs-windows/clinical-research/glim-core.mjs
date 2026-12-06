// Research-only GLIM 2025 evidence assessment. No prescription, no diagnosis code.
// Source: Jensen et al., JPEN 2025; doi:10.1002/jpen.2756, table 5 and diagnostic workflow.
const SOURCES={"GLIM-2025":"GLIM 2025, doi:10.1002/jpen.2756, Table 5","RU-615_3-2025":"КР РФ 2025 ID 615_3, раздел 2, таблица 3","GLIM-2026-intake":"GLIM 2025 + уточнение критерия потребления 2026, doi:10.1002/jpen.70073, таблица 3"};
const tri=["yes","no","unknown"];
const bounds={age:[18,120,true],bmi:[2,150],lossWithin6mPct:[0,100],lossBeyond6mPct:[0,100],halfIntakeDays:[0,3650,true],lessThanHalfIntakeDays:[0,3650,true],reducedIntakeDays:[0,3650,true],usualReducedDays:[0,3650,true]};
const flags=["pregnancy","bmiReliable","weightHistoryReliable","muscleMassApplicable","assimilationImpaired","inflammationCriterion","usualIntakeReviewed","usualHalfLastWeek","intentionalDietReduction","severeNutritionImpact"];
const enums={ruleSet:Object.keys(SOURCES),screening:["positive","negative","unknown"],bmiReference:["non-asian","asian","unknown"],muscleMassLow:tri,muscleMassMethod:["DXA","BIA","CT","MRI","other-validated","unknown"]};
const strings=["screeningTool","muscleMassBasis","inflammationBasis","nutritionImpactBasis"];
const missing=x=>x===undefined||x===null||x==="";
const plain=x=>x&&typeof x==="object"&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
function number(x){if(typeof x==="number")return Number.isFinite(x)?x:null;if(typeof x!=="string"||!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(x))return null;const n=Number(x.replace(",","."));return Number.isFinite(n)?n:null;}
const state=x=>x===true?"present":x===false?"absent":"unknown";
const combine=(a,b)=>a===true||b===true?true:a===false&&b===false?false:null;
export function classifyCriteria(phenotypes,etiologies){
 if(!Array.isArray(phenotypes)||phenotypes.length!==3||!Array.isArray(etiologies)||etiologies.length!==2||[...phenotypes,...etiologies].some(x=>![true,false,null].includes(x)))throw new TypeError("Expected 3 phenotypic and 2 etiologic tri-state criteria");
 if(phenotypes.includes(true)&&etiologies.includes(true))return "criteria_met";
 return [...phenotypes,...etiologies].includes(null)?"incomplete":"criteria_not_met";
}
export function reviewGLIM(input){
 const r={status:"research_only",assessment:"invalid",criteria:{},missing:[],errors:[],notes:[],source:null};
 if(!plain(input)){r.errors.push("Неверный формат профиля");return r;}
 const p={};for(const k of Object.keys(input))if(!Object.hasOwn(bounds,k)&&!flags.includes(k)&&!Object.hasOwn(enums,k)&&!strings.includes(k))r.errors.push("Неизвестный параметр: "+k);
 for(const [k,[lo,hi,integer]] of Object.entries(bounds)){const v=input[k];if(missing(v)){p[k]=null;continue;}const n=number(v);if(n===null||n<lo||n>hi||integer&&!Number.isInteger(n)||k.startsWith("loss")&&n===100)r.errors.push("Недопустимое значение "+k);else p[k]=n;}
 for(const [k,allowed] of [...flags.map(k=>[k,tri]),...Object.entries(enums)]){const v=input[k];if(missing(v))p[k]="unknown";else if(!allowed.includes(v))r.errors.push("Недопустимое значение "+k);else p[k]=v;}
 for(const k of strings){const v=input[k];if(missing(v))p[k]=null;else if(typeof v!=="string"||!v.trim()||v.length>300)r.errors.push("Недопустимое описание "+k);else p[k]=v.trim();}
 if(p.halfIntakeDays!=null&&p.reducedIntakeDays!=null&&p.halfIntakeDays>p.reducedIntakeDays)r.errors.push("Длительность питания не более половины потребности превышает длительность любого снижения питания.");
 if(p.lessThanHalfIntakeDays!==null&&p.halfIntakeDays!==null&&p.lessThanHalfIntakeDays>p.halfIntakeDays)r.errors.push("Длительность потребления менее половины не может превышать длительность потребления половины или менее.");
 if(p.lessThanHalfIntakeDays!==null&&p.reducedIntakeDays!==null&&p.lessThanHalfIntakeDays>p.reducedIntakeDays)r.errors.push("Длительности снижения питания противоречат друг другу.");
 if(r.errors.length)return r;
 if(!Object.hasOwn(SOURCES,p.ruleSet)){r.assessment="method_required";r.notes.push("Выберите конкретную редакцию критериев.");return r;}
 r.source=SOURCES[p.ruleSet];
 if(p.ruleSet==="RU-615_3-2025"&&p.age!==null&&p.age<60){r.assessment="unsupported";r.notes.push("Российские КР 615_3 предназначены для пожилых пациентов; выберите применимый взрослый алгоритм.");return r;}
 if(p.age===null||p.pregnancy!=="no"){r.assessment="unsupported";r.notes.push("Пилот ограничен взрослыми вне беременности.");return r;}
 // Weight loss inputs represent NONVOLITIONAL loss only, for clinically assessed intervals.
 // No absent criterion is inferred from an unassessed historical interval.
 const loss=p.weightHistoryReliable==="yes"?combine(p.lossWithin6mPct===null?null:p.lossWithin6mPct>5,p.lossBeyond6mPct===null?null:p.lossBeyond6mPct>10):null;
 const bmiThreshold=p.bmiReference==="non-asian"?(p.age>=70?22:20):p.bmiReference==="asian"?(p.age>=70?20:18.5):null;
 const bmi=p.bmiReliable==="yes"&&bmiThreshold!==null&&p.bmi!==null?p.bmi<bmiThreshold:null;
 // A clinician-confirmed valid body-composition result is needed. Grip is not muscle mass.
 const muscle=p.muscleMassApplicable==="yes"&&p.muscleMassMethod!=="unknown"&&p.muscleMassBasis&&p.muscleMassLow!=="unknown"?p.muscleMassLow==="yes":null;
 // Durations describe the same ongoing/recent clinically relevant intake episode.
 let reduced;
 if(p.ruleSet==="GLIM-2026-intake"){
  // This method compares with usual intake, not estimated energy requirements.
  // Source table/abstract say >2 weeks; discussion says at least two weeks.
  // At exactly 14 days do not settle the disagreement automatically.
  let week=null,long=null;
  if(p.usualIntakeReviewed==="yes"&&p.intentionalDietReduction==="no"){
   week=p.usualHalfLastWeek==="unknown"?null:p.usualHalfLastWeek==="yes";
   long=p.usualReducedDays===null||p.usualReducedDays===14?null:p.usualReducedDays>14;
   if(p.usualReducedDays===14)r.notes.push("Ровно 14 дней: в таблице 3 и обсуждении источника 2026 расходятся формулировки порога. Требуется клиническая оценка.");
  }else if(p.usualIntakeReviewed==="yes"&&p.intentionalDietReduction==="yes"){
   week=false;long=false;r.notes.push("Намеренное уменьшение рациона с целью снижения массы само по себе не считается этиологическим критерием.");
  }
  const impact=p.severeNutritionImpact!=="unknown"&&p.nutritionImpactBasis?p.severeNutritionImpact==="yes":null;
  reduced=combine(combine(week,long),impact);
 }else{
  // RU table 3 uses <50%, GLIM 2025 uses <=50% of energy requirements.
  const days=p.ruleSet==="RU-615_3-2025"?p.lessThanHalfIntakeDays:p.halfIntakeDays;
  let half=days===null?null:days>7;
  if(p.ruleSet==="GLIM-2025"&&p.lessThanHalfIntakeDays!==null&&p.lessThanHalfIntakeDays>7)half=true;
  if(p.ruleSet==="RU-615_3-2025"&&p.halfIntakeDays!==null&&p.halfIntakeDays<=7&&days===null)half=false;
  reduced=combine(combine(half,p.reducedIntakeDays===null?null:p.reducedIntakeDays>14),p.assimilationImpaired==="unknown"?null:p.assimilationImpaired==="yes");
 }
 const inflammation=p.inflammationCriterion!=="unknown"&&p.inflammationBasis?p.inflammationCriterion==="yes":null;
 const values={weightLoss:loss,lowBMI:bmi,lowMuscleMass:muscle,reducedIntakeOrAssimilation:reduced,inflammation};
 for(const [k,v] of Object.entries(values)){r.criteria[k]=state(v);if(v===null)r.missing.push(k);}
 const candidate=classifyCriteria([loss,bmi,muscle],[reduced,inflammation]);r.evidence=candidate;
 // GLIM 2025 Table 4 / RU 615_3 Table 1. Grade only in the presence
 // of a diagnostic pair. Muscle mass alone has no consensus severity cutoffs.
 // A moderate phenotype supports at least moderate severity; do not imply
 // severe disease is excluded by incomplete or ungraded phenotypes.
 const grading={status:candidate==="criteria_met"?"ungraded":"not_applicable",weight:null,bmi:null,source:p.ruleSet==="RU-615_3-2025"?"КР 615_3, таблица 1":"GLIM 2025, doi:10.1002/jpen.2756, таблица 4",diagnosticWorkflowConfirmed:p.screening==="positive"&&!!p.screeningTool,limitations:[]};
 if(candidate==="criteria_met"){
  if(loss===true){
   const severe=p.lossWithin6mPct!==null&&p.lossWithin6mPct>10||p.lossBeyond6mPct!==null&&p.lossBeyond6mPct>20;
   grading.weight=severe?"severe":"moderate";
  }
  if(bmi===true&&p.bmiReference==="non-asian")grading.bmi=p.bmi<(p.age>=70?20:18.5)?"severe":"moderate";
  if(bmi===true&&p.bmiReference==="asian")grading.limitations.push("Для азиатской референсной группы единый порог тяжести по ИМТ не установлен в таблице 4 GLIM 2025.");
  if(muscle===true)grading.limitations.push("Снижение мышечной массы подтверждает фенотипический критерий, но единых границ умеренной и тяжёлой степени по нему нет.");
  if([grading.weight,grading.bmi].includes("severe"))grading.status="severe_supported";
  else if([grading.weight,grading.bmi].includes("moderate"))grading.status="moderate_supported";
  if(grading.status==="moderate_supported"&&(loss===null||p.lossWithin6mPct===null||p.lossBeyond6mPct===null||bmi===null||muscle!==false||p.bmiReference==="asian"))grading.limitations.push("Умеренная степень подтверждается доступными критериями; более тяжёлая степень не исключена.");
  if(!grading.diagnosticWorkflowConfirmed)grading.limitations.push("Результат предварительный: необходимо завершить диагностический этап.");
 }
 r.severity=grading;
 if(!p.screeningTool||p.screening==="unknown"){r.assessment="screening_required";r.notes.push("Укажите применимый валидированный инструмент и результат скрининга; обнаруженные критерии сохраняются.");}
 else if(p.screening==="negative"){r.assessment=candidate==="criteria_met"?"screening_conflict":"screening_negative";r.notes.push("Отрицательный скрининг не равен исключению диагноза GLIM. При подозрении или выявленных критериях нужна повторная оценка.");}
 else{r.assessment=candidate;if(candidate==="criteria_met")r.notes.push("Есть фенотипический и этиологический критерии. Врач оценивает диагноз, причину, тяжесть и план питания.");if(candidate==="incomplete")r.notes.push("Для исключения недостаточности питания необходимо оценить все пять критериев.");}
 return r;
}
