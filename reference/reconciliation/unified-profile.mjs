import {clinicalReview,category,sources,renalMacroRules} from './renal-core.mjs';
import {reviewRefeeding} from './refeeding-core.mjs';
import {reviewGLIM} from './glim-core.mjs';
import {reviewSarcopenia} from './sarcopenia-core.mjs';
import {reviewRenalDetails} from './renal-details.mjs';
import {reviewMassHistory,reviewMassPlan} from './mass-core.mjs';
import {reviewSarcopenicObesity,reviewFrailtyScreen} from './geriatric-core.mjs';
import {reviewDialysisVolume} from './volume-core.mjs';
// Research-only adapter. No persistence or I/O. A replacement observation is atomic:
// no unit, date, method or applicability metadata are inherited from an old measurement.
import {SCHEMA,tri,dateOK,num,validateUnifiedInput,addProfileIssue} from './profile-schema.mjs';
const state=(status,reason,extra={})=>({status,reason,...extra});
const nutrients="protein energy sodium potassium phosphorus calcium water fat carbs fiber vitamins minerals".split(" ");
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
 const urgent=k=>["urgent","review_urgent_observation"].includes(out.nutrients[k].status);
 const block=(why,extra={})=>{for(const k of nutrients)if(!urgent(k))out.nutrients[k]=state("blocked",why,extra);out.perKg={};};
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
 const change=(k,status,why,extra={})=>{if(!urgent(k)){out.nutrients[k]=state(status,why,extra);delete out.perKg[k];}};
 const suppress=(k,status,why,extra={})=>{if(["candidate","missing","review"].includes(out.nutrients[k].status)||out.perKg[k])change(k,status,why,extra);};
 const hard=errors.length||renal.errors.length||risk.errors.length||glim.errors.length&&d.age>=18||sarc.errors.length&&d.age>=60;
 if(hard){errors.push(...renal.errors,...risk.errors,...(d.age>=18?glim.errors:[]),...(d.age>=60?sarc.errors:[]));block("Исправьте некорректные данные профиля");return out;}
 if(alerts.length||risk.ordinaryTargetsBlocked||c.contextReviewed!=="yes"||c.sourcesReviewed!=="yes"){if(alerts.length)block("Сначала оценка электролитной срочности",{reasonCode:"safety.electrolyte_urgency"});
  else if(risk.ordinaryTargetsBlocked)block("Сначала оценка риска рефидинга и потребности в нутритивной поддержке",{reasonCode:"safety.refeeding"});
  else block("Подтвердите клинический контекст и источники",{reasonCode:"context.review_required",reviewFields:["context.sourcesReviewed","context.contextReviewed"].filter(k=>c[k.split(".")[1]]!=="yes")});return out;}
 const dial=["hd","pd"].includes(c.modality);
 // Source-specific numeric rules now reside exclusively in renal-core.
 if(!dial&&(!out.category||!allow&&!reportedOK))for(const k of ["protein","energy","potassium"])if(out.nutrients[k].status==="candidate"||out.perKg[k])change(k,"review","Уточните пригодную оценку функции почек и стадию",{reasonCode:"renal.function_required"});
 if(c.diabetes==="yes")for(const k of c.renalSource==="KDIGO-2022-DM"?["energy"]:["protein","energy"])suppress(k,"review","Уточните потребность с учётом диабета и лечения");
 const confirmed=["severe_criteria_met","confirmed_criteria_met","confirmed_severity_unknown"].includes(sarc.assessment)||c.sarcopeniaDiagnosed==="yes";
 const mal=glim.evidence==="criteria_met";
 const nutritionIncomplete=glim.evidence!=="criteria_not_met"||glim.assessment!=="screening_negative"||lowMuscle||d.age>=60&&(lowStrength||muscle!=="not_low"||sarc.criteria.strength!=="not_low"||u.symptoms!=="no");
 const soConflict=so?.evidence==="criteria_met";
 const soIncomplete=!!so&&["invalid","incomplete","screening_required"].includes(so.assessment)&&so.criteria?.screening!=="absent";
 const frailtyIncomplete=!!frailty&&["probable_prefrailty","probable_frailty","invalid","incomplete"].includes(frailty.assessment);
 if(mal||confirmed){
  if(["candidate","review"].includes(out.nutrients.protein.status))change("protein","conflict","Почечная белковая цель требует согласования с недостаточностью питания или саркопенией.");
  if(["candidate","review"].includes(out.nutrients.energy.status))change("energy","review","Уточните энергетическую цель с учётом нутритивного статуса.");
  suppress("potassium","review","Оцените ограничения рациона с учётом нутритивного статуса.");
  notes.push("KDIGO 2024 PP 3.3.1.5: при астении/саркопении могут потребоваться более высокие белковые и энергетические цели; числа не усредняются.");
 }else if(nutritionIncomplete)for(const k of ["protein","energy"])suppress(k,"review","Завершите оценку недостаточности питания и мышечной функции.",{reasonCode:"nutrition.muscle_assessment_required"});
 // New optional assessments only restrict clinically dependent results;
 // no diagnostic score can create a protein prescription.
 if(soConflict){
  if(["candidate","review"].includes(out.nutrients.protein.status))change("protein","conflict","При признаках саркопенического ожирения согласуйте белковую цель с нефрологическими ограничениями.");
  suppress("energy","review","Оцените энергетическую цель с учётом мышечной функции и состава тела.");
 }else if(soIncomplete){
  for(const k of ["protein","energy"])suppress(k,"review","Завершите оценку саркопенического ожирения.",{reasonCode:"nutrition.sarcopenic_obesity_assessment_required"});
 }
 if(frailtyIncomplete)for(const k of ["protein","energy"])suppress(k,"review","Уточните функциональное состояние и гериатрический статус.",{reasonCode:"nutrition.frailty_assessment_required"});
 // Nutrient-specific applicability; coefficients remain in renal-core.
 for(const k of ["protein","energy"]){
  const m=massPlan[k];
  if(m.status!=="available")suppress(k,"review",m.reason,m.reasonCode?{reasonCode:m.reasonCode,reviewFields:m.reviewFields}:{});
  else if(out.nutrients[k].status==="candidate"){
   if(out.nutrients[k].mass!==m.mass&&m.mass!==null)change(k,"review","Несогласованная расчётная масса",{reasonCode:"mass.conflict"});
   else out.nutrients[k].massSelection={basis:m.basis,reference:m.reference??null,source:m.source??null,formula:m.formula??null};
  }
 }
 // A cited dietary rule is not an individualized target until the
 // causes, treatment and monitoring of hyperkalemia have been assessed.
 if(out.nutrients.potassium.status==="candidate"&&rd.potassiumContextReviewed!=="yes"){
  const {min,max,maxExclusive,unit,source}=out.nutrients.potassium;
  change("potassium","review","Оцените причины повышения калия, лекарственную терапию, кислотно-основное состояние, питание и план контроля калия. Справочный диапазон не является индивидуальной целью.",{reasonCode:"renal.potassium_context_required",reviewFields:["renalDetails.potassiumContextReviewed"],sourceReference:{kind:"clinical_rule",min,max,...(maxExclusive?{maxExclusive:true}:{}),unit,source}});
 }
 if(c.modality==="pd")out.pdFoodEnergy=state("review","Общая энергия включает усвоенную энергию диализата; пищевой диапазон не рассчитан.");
 // Do not let an extension override hard renal, global or urgent dispositions.
 const scope=renal.renalScopeEstablished===true;
 if(scope){
  // Shared scope only establishes the supported renal situation. Individual
  // rule requirements are independent of macro arithmetic and muscle testing.
  const albuminOK=!used.serumAlbumin||used.serumAlbumin.lowerRef!=null&&used.serumAlbumin.value>=used.serumAlbumin.lowerRef;
  const mineralScope=(dial||!!out.category&&(allow||reportedOK))&&renal.risk==="not_high"&&renal.malnutrition==="negative"&&["pew","catabolic","otherConflict","edema"].every(k=>c[k]==="no")&&albuminOK;
  const establishedNutritionConflict=mal||confirmed||soConflict||c.frailty==="yes"||["probable_prefrailty","probable_frailty"].includes(frailty?.assessment);
  const calciumNeedsReconciliation=establishedNutritionConflict;
  // A phosphate restriction may compromise food choices. Require a fully
  // evaluated nutrition context and existing macro orientations before
  // showing a conditional candidate; even these do not prove diet feasibility.
  const phosphorusNeedsReconciliation=establishedNutritionConflict||nutritionIncomplete||soIncomplete||frailtyIncomplete||out.nutrients.protein.status!=="candidate"||out.nutrients.energy.status!=="candidate";
  const detail=reviewRenalDetails({context:c,used,details:rd,nutrients:out.nutrients,mineralScope,calciumNeedsReconciliation,phosphorusNeedsReconciliation});
  for(const k of ["phosphorus","calcium","water"]){
   if(["review","missing"].includes(out.nutrients[k].status))out.nutrients[k]=detail[k];
   else if(k!=="water"&&out.nutrients[k].status==="conflict"&&detail[k].sourceReference)out.nutrients[k]={...out.nutrients[k],sourceReference:detail[k].sourceReference};
  }
  out.nonDialysateEnergy=detail.nonDialysateEnergy;out.notes.push(...detail.notes);
  // Preserve distinct clinical reasons instead of pretending there is a
  // universal numerical solution. These are decision constraints, not doses.
  const decisions=[];
  const decision=(code,kind,affected,source,reason,alternatives=[])=>decisions.push({code,kind,affected,source,reason,alternatives,resolution:"professional_review"});
  if(establishedNutritionConflict){
   // Rule coefficients come from the same function as ordinary calculation.
   // Do not expose them for unverified stage, general safety/nutrition
   // uncertainty, or acute/catabolic/volume/albumin exclusions.
   const alternatives=mineralScope?Object.entries(renalMacroRules({stage:c.stage,modality:c.modality,diabetes:c.diabetes,source:c.renalSource})).map(([nutrient,r])=>({kind:"conditional_rule",nutrient,ruleId:r.id,reference:r.reference,condition:r.condition})):[];
   if(d.age>=60&&(confirmed||c.frailty==="yes"||["probable_prefrailty","probable_frailty"].includes(frailty?.assessment)))alternatives.push({kind:"clinical_consideration",affected:["protein","energy"],source:"KDIGO 2024 PP 3.3.1.5",reason:"У пожилого пациента с астенией или саркопенией могут потребоваться более высокие белковые и энергетические цели; числовой диапазон этим положением не установлен."});
   else alternatives.push({kind:"clinical_consideration",affected:["protein","energy"],source:"KDOQI 2020, 3.0–3.1",reason:"Оцените достаточность питания и метаболическую стабильность до выбора белковой и энергетической цели."});
   decision("nutrition.renal_vs_nutritional_status","clinical_conflict",["protein","energy"],"KDIGO 2024 PP 3.3.1.5; KDOQI 2020, 3.0–3.1","Почечную белковую цель и достаточность питания следует согласовать с учётом недостаточности питания, мышечной функции и функционального состояния. Не усреднять ориентиры.",alternatives);
  }
  for(const key of ["sodium","potassium"]){
   const ref=out.nutrients[key].sourceReference;
   if(ref)decision("renal."+key+"_reconciliation","unresolved_compatibility",key==="sodium"||c.edema==="yes"?[key,"water"]:[key],ref.source,out.nutrients[key].reason);
  }
  if(c.diabetes==="yes")decision("nutrition.renal_vs_diabetes","clinical_consideration",["protein","energy"],"KDIGO 2022 Diabetes in CKD, 3.1.1","Учитывайте применимость белковой методики, достаточность энергии и сахароснижающее лечение при выборе рациона.");
  if(detail.phosphorus.sourceReference)decision("nutrition.phosphorus_reconciliation","unresolved_compatibility",["phosphorus","protein","energy"],detail.phosphorus.sourceReference.source,"Ограничение фосфора требует согласования с достаточностью питания; справочное значение не является готовой целью.");
  if(detail.calcium.sourceReference)decision("nutrition.calcium_reconciliation","unresolved_compatibility",["calcium"],detail.calcium.sourceReference.source,"Общий кальций из пищи, добавок и препаратов необходимо согласовать с лечением и нутритивной поддержкой.");
  if(decisions.length)out.reconciliation=decisions;
 }
 return out;
}
