import {renalMacroRules} from './renal-core.mjs';
import {reviewRenalDetails} from './renal-details.mjs';
import {nutrientState,createNutrientTransitions} from './nutrient-results.mjs';
// Called by the unified coordinator only after input validation, urgent and
// global safety gates. Mutates only its owned result, not the profile or assessments.
// This extraction preserves clinical precedence and does not resolve new diseases.
export function applyRenalReconciliation(out,{d,c,u,rd,used,renal,allow,reportedOK,massPlan,sarc,muscle,lowStrength,lowMuscle,glim,so,frailty}){
 const state=nutrientState;
 const {change,suppress}=createNutrientTransitions(out);
 const notes=out.notes;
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
}
