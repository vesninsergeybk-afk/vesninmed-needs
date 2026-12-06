// Called only by the validated unified profile, after urgent/refeeding/global gates.
// Numeric dietary references are conditional candidates, not prescriptions.
const RU="КР ХБП 2024 ID 469_3, разд. 3.2";
const MBD="KDIGO CKD-MBD 2017, 4.1.1–4.1.8";
const KDOQI="KDOQI 2020, 6.2.1 (2B)";
const PD="ISRNM/ISPD practice recommendation 2026, doi:10.1177/08968608261458140";
const status=(status,reason,extra={})=>({status,reason,...extra});
const validRange=x=>x&&Number.isFinite(x.lowerRef)&&Number.isFinite(x.upperRef)&&x.lowerRef<x.upperRef;
export function reviewRenalDetails({context:c,used:u,details:d,nutrients:n,mineralScope=false,calciumNeedsReconciliation=true,phosphorusNeedsReconciliation=true}){
 const result={phosphorus:status("review","Индивидуальный ориентир фосфора требует выбора методики",{reasonCode:"renal.phosphorus_rule_required",reviewFields:["renalDetails.phosphorusRule"]}),calcium:status("review","Индивидуальный ориентир кальция требует выбора методики",{reasonCode:"renal.calcium_rule_required",reviewFields:["renalDetails.calciumRule"]}),water:status("review","Цель жидкости определяет врач с учётом волемии, диуреза, потерь, лечения"),nonDialysateEnergy:status("not_applicable","Не выбран ПД"),notes:[]};
 const stage=c.stage,dial=["hd","pd"].includes(c.modality),stageOK=["G3a","G3b","G4","G5","G5D"].includes(stage);
 // Applicability of the mineral rule is separate from diet reconciliation.
 const eligible=mineralScope===true&&c.ckd==="confirmed"&&c.stable==="yes"&&c.aki==="no"&&stageOK;
 const mineralResult=(needsReview,reason,extra,reviewReason,reasonCode)=>{
  if(!needsReview)return status("candidate",reason,extra);
  return status("review",reviewReason,{reasonCode,sourceReference:{kind:"clinical_rule",...extra}});
 };
 const phosphorus=(reason,extra)=>mineralResult(phosphorusNeedsReconciliation,reason+" Совместимость с белковой и энергетической целью и фактическим рационом отдельно не проверена.",extra,"Согласуйте потребление фосфора с достаточным потреблением белка и энергии. Справочный ориентир не является индивидуальной целью.","nutrition.phosphorus_reconciliation");
 const calcium=(reason,extra)=>mineralResult(calciumNeedsReconciliation,reason,extra,"Согласуйте поступление кальция с нутритивной поддержкой и лечением. Справочный ориентир не является индивидуальной целью.","nutrition.calcium_reconciliation");
 const mineralReviewed=d.mineralContextReviewed==="yes"&&d.serialMineralsReviewed==="yes"&&d.mineralMedicinesReviewed==="yes";
 const observationsOK=validRange(u.phosphate)&&validRange(u.calciumTotal)&&validRange(u.pth);
 if(stageOK&&c.ckd==="confirmed"){
  if(!eligible){
   result.phosphorus=status("review","Согласуйте ограничения фосфора с белковой и энергетической целью");
   result.calcium=status("review","Требуется клиническое согласование минерального обмена");
  }else if(!mineralReviewed||!u.phosphate||!u.calciumTotal||!u.pth){
   result.phosphorus=status("missing","Нужны актуальные фосфор, кальций, ПТГ, оценка их динамики и терапии",{source:MBD,reasonCode:"renal.mineral_context_required"});
   result.calcium=status("missing","Нужны актуальные фосфор, кальций, ПТГ, оценка их динамики и терапии",{source:MBD,reasonCode:"renal.mineral_context_required"});
  }else if(!observationsOK){
   result.phosphorus=status("missing","Уточните лабораторные референсы фосфора, кальция и ПТГ",{source:MBD,reasonCode:"renal.mineral_reference_required"});
   result.calcium=status("review","До уточнения референсов кальциевый ориентир не выдаётся",{source:MBD,reasonCode:"renal.mineral_reference_required"});
  }else{
   const p=u.phosphate;
   if(p.value<p.lowerRef)result.phosphorus=status("review","При снижении сывороточного фосфора ограничение не рассчитывается");
   else if(d.phosphorusRule==="RU-469_3-2024-text"){
    result.phosphorus=phosphorus("Ориентир основного текста КР для С3–С5Д при нормо- или гиперфосфатемии; не готовое назначение",{max:1000,maxExclusive:true,unit:"мг элементарного фосфора/сут",scope:"dietary",source:RU});
   }else if(d.phosphorusRule==="RU-469_3-2024-table18"){
    const early=["G3a","G3b"].includes(stage);
    result.phosphorus=phosphorus("Выбрана таблица 18 КР; её границы отличаются от основного текста",{...(early?{min:800,max:1000}:{max:800,maxExclusive:true}),unit:"мг элементарного фосфора/сут",scope:"dietary",source:RU+", табл. 18"});
   }else if(d.phosphorusRule==="KDIGO-2017"||d.phosphorusRule==="KDOQI-2020"){
    result.phosphorus=status("review","Оценить динамику фосфатемии и биодоступность источников фосфора; универсальный числовой предел не подставляется",{source:d.phosphorusRule==="KDIGO-2017"?MBD:"KDOQI 2020, 6.3.1–2"});
   }
   if(d.calciumRule==="KDOQI-2020-6.2.1"&&!dial&&["G3a","G3b","G4"].includes(stage)){
    if(d.activeVitaminD==null||d.activeVitaminD==="unknown")result.calcium=status("missing","Уточните приём активных аналогов витамина D",{source:KDOQI,reasonCode:"renal.active_vitamin_d_required",reviewFields:["renalDetails.activeVitaminD"]});
    else if(d.activeVitaminD==="no"&&u.calciumTotal.value>=u.calciumTotal.lowerRef&&u.calciumTotal.value<=u.calciumTotal.upperRef){
     result.calcium=calcium("Общее поступление элементарного кальция из пищи, добавок и кальцийсодержащих фосфатсвязывающих препаратов; не доза добавки",{min:800,max:1000,unit:"мг/сут",scope:"total_elemental",source:KDOQI});
    }else result.calcium=status("review","Правило не применяется автоматически при активных аналогах витамина D или отклонении кальция",{source:KDOQI});
   }
   result.notes.push("Кальций, фосфор и ПТГ оценивают совместно по динамике. Не выбирать ограничение только по стадии ХБП.");
  }
 }
 if(c.ckd==="confirmed"&&(d.fluidContextReviewed!=="yes"||!u.urine24h||!u.sodiumSerum))result.water=status("missing","Уточните диурез, натрий, волемию, потери жидкости и лечение",{reasonCode:"renal.fluid_context_required"});
 if(c.modality==="pd"){
  const e=n.energy,a=u.pdAbsorbedEnergy;
  result.nonDialysateEnergy=status("review","Общая энергия включает вклад диализата",{source:PD});
  if(e.status==="candidate"){
   if(d.pdEnergyReviewed!=="yes"||!a)result.nonDialysateEnergy=status("missing","Нужен подтверждённый суточный вклад усвоенной энергии диализата",{source:PD});
   else if(a.value>=e.min)result.nonDialysateEnergy=status("review","Вклад диализата достигает нижней границы общей энергии; требуется индивидуальный расчёт",{source:PD});
   else result.nonDialysateEnergy=status("candidate","Арифметический остаток общей энергетической потребности за вычетом подтверждённой энергии диализата; не обязательно только пероральная пища",{min:e.min-a.value,max:e.max-a.value,unit:"ккал/сут",scope:"non_dialysate_total",absorbedEnergy:a.value,source:PD+"; "+e.source});
  }
 }
 return result;
}
