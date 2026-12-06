// Research-only fluid observations. Not a water allowance or dialysis prescription.
const tri=["yes","no","unknown"];
const RU="КР ХБП 2024 ID 469_3, раздел программного ГД, оценка гидратации";
const ISPD="ISPD 2020, doi:10.1177/0896860819895364, оценка волемии и остаточной функции почек";
export function reviewDialysisVolume({input:p,used:u,context:c}){
 const r={status:"research_only",assessment:"incomplete",observations:{},errors:[],notes:[],source:c.modality==="pd"?ISPD:RU};
 if(!p||typeof p!=="object"||Array.isArray(p)||![Object.prototype,null].includes(Object.getPrototypeOf(p))||Object.keys(p).some(k=>!["hdComparable","hdActualIsPredialysis","pdSame24h"].includes(k))||Object.values(p).some(x=>!tri.includes(x))){r.assessment="invalid";r.errors.push("Некорректный контекст водного баланса");return r;}
 if(c.ckd!=="confirmed"||c.stage!=="G5D"||!["hd","pd"].includes(c.modality)){r.assessment="not_applicable";return r;}
 if(c.modality==="hd"){
  const dry=u.dryMass,pre=u.actualMass,post=u.hdPreviousPostMass;
  if(c.massConfirmed!=="yes"||!dry||!pre||!post||pre.date<=post.date||p.hdComparable!=="yes"||p.hdActualIsPredialysis!=="yes"){r.notes.push("Нужны подтверждённая сухая масса, масса после предыдущего ГД и перед текущим ГД, сопоставимые взвешивания.");return r;}
  const kg=pre.value-post.value,percent=kg/dry.value*100;
  r.observations.interdialyticGain={kg,percent,dryKg:dry.value,previousPostKg:post.value,currentPreKg:pre.value,previousDate:post.date,currentDate:pre.date,source:RU};
  // This is a weight-change observation, not an actual extracellular volume
  // measurement. The RU comment gives a hydration reference of 4.5% dry weight.
  // Use tolerance only to handle binary representation at the equality boundary.
  r.assessment=kg<0?"negative_change_review":percent-4.5>1e-10?"above_ru_reference":"within_ru_reference";
  r.notes.push("Междиализная прибавка сопоставлена с ориентиром 4,5% сухой массы. Она не доказывает гипергидратацию и не определяет объём питья; оцените волемию, питание и остаточный диурез.");
 }else{
  const urine=u.urine24h,uf=u.pdNetUF24h;
  if(!urine||!uf||urine.date!==uf.date||p.pdSame24h!=="yes"){r.notes.push("Нужны диурез и чистая перитонеальная ультрафильтрация за одни и те же 24 часа.");return r;}
  r.observations.measuredRemoval={value:urine.value+uf.value,unit:"mL/24h",urine:urine.value,netUF:uf.value,date:urine.date,source:ISPD};
  r.assessment="measured_removal";
  r.notes.push("Сумма диуреза и чистой ультрафильтрации — измеренное удаление жидкости, не полный баланс и не допустимый объём питья. Учитывайте другие потери, поступление и волемию.");
 }
 return r;
}
