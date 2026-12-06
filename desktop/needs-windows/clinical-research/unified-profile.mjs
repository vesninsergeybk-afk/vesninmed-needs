import {clinicalReview,sources} from './renal-core.mjs';
import {reviewRefeeding} from './refeeding-core.mjs';
import {reviewGLIM} from './glim-core.mjs';
import {reviewSarcopenia} from './sarcopenia-core.mjs';
import {applyRenalReconciliation} from './renal-reconciliation.mjs';
import {nutrientKeys,nutrientState,createNutrientTransitions} from './nutrient-results.mjs';
import {reviewMassHistory,reviewMassPlan} from './mass-core.mjs';
import {reviewSarcopenicObesity,reviewFrailtyScreen} from './geriatric-core.mjs';
import {reviewDialysisVolume} from './volume-core.mjs';
// Research-only adapter. No persistence or I/O. A replacement observation is atomic:
// no unit, date, method or applicability metadata are inherited from an old measurement.
import {SCHEMA,tri,dateOK,num,validateUnifiedInput,addProfileIssue} from './profile-schema.mjs';
const state=nutrientState;
const nutrients=nutrientKeys();
const yn=x=>tri.includes(x)?x:"unknown";
export function reviewUnifiedProfile(input){
 const errors=[],notes=[],alerts=[],observations={},used={};
 const out={schema:SCHEMA,status:"research_only",errors,notes,alerts,observations,assessments:{},nutrients:Object.fromEntries(nutrients.map(k=>[k,state("blocked","Профиль не проверен")])),perKg:{},pdFoodEnergy:state("not_applicable","Не выбран ПД"),nonDialysateEnergy:state("not_applicable","Не выбран ПД"),egfr:null,category:null};
 const issues=[];
 const validated=validateUnifiedInput(input,errors,issues,observations,used);
 if(issues.length)out.validationIssues=issues;
 if(!validated)return out;
 const {d,c,n,u,rd,derived}=validated;
 if(c.modality==="pd"){out.pdFoodEnergy=state("review","Пищевой диапазон требует оценки всех путей поступления энергии");out.nonDialysateEnergy=state("blocked","Сначала проверьте общую потребность");}
 if(derived.length)out.derivedInputs=derived;
 if(input.volumeAssessment!=null)out.assessments.volume=reviewDialysisVolume({input:input.volumeAssessment,used,context:c});
 const K=observations.potassium,severeLow=K&&K.value<2.5,critical=K&&(severeLow||K.value>=6||K.value>5.5&&c.ecgChanges==="yes");
 const pendingECG=K&&K.value>5.5&&K.value<6&&c.ecgChanges!=="no"&&c.ecgChanges!=="yes";
 if(critical||pendingECG||c.ecgChanges==="yes"){
  const status=!pendingECG&&(K?.applicable||c.ecgChanges==="yes")?"urgent":"review_urgent_observation";
  out.nutrients.potassium=state(status,pendingECG?"Уточните актуальность калия, клиническое состояние и ЭКГ: пока обычные нутритивные цели не рассчитываются.":"Требуется срочная клиническая оценка; уточните актуальность результата и ЭКГ.",{source:severeLow?"NHS SPS, Treating acute hypokalaemia in adults; порог <2,5 ммоль/л":sources.ruCKD});
  alerts.push({status,code:"electrolyte",observation:K??null});
 }
 const {urgent,block}=createNutrientTransitions(out);
 const val=k=>used[k]?.value??null,unit=k=>used[k]?.unit??null;
 const pregnancy=d.sex==="male"&&d.pregnancy!=="yes"?"no":yn(d.pregnancy);
 const height=val("height"),actual=val("actualMass"),dry=val("dryMass");
 const isDialysis=["hd","pd"].includes(c.modality);
 const bmiMass=isDialysis?c.massConfirmed==="yes"?dry:null:c.edema==="no"?actual:c.edema==="yes"&&c.massConfirmed==="yes"?dry:null;
 const bmi=height>0&&bmiMass!=null&&c.bmiReliable==="yes"?bmiMass/(height/100)**2:null;
 out.bmi=bmi;
 const serial=input.massHistory!=null?reviewMassHistory({history:input.massHistory,asOf:input.asOf,current:bmiMass==null?null:isDialysis||c.edema==="yes"?used.dryMass:used.actualMass,kind:isDialysis||c.edema==="yes"?"dry":"actual"}):null;
 if(serial){
  errors.push(...serial.errors);
  if(["lossWithin6mPct","lossBeyond6mPct","loss3to6mPct"].some(k=>n[k]!=null)){addProfileIssue(errors,issues,"nutrition.duplicate_history","Не дублируйте рассчитанную динамику ручными процентами");out.validationIssues=issues;};
  out.assessments.massHistory=serial;
 }
 const history=serial?serial.status!=="invalid":n.historyReviewed==="yes"&&dateOK(n.historyEnd)&&n.historyEnd===input.asOf&&typeof n.historyBasis==="string"&&n.historyBasis.trim().length>0;
 // Both manual loss intervals are referenced to the current endpoint.
 // A confirmed absence of loss across the enclosing six months also
 // establishes absence in the contained 3–6 month window.
 if(!serial&&history&&n.lossWithin6mPct===0&&n.loss3to6mPct==null){
  n.loss3to6mPct=0;derived.push({field:"nutrition.loss3to6mPct",value:0,from:"nutrition.lossWithin6mPct",basis:"Подтверждена нулевая непреднамеренная потеря в охватывающем шестимесячном интервале."});out.derivedInputs=derived;
 }
 const loss3=serial?serial.lossNICEPct:history?n.loss3to6mPct??null:null;
 const loss6=serial?serial.lossWithin6mPct:history?n.lossWithin6mPct??null:null;
 const lossLong=serial?serial.lossBeyond6mPct:history?n.lossBeyond6mPct??null:null;
 const low=k=>c.labsReviewed==="yes"&&used[k]&&num(used[k].lowerRef)!==null&&used[k].lowerRef>0?used[k].value<used[k].lowerRef?"yes":"no":"unknown";
 const risk=reviewRefeeding({age:d.age,pregnancy,bmi,bmiReliable:bmi===null?"unknown":"yes",lossPct:loss3,lossLowerBoundPct:serial?.lossNICELowerBoundPct??null,lossWindow:loss3===null&&serial?.lossNICELowerBoundPct==null?"unknown":"yes",lowIntakeDays:n.lowIntakeDays,negligibleDays:n.negligibleDays,lowK:low("potassium"),lowP:low("phosphate"),lowMg:low("magnesium"),alcoholOrDrugs:yn(n.refeedingHistory),expectedLowIntake5d:yn(n.expectedLowIntake),poorAbsorptionOrCatabolism:yn(n.poorAbsorptionOrCatabolism)});
 out.assessments.refeeding=risk;
 const sarc=reviewSarcopenia({age:d.age,sex:d.sex,pregnancy,referenceApplicable:yn(u.referenceApplicable),gripKg:val("grip"),gripValid:used.grip?"yes":"unknown",chair5Seconds:val("chair5"),chairValid:used.chair5?"yes":"unknown",chairCompletion:u.chairCompletion,asmKg:val("asm"),heightCm:height,massMethod:used.asm?.method??"unknown",massMetric:used.asm?.metric??"unknown",massValid:used.asm?"yes":"unknown",hydrationStable:c.edema==="yes"?"no":yn(c.hydrationStable),gaitMps:val("gait"),gaitValid:used.gait?"yes":"unknown",sppb:val("sppb"),sppbValid:used.sppb?"yes":"unknown",calfCm:val("calf"),calfValid:used.calf?"yes":"unknown",symptoms:yn(u.symptoms),riskCondition:yn(u.riskCondition)});
 out.assessments.sarcopenia=sarc;
 const muscle=sarc.criteria.muscleMass;
 // Same measured ASM, independently selected GLIM reference. The EWGSOP2
 // pilot is geriatric; a validated population/device-specific threshold can
 // be explicitly entered for other adults without inventing a sarcopenia diagnosis.
 let glimMuscle=muscle;
 if(u.glimMassMode==="reviewed-cutoff"){
  glimMuscle="unknown";
  const metric=used.asm?.metric,expectedUnit=metric==="ASM"?"kg":metric==="ASMI"?"kg/m2":null;
  const measured=metric==="ASM"?val("asm"):metric==="ASMI"&&height>0?val("asm")/(height/100)**2:null;
  if(u.glimMassCutoffUnit!=null&&expectedUnit!==null&&u.glimMassCutoffUnit!==expectedUnit){addProfileIssue(errors,issues,"nutrition.muscle_cutoff_unit_mismatch","Единица порога GLIM не соответствует метрике измерения",["function.glimMassCutoffUnit"]);out.validationIssues=issues;};
  if(used.asm&&c.hydrationStable==="yes"&&c.edema==="no"&&measured!==null&&expectedUnit===u.glimMassCutoffUnit&&num(u.glimMassCutoff)!==null&&u.glimMassCutoff>0&&["lt","le"].includes(u.glimMassComparison)){
   glimMuscle=(u.glimMassComparison==="lt"?measured<u.glimMassCutoff:measured<=u.glimMassCutoff)?"low":"not_low";
   out.glimMassReference={measurement:measured,unit:expectedUnit,cutoff:u.glimMassCutoff,comparison:u.glimMassComparison,basis:u.glimMassBasis};
  }
 }else if(u.glimMassMode==="unknown")glimMuscle="unknown";
 const muscleApplicable=u.glimMassReferenceApplicable==="yes"&&typeof u.glimMassBasis==="string"&&u.glimMassBasis.trim()&&["low","not_low"].includes(glimMuscle);
 if(!muscleApplicable)delete out.glimMassReference;
 const glim=reviewGLIM({age:d.age,pregnancy,ruleSet:n.ruleSet==="unknown"?null:n.ruleSet,screening:n.screening,screeningTool:n.screeningTool,bmi,bmiReliable:bmi===null?"unknown":"yes",bmiReference:c.bmiReference,weightHistoryReliable:history?"yes":"unknown",lossWithin6mPct:loss6,lossBeyond6mPct:lossLong,muscleMassLow:muscleApplicable?(glimMuscle==="low"?"yes":"no"):"unknown",muscleMassMethod:used.asm?.method??"unknown",muscleMassApplicable:muscleApplicable?"yes":"unknown",muscleMassBasis:u.glimMassBasis,halfIntakeDays:n.halfIntakeDays,lessThanHalfIntakeDays:n.lessThanHalfIntakeDays,reducedIntakeDays:n.reducedIntakeDays,assimilationImpaired:yn(n.assimilationImpaired),inflammationCriterion:yn(n.inflammationCriterion),inflammationBasis:n.inflammationBasis,usualIntakeReviewed:yn(n.usualIntakeReviewed),usualHalfLastWeek:yn(n.usualHalfLastWeek),intentionalDietReduction:yn(n.intentionalDietReduction),usualReducedDays:n.usualReducedDays,severeNutritionImpact:yn(n.severeNutritionImpact),nutritionImpactBasis:n.nutritionImpactBasis});
 out.assessments.glim=glim;
 const so=input.sarcopenicObesity==null?null:reviewSarcopenicObesity({input:input.sarcopenicObesity,used,context:c,age:d.age,pregnancy,bmi,riskCondition:u.riskCondition,symptoms:u.symptoms,chairCompletion:u.chairCompletion});
 const frailty=input.frailtyScreen==null?null:reviewFrailtyScreen({input:input.frailtyScreen,age:d.age,pregnancy,asOf:input.asOf,diagnosis:c.frailty});
 if(so)out.assessments.sarcopenicObesity=so;
 if(frailty)out.assessments.frailty=frailty;
 if(serial&&glim.severity?.status==="moderate_supported"&&serial.status!=="reviewed")glim.severity.limitations.push("Неполная история массы: более тяжёлая степень не исключена.");
 const referenceMass=c.massConfirmed==="yes"?val({actual:"actualMass",dry:"dryMass",recommended:"clinicianMass"}[c.massBasis]):null;
 const massPlan=reviewMassPlan({plan:input.massPlan,context:c,used,bmi,height,legacyMass:referenceMass});
 out.assessments.massPlan=massPlan;errors.push(...massPlan.errors);
 const lowStrength=sarc.criteria.strength==="low",lowMuscle=muscle==="low"||muscleApplicable&&glimMuscle==="low";
 const crConcern=lowStrength||lowMuscle||c.sarcopeniaDiagnosed==="yes"||c.frailty==="yes"||so?.criteria.lowRelativeMuscle==="present"||frailty?.assessment==="probable_frailty";
 const method=c.egfrMethod,crOK=c.creatinineApplicable==="yes"&&c.creatinineStandardized==="yes"&&used.creatinine,cyOK=c.cystatinApplicable==="yes"&&c.cystatinStandardized==="yes"&&used.cystatin;
 const allow=method==="ru-2009"?!!crOK&&!crConcern&&c.ru2009Applicable==="yes":method==="2021-cr"?!!crOK&&!crConcern:method==="2012-cys"?!!cyOK:method==="2021-cr-cys"?!!crOK&&!!cyOK&&c.combinedApplicable==="yes"&&used.creatinine.date===used.cystatin.date:false;
 const reportedOK=c.reportedEgfrApplicable==="yes"&&!!used.reportedEgfr;
 const lowEl=[low("potassium"),low("phosphate"),low("magnesium")];
 const p={age:d.age,sex:d.sex,pregnancy,lactation:d.lactation,ckd:c.ckd==="unknown"?null:c.ckd,stage:c.stage,modality:c.modality,stable:c.stable,aki:c.aki,pew:c.pew,catabolic:c.catabolic,frailty:c.frailty,sarcopenia:c.sarcopeniaDiagnosed,otherConflict:c.otherConflict,edema:c.edema,diabetes:c.diabetes,saltWasting:c.saltWasting,ecgChanges:c.ecgChanges,weight:isDialysis?null:actual,height,referenceMass,weightBasis:referenceMass===null?null:c.massBasis,lossPct:loss3,lowIntakeDays:n.lowIntakeDays,expectedLowIntake:n.expectedLowIntake,lowElectrolytes:lowEl.includes("yes")?"yes":lowEl.every(x=>x==="no")?"no":"unknown",refeedingHistory:n.refeedingHistory,labsCurrent:c.labsReviewed,kidneyEstimateReliable:allow||reportedOK?"yes":"no",egfrMethod:allow?method:null,creatinine:allow&&method!=="2012-cys"?val("creatinine"):null,creatinineUnit:unit("creatinine"),cystatin:allow&&method!=="2021-cr"?val("cystatin"):null,cystatinUnit:unit("cystatin"),reportedEgfr:reportedOK?val("reportedEgfr"):null,acr:val("acr"),acrUnit:unit("acr"),potassium:val("potassium"),potassiumUnit:unit("potassium"),serumAlbumin:val("serumAlbumin"),serumAlbuminUnit:unit("serumAlbumin"),albuminLowerRef:used.serumAlbumin?.lowerRef};
 const renal=clinicalReview(p,{allowCalculatedEgfr:allow,ru2009Applicable:c.ru2009Applicable==="yes",renalSource:c.renalSource??"unknown",electrolyteSource:c.electrolyteSource??"unknown",acrSource:c.acrSource??"unknown",massByNutrient:Object.fromEntries(["protein","energy"].map(k=>[k,massPlan[k].status==="available"?massPlan[k].mass:null])),assessedNutrition:risk,assessedBmi:bmi});
 const {nutrients:rn,perKg:rp,...renalObservations}=renal;
 out.assessments.renal=renalObservations;out.egfr=renal.egfr;out.category=renal.category;
 if(!allow&&method&&method!=="none")notes.push("Выбранная формула рСКФ неприменима или не подтверждена; отдельно оценивается введённая рСКФ.");
 for(const k of nutrients)if(!urgent(k))out.nutrients[k]=rn[k]??state("review","Отдельная методика пока не реализована",{reasonCode:"rule.not_implemented"});
 out.perKg={...rp};

 const hard=errors.length||renal.errors.length||risk.errors.length||glim.errors.length&&d.age>=18||sarc.errors.length&&d.age>=60;
 if(hard){errors.push(...renal.errors,...risk.errors,...(d.age>=18?glim.errors:[]),...(d.age>=60?sarc.errors:[]));block("Исправьте некорректные данные профиля");return out;}
 if(alerts.length||risk.ordinaryTargetsBlocked||c.contextReviewed!=="yes"||c.sourcesReviewed!=="yes"){if(alerts.length)block("Сначала оценка электролитной срочности",{reasonCode:"safety.electrolyte_urgency"});
  else if(risk.ordinaryTargetsBlocked)block("Сначала оценка риска рефидинга и потребности в нутритивной поддержке",{reasonCode:"safety.refeeding"});
  else block("Подтвердите клинический контекст и источники",{reasonCode:"context.review_required",reviewFields:["context.sourcesReviewed","context.contextReviewed"].filter(k=>c[k.split(".")[1]]!=="yes")});return out;}
 applyRenalReconciliation(out,{d,c,u,rd,used,renal,allow,reportedOK,massPlan,sarc,muscle,lowStrength,lowMuscle,glim,so,frailty});
 return out;
}
