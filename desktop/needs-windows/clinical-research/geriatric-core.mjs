// Research-only: ESPEN/EASO 2022 and RU frailty 2024.
// No universal body-composition cutoffs are supplied. References are patient-,
// population-, device- and protocol-specific. The engine computes the ratios.
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const num=x=>typeof x==="number"&&Number.isFinite(x);
const tri=["yes","no","unknown"];
const dateOK=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const keys=(o,k)=>Object.keys(o).every(x=>k.includes(x));
const any=(a,b)=>a===true||b===true?true:a===false&&b===false?false:null;
const label=x=>x===true?"present":x===false?"absent":"unknown";
const SOURCE="ESPEN/EASO consensus 2022, doi:10.1016/j.clnu.2021.11.014, diagnostic procedures and staging";
export function reviewSarcopenicObesity({input:p,used:u,context:c,age,pregnancy,bmi,riskCondition,symptoms,chairCompletion}){
 const r={status:"research_only",assessment:"incomplete",criteria:{},measurements:{},notes:[],errors:[],source:SOURCE,stage:null};
 if(!obj(p)||!keys(p,["screenBMI","screenWaist","strength","fat","muscle","complications"])){r.errors.push("Некорректная оценка саркопенического ожирения");r.assessment="invalid";return r;}
 if(p.complications!=null&&!tri.includes(p.complications))r.errors.push("Некорректная оценка осложнений");
 const ref=(key,value,unit,ops,min,max)=>{
  const v=p[key];if(v==null)return null;
  if(!obj(v)||!keys(v,["cutoff","unit","op","source","applicable",...(key==="strength"?["test"]:[])])||!num(v.cutoff)||v.cutoff<min||v.cutoff>max||v.unit!==unit||!ops.includes(v.op)||typeof v.source!=="string"||!v.source.trim()||v.source.length>300||!tri.includes(v.applicable)){
   r.errors.push("Некорректный референс "+key);return null;
  }
  if(v.applicable!=="yes"||!num(value))return null;
  const present=v.op==="lt"?value<v.cutoff:v.op==="le"?value<=v.cutoff:v.op==="gt"?value>v.cutoff:value>=v.cutoff;
  r.measurements[key]={value,unit,cutoff:v.cutoff,op:v.op,source:v.source};
  return present;
 };
 if(!Number.isInteger(age)||age<18||pregnancy!=="no"){r.assessment="unsupported";return r;}
 const bmiScreen=ref("screenBMI",bmi,"kg/m2",["ge","gt"],10,80);
 const waistScreen=ref("screenWaist",c.edema==="no"?u.waist?.value:null,"cm",["ge","gt"],30,200);
 // Either screening anthropometric measure may be selected; if both selected,
 // a positive is retained despite missing data. No negative from no reference.
 const elevated=p.screenBMI!=null&&p.screenWaist!=null?any(bmiScreen,waistScreen):p.screenBMI!=null?bmiScreen:waistScreen;
 const risk=age>70||riskCondition==="yes"||symptoms==="yes"||c.ckd==="confirmed"?true:riskCondition==="no"&&symptoms==="no"?false:null;
 const screen=elevated===true&&risk===true?true:elevated===false||risk===false?false:null;
 let strength=null;
 if(p.strength?.test==="grip")strength=ref("strength",u.grip?.value,"kg",["lt","le"],0.1,150);
 else if(p.strength?.test==="chair5")strength=ref("strength",chairCompletion==="completed"?u.chair5?.value:null,"s",["gt","ge"],0.1,600);
 else if(p.strength!=null)r.errors.push("Укажите применимый тест мышечной силы");
 const m=u.actualMass,a=u.asm,f=u.fatPct;
 const validComposition=c.edema==="no"&&c.hydrationStable==="yes"&&m&&a&&f&&a.quantity==="ALM"&&a.method===f.method&&a.date===f.date&&m.date===a.date;
 let ratio=null,fat=null;
 if(validComposition){
  ratio=a.value/m.value*100;fat=f.value;
  if(ratio+fat>100){r.errors.push("Несогласованные доли жировой и аппендикулярной безжировой массы");ratio=null;fat=null;}
 }else r.notes.push("Для оценки состава тела нужны сопоставимые измерения ALM, доли жира и массы тела, одной даты, с пригодным методом и гидратацией.");
 if(a?.method==="BIA"&&bmi>34)r.notes.push("При высоком ИМТ точность БИА может снижаться; проверьте применимость уравнения для прибора и пациента.");
 const adiposity=ref("fat",fat,"%",["gt","ge"],0.1,99.9),muscle=ref("muscle",ratio,"%",["lt","le"],0.1,99.9);
 r.criteria={elevatedAnthropometry:label(elevated),risk:label(risk),screening:label(screen),lowStrength:label(strength),excessFat:label(adiposity),lowRelativeMuscle:label(muscle)};
 r.evidence=[strength,adiposity,muscle].every(x=>x===true)?"criteria_met":[strength,adiposity,muscle].some(x=>x===false)?"criteria_not_met":"incomplete";
 if(r.errors.length){r.assessment="invalid";return r;}
 if(r.evidence==="criteria_met"){
  r.assessment=screen===true?"criteria_met":screen===false?"screening_conflict":"screening_required";
  if(r.assessment==="criteria_met")r.stage=p.complications==="yes"?"stage_2_supported":p.complications==="no"?"stage_1_supported":"unknown";
  r.notes.push("Стадия зависит от осложнений, которые врач связывает с изменением состава тела и функции. Сам факт ХБП или диабета не устанавливает стадию.");
 }else if(screen===false)r.assessment="screening_negative";
 else if(screen===null)r.assessment="screening_required";
 else if(strength===false)r.assessment="low_strength_not_demonstrated";
 else if(r.evidence==="criteria_not_met")r.assessment="criteria_not_met";
 else r.assessment="incomplete";
 return r;
}
export function reviewFrailtyScreen({input:p,age,pregnancy,asOf,diagnosis}){
 const r={status:"research_only",assessment:"incomplete",score:null,diagnosis:diagnosis??"unknown",errors:[],notes:[],source:"КР Старческая астения 2024, ID 613, раздел 2, приложение Г1"};
 if(!obj(p)||!keys(p,["score","date","usable"])||p.usable!=null&&!tri.includes(p.usable)||p.score!=null&&(!Number.isInteger(p.score)||p.score<0||p.score>7)||p.date!=null&&(!dateOK(p.date)||!dateOK(asOf)||p.date>asOf)){r.assessment="invalid";r.errors.push("Некорректный результат гериатрического скрининга");return r;}
 if(!Number.isInteger(age)||age<60||pregnancy!=="no"){r.assessment="unsupported";return r;}
 if(p.score==null||!dateOK(p.date)||p.usable!=="yes")return r;
 r.score=p.score;
 r.assessment=p.score>=5?"probable_frailty":p.score>=3?"probable_prefrailty":"screen_negative";
 if(p.score>=5)r.notes.push("Направление на комплексную гериатрическую оценку; результат не устанавливает диагноз.");
 else if(p.score>=1)r.notes.push("Оценить и корректировать выявленные гериатрические синдромы.");
 if(diagnosis==="yes"&&p.score<=2)r.notes.push("Отрицательный скрининг не отменяет установленный диагноз.");
 return r;
}
