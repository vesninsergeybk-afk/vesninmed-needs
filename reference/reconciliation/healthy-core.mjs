// Healthy adult maintenance estimate, MR 2.3.1.0253-21.
// Distinct from clinical targets and population reference tables.
// Narrow initial research scope: ages 19–64, BMI 18.5–25, ordinary activity.
const source="МР 2.3.1.0253-21 (22.07.2021)";
const groups=Object.freeze({
 "1":{pal:1.4,protein:14,drinks:{male:[1.3,1.4],female:[1,1.1]}},
 "2":{pal:1.6,protein:13,drinks:{male:[1.5,1.6],female:[1.2,1.3]}},
 "3":{pal:1.9,protein:12.5,drinks:{male:[1.8,1.9],female:[1.4,1.5]}},
 "4":{pal:2.2,protein:12,drinks:{male:[2.1,2.2],female:[1.7,1.8]}}
});
export function reviewHealthyNeeds(input){
 const x=input&&typeof input==="object"&&!Array.isArray(input)?input:{};
 const r={status:"incomplete",issues:[],bmi:null,restingEnergy:null,energy:null,protein:null,fat:null,carbs:null,totalWater:null,drinks:null,fiber:null,method:{energy:source+", §4.1, формулы 2–3; КФА §3.3",macros:source+", таблицы 10 и 15; пересчёт 4/9/4 ккал/г",water:source+", §4.3, таблица 7",fiber:source+", таблицы 9 и 14"},waterReason:null,notes:[]};
 const issue=(field,message)=>r.issues.push({field,message});
 const valid=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
 if(!Number.isInteger(x.age)||!valid(x.age,19,64))issue("age","Индивидуальный расчёт этой редакции рассчитан на возраст 19–64 года. Для других возрастов откройте справочник норм.");
 if(!["male","female"].includes(x.sex))issue("sex","Выберите пол для расчётной формулы.");
 if(!valid(x.heightCm,120,220))issue("heightCm","Укажите рост в сантиметрах (120–220 в рамках пилота).");
 if(!valid(x.massKg,30,200))issue("massKg","Укажите массу в килограммах (30–200 в рамках пилота).");
 if(valid(x.heightCm,120,220)&&valid(x.massKg,30,200)){
  r.bmi=x.massKg/(x.heightCm/100)**2;
  // Compare exact decimal-representable limits without rounding BMI for classification.
  const square=x.heightCm*x.heightCm;
  if(x.massKg*10000<18.5*square||x.massKg*10000>25*square)issue("massKg","ИМТ вне области текущего индивидуального расчёта (18,5–25). Это граница пилота, не диагноз. Нужна отдельная оценка.");
 }
 if(!Object.hasOwn(groups,x.activity))issue("activity","Выберите группу обычной физической активности.");
 if(x.scope!=="yes")issue("scope",x.scope==="no"?"При перечисленных особых обстоятельствах индивидуальная формула этой версии неприменима.":"Уточните состояние здоровья и обычные условия жизни.");
 if(!["yes","no","unknown",undefined].includes(x.climate))issue("climate","Уточните условия для оценки воды.");
 if(r.issues.length)return r;
 const g=groups[x.activity],pal=g.pal;
 const resting=9.99*x.massKg+6.25*x.heightCm-4.92*x.age+(x.sex==="male"?5:-161);
 const energy=resting*pal,shares={protein:g.protein,fat:30,carbs:70-g.protein};
 r.status="estimate";r.restingEnergy=resting;r.energy=energy;r.pal=pal;r.shares=shares;
 r.protein=energy*shares.protein/400;r.fat=energy*shares.fat/900;r.carbs=energy*shares.carbs/400;
 r.fiber={min:20,max:25};
 r.proteinReferenceMin=0.83*x.massKg;
 // 0.83 g/kg assumes protein quality score of 1.0; it is not an
 // individualized requirement or a target for special diets.
 if(r.protein<r.proteinReferenceMin){
  r.notes.push("Расчётная доля белка даёт меньше справочного минимума для белка высокого качества. Распределение БЖУ требует индивидуальной оценки.");
  r.protein=null;r.fat=null;r.carbs=null;
 }
 if(x.climate==="yes"){
  r.totalWater={min:energy/1000,max:energy*1.5/1000};
  if(x.massKg*10000>=20*x.heightCm*x.heightCm)r.drinks={min:g.drinks[x.sex][0],max:g.drinks[x.sex][1]};
  else r.waterReason="Таблица 7 для воды и напитков относится к ИМТ 20–25. Для данного ИМТ выводится только общий ориентир воды.";
 }else r.waterReason=x.climate==="no"?"При жаре, значительном потоотделении или иных необычных потерях требуется отдельная оценка воды.":"Уточните обычные температурные условия и отсутствие необычных потерь жидкости.";
 r.notes.push("Энергия — расчётный ориентир для поддержания массы тела; доли БЖУ применены к рассчитанной энергии. Это не измерение энергозатрат и не схема снижения или набора массы.");
 return r;
}
