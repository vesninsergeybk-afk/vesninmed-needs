// Research only: distinct reference masses and dated comparable observations.
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const dateOK=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const num=x=>typeof x==="number"&&Number.isFinite(x);
const tri=["yes","no","unknown"];
const keys=(o,k)=>Object.keys(o).every(x=>k.includes(x));
function monthsBefore(date,n){
 const x=new Date(date+"T00:00:00Z"),day=x.getUTCDate();
 x.setUTCDate(1);x.setUTCMonth(x.getUTCMonth()-n);
 x.setUTCDate(Math.min(day,new Date(Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+1,0)).getUTCDate()));
 return x.toISOString().slice(0,10);
}
// Decimal input weights converted to integer ratios, avoiding false strict-boundary
// crossings caused by subtracting binary floating-point representations.
function lossPercent(baseline,current){
 const parts=x=>{const [a,b=""]=String(x).split(".");return {n:BigInt(a+b),digits:b.length};};
 const a=parts(baseline),b=parts(current),digits=Math.max(a.digits,b.digits);
 const x=a.n*10n**BigInt(digits-a.digits),y=b.n*10n**BigInt(digits-b.digits),v=(x-y)*100n;
 if(v%x===0n)return Number(v/x);
 return Number(v)/Number(x);
}
export function reviewMassHistory({history,asOf,current,kind}){
 const r={status:"incomplete",errors:[],notes:[],lossWithin6mPct:null,lossBeyond6mPct:null,lossNICEPct:null,lossNICELowerBoundPct:null,comparisons:[],source:"GLIM 2025, tables 4–5; NICE CG32 1.3.2 and Box 1"};
 const error=x=>{r.errors.push(x);r.status="invalid";};
 if(!obj(history)||!keys(history,["samples","coverage","reviewDate"])||!Array.isArray(history.samples)||history.samples.length>500||!obj(history.coverage)||!keys(history.coverage,["within6m","beyond6m"])||Object.values(history.coverage).some(v=>!tri.includes(v))){error("Некорректная история массы");return r;}
 if(!dateOK(asOf)||history.reviewDate!=null&&(!dateOK(history.reviewDate)||history.reviewDate>asOf)){error("Некорректная дата оценки динамики");return r;}
 const boundary=monthsBefore(asOf,6),three=monthsBefore(asOf,3),seen=new Set();
 const ready=current&&current.date===asOf&&current.applicable===true&&history.reviewDate===asOf&&["actual","dry"].includes(kind);
 const windows={within6m:{values:[],complete:history.coverage.within6m==="yes"},beyond6m:{values:[],complete:history.coverage.beyond6m==="yes"}};
 for(const x of history.samples){
  if(!obj(x)||!keys(x,["value","unit","date","kind","comparable","unintentional"])||!num(x.value)||x.value<10||x.value>400||x.unit!=="kg"||!dateOK(x.date)||x.date>=asOf||!["actual","dry"].includes(x.kind)||!tri.includes(x.comparable)||!tri.includes(x.unintentional)){error("Некорректное предыдущее измерение массы");continue;}
  const key=x.date+"/"+x.kind;if(seen.has(key)){error("Повторное измерение одной даты и вида");continue;}seen.add(key);
  if(!ready||x.kind!==kind)continue;
  const w=x.date>=boundary?"within6m":"beyond6m",group=windows[w],pct=lossPercent(x.value,current.value);
  r.comparisons.push({date:x.date,kind:x.kind,baselineKg:x.value,currentKg:current.value,changePct:-pct,niceWindow:x.date<boundary?"older":x.date>three?"less_than_3_months":"3_to_6_months",unintentional:x.unintentional,comparable:x.comparable,window:w});
  if(x.comparable!=="yes"||pct>0&&x.unintentional==="unknown"){group.complete=false;continue;}
  group.values.push(pct>0&&x.unintentional==="yes"?pct:0);
 }
 if(r.errors.length)return r;
 if(!ready){r.notes.push("Нужны сопоставимое текущее измерение на дату оценки и актуальная проверка истории.");return r;}
 const summarize=(w,positiveThreshold)=>{
  const max=w.values.length?Math.max(...w.values):null;
  return max!==null&&(w.complete||max>positiveThreshold)?max:null;
 };
 r.lossWithin6mPct=summarize(windows.within6m,5);
 r.lossBeyond6mPct=summarize(windows.beyond6m,10);
 // A rapid verified loss also merits assessment. The six-month inclusive
 // implementation for NICE is conservative; not a new diagnostic criterion.
 // In incomplete coverage do not exclude the higher risk threshold.
 r.lossNICEPct=summarize(windows.within6m,15);
 // An observed nonvolitional loss is a lower bound when the window is incomplete.
 // It may establish a positive criterion; it must not exclude a larger loss.
 if(!windows.within6m.complete&&windows.within6m.values.length){
  const max=Math.max(...windows.within6m.values);
  if(max>0)r.lossNICELowerBoundPct=max;
 }
 r.windows={sixMonthBoundary:boundary,threeMonthBoundary:three,within6mComplete:windows.within6m.complete&&windows.within6m.values.length>0,beyond6mComplete:windows.beyond6m.complete&&windows.beyond6m.values.length>0};
 r.status=r.windows.within6mComplete&&r.windows.beyond6mComplete?"reviewed":"partial";
 r.notes.push("Сравнение с текущей массой; более ранние эпизоды потери с последующим восстановлением требуют отдельной оценки. Полнота интервала подтверждается по анамнезу. При неполном интервале выявленная потеря — нижняя граница, а не окончательная оценка.");
 return r;
}
const textOK=x=>typeof x==="string"&&x.trim().length>0&&x.length<=300;
export function reviewMassPlan({plan,context:c,used:u,bmi,height,legacyMass}){
 const r={errors:[],protein:{status:"available",mass:legacyMass,basis:c.massBasis??null},energy:{status:"available",mass:legacyMass,basis:c.massBasis??null},notes:[]};
 if(plan!=null&&(!obj(plan)||!keys(plan,["protein","energy"]))){r.errors.push("Некорректная схема расчётной массы");return r;}
 const dial=["hd","pd"].includes(c.modality),dm=c.renalSource==="KDIGO-2022-DM"&&c.diabetes==="yes"&&!dial;
 const needsReference=bmi!==null&&(dm?bmi>=25:bmi>=30); // Conservative pilot triggers, not a guideline definition.
 for(const nutrient of ["protein","energy"]){
  const entry=plan?.[nutrient],target=r[nutrient];
  const stop=(reason,extra={})=>Object.assign(target,{status:"review",mass:null,basis:null,reason,...extra});
  if(entry==null){
   if(needsReference||c.massBasis==="recommended")stop("Обоснуйте вид расчётной массы для этого нутриента.");
   continue;
  }
  if(!obj(entry)||!keys(entry,["kind","referenceBMI","referenceMassKg","reference","applicable"])||!["ideal","normalized","adjusted","clinician","actual","dry"].includes(entry.kind)||entry.applicable!=null&&!tri.includes(entry.applicable)){r.errors.push("Некорректный выбор массы: "+nutrient);stop("Уточните методику");continue;}
  if(entry.applicable!=="yes"||!textOK(entry.reference)){
   stop("Подтвердите применимость и основание расчётной массы",{reasonCode:"mass.method_review_required",reviewFields:[...(!textOK(entry.reference)?["massPlan."+nutrient+".reference"]:[]),...(entry.applicable!=="yes"?["massPlan."+nutrient+".applicable"]:[])]});continue;
  }
  // Explicit nutrient-specific selections do not depend on the legacy shared
  // calculation mass. Keep the existing dry anchor for the dialysis pilot.
  if(dial&&(c.massConfirmed!=="yes"||legacyMass==null)){stop("Нужна подтверждённая сухая основа при диализе");continue;}
  if(c.edema!=="no"){stop("При нарушении гидратации эта методика массы не проверена");continue;}
  if(entry.referenceMassKg!=null&&(!num(entry.referenceMassKg)||entry.referenceMassKg<10||entry.referenceMassKg>400)){r.errors.push("Некорректная индивидуальная масса: "+nutrient);stop("Уточните массу");continue;}
  if(entry.kind==="normalized"&&entry.referenceMassKg!=null||entry.kind!=="normalized"&&entry.referenceBMI!=null){r.errors.push("Не дублируйте способ задания расчётной массы");stop("Выберите один способ");continue;}
  if(dial&&!(c.renalSource==="KDOQI-2020"&&c.massBasis==="dry"&&u.dryMass)){stop("Иная масса вместо сухой при диализе требует отдельного алгоритма");continue;}
  const individual=entry.referenceMassKg??u.clinicianMass?.value??null;
  if(entry.kind==="actual"||entry.kind==="dry"){
   if(dm&&nutrient==="protein"&&needsReference||entry.referenceMassKg!=null||dial&&entry.kind!=="dry"||entry.kind==="actual"&&!u.actualMass||entry.kind==="dry"&&!u.dryMass){stop("Этот вид массы не применим в выбранном контексте");continue;}
   Object.assign(target,{status:"available",mass:entry.kind==="actual"?u.actualMass.value:u.dryMass.value,basis:entry.kind,reference:entry.reference,source:"Индивидуальный выбор подтверждённой массы"});continue;
  }
  if(dm&&nutrient==="protein"){
   if(!needsReference||!["ideal","normalized"].includes(entry.kind)){stop("KDIGO 2022 для избыточной массы: выберите нормализованную или идеальную массу");continue;}
   if(entry.kind==="normalized"){
    if(!num(entry.referenceBMI)||entry.referenceBMI<10||entry.referenceBMI>40||!num(height)||height<=0){stop("Нужна медианная масса для роста или эквивалентный ИМТ из применимого референса");continue;}
    const mass=entry.referenceBMI*(height/100)**2;
    if(!u.actualMass||mass<10||mass>=u.actualMass.value){stop("Проверьте нормализованную массу относительно фактической");continue;}
    Object.assign(target,{status:"available",mass,basis:"normalized",reference:entry.reference,formula:"referenceBMI × height(m)^2",source:"KDIGO 2022 Diabetes in CKD, p. S65"});
   }else if(individual!==null&&u.actualMass&&individual<u.actualMass.value)Object.assign(target,{status:"available",mass:individual,basis:"ideal",reference:entry.reference,source:"KDIGO 2022 Diabetes in CKD, p. S65"});
   else stop("Укажите обоснованную идеальную массу, меньшую фактической");
  }else if(individual!==null&&entry.kind!=="normalized"&&(entry.referenceMassKg!=null||c.massBasis==="recommended"||!dial)){
   Object.assign(target,{status:"available",mass:individual,basis:entry.kind,reference:entry.reference,source:dial?"KDOQI 2020, 1.1.6; индивидуально выбранная масса на основе сухой":"Индивидуально выбранная врачом масса; формула не устанавливается программой"});
  }else stop("Для выбранного источника и нутриента автоматическое применение этой массы не обосновано");
 }
 return r;
}
