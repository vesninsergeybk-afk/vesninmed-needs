import {clinicalReview} from './renal-core.mjs';
import {reviewRefeeding} from './refeeding-core.mjs';
// Research integration boundary: one canonical source for all shared observations.
const plain=x=>x&&typeof x==="object"&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const numeric=x=>typeof x==="number"&&Number.isFinite(x)?x:typeof x==="string"&&/^[0-9]+(?:[.,][0-9]+)?$/.test(x)?Number(x.replace(",",".")):null;
export function reviewClinicalCase(input){
 if(!plain(input)||!plain(input.renal)||!plain(input.nutrition)||!plain(input.review))return {status:"invalid",errors:["Нужны единый почечный профиль, параметры нутритивного скрининга и подтверждение применимости."]};
 const {renal:p,nutrition:n,review:v}=input;
 const allowCalculatedEgfr=v.labStandardized==="yes";
 const r=clinicalReview(p,{allowCalculatedEgfr}), errors=[];
 const allowed=["bmiReliable","lossWindow","lossUnintentional","negligibleDays","lowK","lowP","lowMg","poorAbsorptionOrCatabolism"];
 for(const k of Object.keys(n))if(!allowed.includes(k))errors.push("Повторное или неизвестное поле оценки питания: "+k);
 const allowedReview=["contextReviewed","massConfirmed","sourceReviewed","labStandardized"];
 for(const k of Object.keys(v))if(!allowedReview.includes(k)||!["yes","no","unknown"].includes(v[k]))errors.push("Некорректное подтверждение: "+k);
 if(Object.keys(input).some(k=>!["renal","nutrition","review"].includes(k)))errors.push("Неизвестный раздел профиля");
 for(const k of allowed.filter(x=>x!=="negligibleDays"))if(n[k]!==undefined&&!["yes","no","unknown"].includes(n[k]))errors.push("Некорректный параметр: "+k);
 const low=[n.lowK,n.lowP,n.lowMg];const anyLow=low.includes("yes")?"yes":low.every(x=>x==="no")?"no":"unknown";
 if(![null,undefined,"","unknown",anyLow].includes(p.lowElectrolytes))errors.push("Общая отметка электролитов расходится с отдельными показателями.");
 if(p.labsCurrent==="yes"&&numeric(p.potassium)!==null&&numeric(p.potassium)<3.5&&n.lowK==="no")errors.push("Низкий введённый калий расходится с отметкой скрининга.");
 const mass=numeric(p.referenceMass),height=numeric(p.height);
 const bmi=r.bmi??(p.weightBasis==="dry"&&v.massConfirmed==="yes"&&mass!==null&&height>0?mass/(height/100)**2:null);
 const loss=numeric(p.lossPct);
 const risk=reviewRefeeding({age:numeric(p.age),pregnancy:p.sex==="male"?"no":p.pregnancy,bmi,bmiReliable:n.bmiReliable,lossPct:loss,lossWindow:n.lossWindow==="yes"&&(loss===0||n.lossUnintentional==="yes")?"yes":"unknown",lowIntakeDays:numeric(p.lowIntakeDays),negligibleDays:n.negligibleDays,lowK:n.lowK,lowP:n.lowP,lowMg:n.lowMg,alcoholOrDrugs:p.refeedingHistory,expectedLowIntake5d:p.expectedLowIntake,poorAbsorptionOrCatabolism:n.poorAbsorptionOrCatabolism});
 const block=(message)=>{for(const [k,x] of Object.entries(r.nutrients||{}))if(x.status!=="urgent")r.nutrients[k]={status:"blocked",reason:message};r.perKg={};};
 if(p.egfrMethod&&!allowCalculatedEgfr){
  r.notes.push("Расчёт рСКФ не выполнялся: стандартизация лабораторного метода не подтверждена. Независимо введённая пригодная СКФ сохраняется.");
  // A selected but unusable laboratory calculation is not evidence for the entered stage.
  // Keep independent findings and urgent alerts. Do not mask an existing conflict.
  if(p.modality==="none"&&r.measurements.reportedEgfr==null){
   for(const k of ["protein","energy","potassium"])if(r.nutrients[k]?.status==="candidate")r.nutrients[k]={status:"missing",reason:"Уточните стадию по пригодной оценке функции почек."};
   delete r.perKg.protein;delete r.perKg.energy;
  }
 }
 if(v.massConfirmed!=="yes"){for(const k of ["protein","energy"]){if(r.nutrients[k]?.status==="candidate")r.nutrients[k]={status:"missing",reason:"Подтвердите расчётную массу."};}}
 if(errors.length||r.errors.length||risk.ordinaryTargetsBlocked||v.contextReviewed!=="yes"||v.sourceReviewed!=="yes")block(errors.length?"Устраните противоречия единого профиля.":risk.ordinaryTargetsBlocked?"Нутритивный скрининг не позволяет вывести обычную цель.":"Подтвердите клиническую применимость и выбранный источник.");
 return {...r,status:"research_only",errors:[...r.errors,...errors],nutritionAssessment:risk};
}