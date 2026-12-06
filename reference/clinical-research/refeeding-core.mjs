// Research-only assessment; not a prescription or a diagnosis.
const tri=["yes","no","unknown"];
const num=(x)=>typeof x==="number"&&Number.isFinite(x)?x:typeof x==="string"&&/^[0-9]+(?:[.,][0-9]+)?$/.test(x.trim())?Number(x.trim().replace(",",".")):null;
const missing=x=>x===undefined||x===null||x==="";
// Single NICE threshold implementation. Inputs are normalized evidence,
// not a patient-facing API. null represents an unresolved predicate.
export function evaluateNICECriteria({bmi=null,lossPct=null,lossLowerBoundPct=null,lowIntakeDays=null,lowElectrolytes=null,alcoholOrDrugs=null,expectedLowIntake=null,poorAbsorptionOrCatabolism=null}={}){
 const greater=(x,t)=>x===null?null:x>t,less=(x,t)=>x===null?null:x<t;
 const lossGreater=t=>lossPct!==null?lossPct>t:lossLowerBoundPct!==null&&lossLowerBoundPct>t?true:null;
 const and=(a,b)=>a===false||b===false?false:a===true&&b===true?true:null;
 const triStatus=v=>v.includes(true)?"present":v.includes(null)?"unknown":"absent";
 const major=[["bmi_lt16",less(bmi,16)],["loss_gt15",lossGreater(15)],["intake_gt10",greater(lowIntakeDays,10)],["low_electrolytes",lowElectrolytes]];
 const minor=[["bmi_lt18_5",less(bmi,18.5)],["loss_gt10",lossGreater(10)],["intake_gt5",greater(lowIntakeDays,5)],["alcohol_drugs",alcoholOrDrugs]];
 const staged=greater(lowIntakeDays,5);
 const malnutrition=[less(bmi,18.5),lossGreater(10),and(less(bmi,20),lossGreater(5))];
 // 1.3.2 and 1.3.3: malnutrition and risk of malnutrition are distinct.
 const supportRisk=[staged,expectedLowIntake,poorAbsorptionOrCatabolism];
 const a=major.map(x=>x[1]),b=minor.map(x=>x[1]),count=(v,x)=>v.filter(y=>y===x).length;
 return {major,minor,malnutritionCriteria:malnutrition,staged,malnutrition:triStatus(malnutrition),supportRisk:triStatus(supportRisk),supportIndication:triStatus([...malnutrition,...supportRisk]),possibleHighRisk:a.includes(true)||a.includes(null)||count(b,true)+count(b,null)>=2,highRisk:a.includes(true)||count(b,true)>=2};
}
export function reviewRefeeding(input){
 const r={status:"research_only",risk:"invalid",extreme:false,ordinaryTargetsBlocked:true,criteria:[],missing:[],errors:[],notes:[],source:"NICE CG32 1.3.1–1.3.3, 1.4.5–1.4.8, Box 1"};
 if(!input||typeof input!=="object"||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input))){r.errors.push("Неверный профиль");return r;}
 const p={};const numbers={age:[0,120],bmi:[2,150],lossPct:[0,100],lossLowerBoundPct:[0,100],lowIntakeDays:[0,365],negligibleDays:[0,365]};
 const flags=["pregnancy","bmiReliable","lossWindow","lowK","lowP","lowMg","alcoholOrDrugs","expectedLowIntake5d","poorAbsorptionOrCatabolism"];
 for(const k of Object.keys(input))if(!Object.hasOwn(numbers,k)&&!flags.includes(k))r.errors.push("Неизвестный параметр: "+k);
 for(const [k,[lo,hi]] of Object.entries(numbers)){const v=input[k];if(missing(v)){p[k]=null;continue;}const n=num(v);if(n===null||n<lo||n>hi||k==="age"&&!Number.isInteger(n))r.errors.push("Некорректное число: "+k);else p[k]=n;}
 for(const k of flags){const v=input[k];if(missing(v))p[k]="unknown";else if(!tri.includes(v))r.errors.push("Некорректное поле: "+k);else p[k]=v;}
 if(p.lossLowerBoundPct===100||p.lossPct===100)r.errors.push("Потеря 100% массы невозможна для текущего профиля.");
 if(p.lossPct!==null&&p.lossLowerBoundPct!==null&&p.lossLowerBoundPct>p.lossPct)r.errors.push("Нижняя граница потери массы превышает подтверждённое значение.");
 if(p.negligibleDays!==null&&p.lowIntakeDays!==null&&p.negligibleDays>p.lowIntakeDays)r.errors.push("Дни практически полного отсутствия питания не могут превышать дни очень малого питания.");
 if(r.errors.length)return r;
 if(p.age===null||p.age<18||p.pregnancy!=="no"){r.risk="unsupported";r.notes.push("Пилот NICE CG32 ограничен взрослыми вне беременности; требуется специализированная оценка.");return r;}
 const b=p.bmiReliable==="yes"?p.bmi:null,l=p.lossWindow==="yes"?p.lossPct:null,d=p.lowIntakeDays;
 const low=[p.lowK,p.lowP,p.lowMg];const anyLow=low.includes("yes")?true:low.every(x=>x==="no")?false:null;
 const lower=p.lossWindow==="yes"?p.lossLowerBoundPct:null;
 if(l===null&&lower!==null)r.notes.push("Подтверждённая потеря массы является нижней границей; более значительная потеря не исключена.");
 const evidence=evaluateNICECriteria({bmi:b,lossPct:l,lossLowerBoundPct:lower,lowIntakeDays:d,lowElectrolytes:anyLow,alcoholOrDrugs:p.alcoholOrDrugs==="unknown"?null:p.alcoholOrDrugs==="yes",expectedLowIntake:p.expectedLowIntake5d==="unknown"?null:p.expectedLowIntake5d==="yes",poorAbsorptionOrCatabolism:p.poorAbsorptionOrCatabolism==="unknown"?null:p.poorAbsorptionOrCatabolism==="yes"});
 const {major,minor}=evidence;
 r.evidence=evidence;
 for(const [key,value] of [...major,...minor])if(value===null)r.missing.push(key);else if(value)r.criteria.push(key);
 r.extreme=(b!==null&&b<14)||(p.negligibleDays!==null&&p.negligibleDays>15);
 r.risk=r.extreme||evidence.highRisk?"high":r.missing.length?"incomplete":"not_met";
 const staged=evidence.staged===true;
 r.nutritionSupportAssessment=evidence.supportIndication==="present";
 r.ordinaryTargetsBlocked=r.risk!=="not_met"||r.nutritionSupportAssessment||p.expectedLowIntake5d==="unknown"||p.poorAbsorptionOrCatabolism==="unknown"||p.negligibleDays===null;
 if(staged)r.notes.push("Более пяти дней очень малого питания: требуется постепенное возобновление питания с мониторингом, даже если критерии высокого риска не выполнены.");
 if(r.risk==="high")r.notes.push("Высокий риск: оценка и ведение специалистом по нутритивной поддержке; обычная полная цель не является стартовым назначением.");
 if(r.risk==="incomplete")r.notes.push("Критерии высокого риска нельзя исключить из-за неполных данных.");
 if(r.extreme)r.notes.push("Крайне высокий риск по примерам NICE; требуется специализированное ведение и мониторинг.");
 if(r.risk==="not_met")r.notes.push("Критерии Box 1 не выполнены по введённым сведениям; это не гарантия отсутствия риска.");
 return r;
}
