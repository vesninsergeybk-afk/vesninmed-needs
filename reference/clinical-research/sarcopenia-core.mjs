// Research-only: EWGSOP2 evidence classification, with separate Russian prognostic flags.
// Not a nutrition prescription or a complete differential diagnosis.
// EWGSOP2: doi:10.1093/ageing/afy169, tables 1 and 3.
// RU 2026 ID 1053_1, sections 2.1, 2.2, 2.4, appendix G5/G6.
const tri=["yes","no","unknown"];
const numbers={age:[18,120,true],gripKg:[0,150],chair5Seconds:[0.1,600],asmKg:[0.1,100],heightCm:[80,250],gaitMps:[0,5],sppb:[0,12,true],calfCm:[5,100]};
const flags=["gripValid","chairValid","massValid","hydrationStable","gaitValid","sppbValid","calfValid","symptoms","riskCondition","referenceApplicable","pregnancy"];
const enums={sex:["male","female"],massMethod:["DXA","BIA","unknown"],massMetric:["ASM","ASMI","unknown"],chairCompletion:["completed","not_completed","unknown"]};
const missing=x=>x===undefined||x===null||x==="";
const plain=x=>x&&typeof x==="object"&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
function number(x){if(typeof x==="number")return Number.isFinite(x)?x:null;if(typeof x!=="string"||!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(x))return null;const n=Number(x.replace(",","."));return Number.isFinite(n)?n:null;}
const state=x=>x===true?"low":x===false?"not_low":"unknown";
const any=v=>v.includes(true)?true:v.includes(false)?false:null;
export function reviewSarcopenia(input){
 const r={status:"research_only",assessment:"invalid",criteria:{},measurements:{},missing:[],errors:[],notes:[],sources:{classification:"EWGSOP2, doi:10.1093/ageing/afy169, tables 1, 3",russian:"КР РФ 2026 ID 1053_1, разделы 2.1, 2.2, 2.4; приложение Г5"}};
 if(!plain(input)){r.errors.push("Неверный формат профиля");return r;}
 const p={};
 for(const k of Object.keys(input))if(!Object.hasOwn(numbers,k)&&!flags.includes(k)&&!Object.hasOwn(enums,k))r.errors.push("Неизвестный параметр: "+k);
 for(const [k,[lo,hi,integer]] of Object.entries(numbers)){const v=input[k];if(missing(v)){p[k]=null;continue;}const n=number(v);if(n===null||n<lo||n>hi||integer&&!Number.isInteger(n))r.errors.push("Недопустимое значение "+k);else p[k]=n;}
 for(const [k,allowed] of [...flags.map(k=>[k,tri]),...Object.entries(enums)]){const v=input[k];if(missing(v)){p[k]=null;continue;}if(!allowed.includes(v))r.errors.push("Недопустимое значение "+k);else p[k]=v;}
 if(p.chairCompletion==="not_completed"&&p.chair5Seconds!==null)r.errors.push("Нельзя одновременно указать время завершённого теста и отсутствие завершения.");
 if(r.errors.length)return r;
 if(p.age===null||p.age<60||p.pregnancy!=="no"||!["male","female"].includes(p.sex)){r.assessment="unsupported";r.notes.push("Пилот оценки пожилых пациентов (60+); требуется применимая референсная группа.");return r;}
 const male=p.sex==="male",app=p.referenceApplicable==="yes";
 const grip=app&&p.gripValid==="yes"&&p.gripKg!==null?p.gripKg<(male?27:16):null;
 const chair=app&&p.chairValid==="yes"&&p.chairCompletion==="completed"&&p.chair5Seconds!==null?p.chair5Seconds>15:null;
 if(p.chairCompletion==="not_completed")r.notes.push("Тест вставания не завершён: причина требует оценки, время не подменяется условным числом.");
 const strength=any([grip,chair]);
 let mass=null;
 if(app&&p.massValid==="yes"&&p.asmKg!==null&&["DXA","BIA"].includes(p.massMethod)&&p.hydrationStable==="yes"){
  if(p.massMetric==="ASM"){mass=p.asmKg<(male?20:15);r.measurements.mass={value:p.asmKg,unit:"kg",metric:"ASM",method:p.massMethod,threshold:male?20:15};}
  if(p.massMetric==="ASMI"&&p.heightCm!==null){const value=p.asmKg/(p.heightCm/100)**2;mass=value<(male?7:5.5);r.measurements.mass={value,unit:"kg/m2",metric:"ASMI",method:p.massMethod,threshold:male?7:5.5};}
 }
 if(p.massMethod==="BIA"&&p.hydrationStable!=="yes")r.notes.push("Биоимпеданс: при неуточнённой гидратации результат состава тела не классифицируется.");
 if(p.massValid==="yes"&&p.hydrationStable!=="yes")r.notes.push("Гидратацию и достоверность измерения состава тела необходимо уточнить.");
 const gait=app&&p.gaitValid==="yes"&&p.gaitMps!==null?p.gaitMps<=0.8:null;
 const sppb=app&&p.sppbValid==="yes"&&p.sppb!==null?p.sppb<=8:null;
 const performance=any([gait,sppb]);
 const values={grip,chair,strength,muscleMass:mass,gait,sppb,performance};
 for(const [k,v] of Object.entries(values)){r.criteria[k]=state(v);if(v===null)r.missing.push(k);}
 // Different valid tests may disagree. Preserve each test; a positive test is not erased.
 if(grip!==null&&chair!==null&&grip!==chair)r.notes.push("Результаты двух тестов силы различаются; оцените причину и применимость каждого.");
 if(gait!==null&&sppb!==null&&gait!==sppb)r.notes.push("Результаты тестов физической работоспособности различаются.");
 r.russianFlags={lowGaitPrognosis:p.gaitValid==="yes"&&p.gaitMps!==null?p.gaitMps<0.8:null,lowCalfCircumference:p.calfValid==="yes"&&p.calfCm!==null?p.calfCm<31:null};
 if(strength===true){
  if(mass===true)r.assessment=performance===true?"severe_criteria_met":performance===false?"confirmed_criteria_met":"confirmed_severity_unknown";
  else r.assessment=mass===false?"probable_not_confirmed":"probable_mass_unknown";
 }else if(strength===false){
  r.assessment=mass===true?"low_mass_strength_not_demonstrated":"low_strength_not_demonstrated";
 }else r.assessment="strength_unknown";
 // Russian recommendations call for further body-composition assessment in symptomatic patients with specified comorbidities even if strength is preserved.
 if(p.symptoms==="yes"&&(p.riskCondition==="yes"||mass===true)&&strength!==true)r.notes.push("Характерные жалобы требуют дальнейшей оценки, даже если доступный тест силы не выявил снижения.");
 if(r.russianFlags.lowCalfCircumference===true)r.notes.push("Окружность голени — дополнительный признак, не автоматическая замена оценки мышечной массы.");
 if(!app)r.notes.push("Применимость порогов EWGSOP2 не подтверждена.");
 r.nutritionAdviceStatus="requires_individual_review";
 return r;
}
