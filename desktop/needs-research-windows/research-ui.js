/* No storage, network, identifiers or external resources. */
'use strict';
const $=id=>document.getElementById(id);
const tri=[["unknown","Не уточнено"],["yes","Да"],["no","Нет"]];
const choices=(...items)=>[["unknown","Не уточнено"],...items.map(v=>Array.isArray(v)?v:[v,v])];
const groups=$('fields'),controls=new Map(),observationRows=[];
let example=false,report=null;
// Volatile UI state only; no patient data is retained or exported by this guard.
const editedModes=new Set();
const hasEditedInput=()=>editedModes.size>0;
const modeEdited=mode=>editedModes.has(mode);
function warnBeforeUnload(e){if(hasEditedInput()){e.preventDefault();e.returnValue='';}}
function markModeEdited(mode,edited){
 if(edited)editedModes.add(mode);else editedModes.delete(mode);
 if(['http:','https:','file:'].includes(location.protocol)){
  if(hasEditedInput())window.addEventListener('beforeunload',warnBeforeUnload);
  else window.removeEventListener('beforeunload',warnBeforeUnload);
 }
}
function confirmClear(mode,message){return !modeEdited(mode)||window.confirm(message);}
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x;};
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
function section(title,hint,open=false){
 const d=el('details');d.open=open;d.append(el('summary',title));const b=el('div',null,'fields');d.append(b);groups.append(d);if(hint)b.append(el('p',hint,'hint'));return b;
}
function field(parent,path,label,kind='text',opts=null){
 const wrap=el('div',null,'field'),id='f-'+path.replaceAll('.','-'),l=el('label',label);l.htmlFor=id;
 const x=el(kind==='select'?'select':'input');x.id=id;x.dataset.path=path;
 if(kind==='select'){for(const [v,t] of opts){const o=el('option',t);o.value=v;x.append(o);}}
 else{x.type=kind;x.autocomplete='off';if(kind==='number'){x.step='any';x.inputMode=path==='demographics.age'?'numeric':'decimal';}if(kind==='text')x.maxLength=300;}
 wrap.append(l,x);parent.append(wrap);controls.set(path,{x,kind,wrap});return wrap;
}
const T=(p,path,label)=>field(p,path,label,'select',tri);
const N=(p,path,label)=>field(p,path,label,'number');
const S=(p,path,label,...opts)=>field(p,path,label,'select',choices(...opts));
const X=(p,path,label)=>field(p,path,label);
const D=(p,path,label)=>field(p,path,label,'date');
const ctx=(p,items)=>items.forEach(([k,label])=>T(p,'context.'+k,label));
const nt=(p,items)=>items.forEach(([k,label])=>T(p,'nutrition.'+k,label));
const ft=(p,items)=>items.forEach(([k,label])=>T(p,'function.'+k,label));
function observation(parent,k,title){
 const spec=NeedsResearch.profileObservationSpec(k);if(!spec)throw Error("Unknown observation: "+k);
 const {units,fields}=spec,ref=fields.includes("lowerRef"),composition=fields.includes("method");
 const row=el('div',null,'obs');row.dataset.observation=k;row.append(el('strong',title));parent.append(row);
 const unitLabels={cm:'см',kg:'кг',s:'с','m/s':'м/с','mmol/L':'ммоль/л','g/L':'г/л','mg/L':'мг/л','mL/24h':'мл/24 ч','kcal/24h':'ккал/24 ч','pg/mL':'пг/мл',points:'баллы','mL/min/1.73m2':'мл/мин/1,73 м²'};
 N(row,'observations.'+k+'.value',Array.isArray(units)?'Значение':'Значение, '+(unitLabels[units]??units));
 const unitField=field(row,'observations.'+k+'.unit','Единица','select',Array.isArray(units)?[['','Выберите единицу'],...units.map(v=>[v,unitLabels[v]??({'umol/L':'мкмоль/л','mg/dL':'мг/дл','mg/g':'мг/г','mg/mmol':'мг/ммоль'}[v]??v)])]:[[units,unitLabels[units]??units]]);
 if(!Array.isArray(units))unitField.classList.add('fixed-unit');
 D(row,'observations.'+k+'.date','Дата измерения');T(row,'observations.'+k+'.usable','Пригодно для оценки');
 if(ref){N(row,'observations.'+k+'.lowerRef','Нижняя граница лаборатории');N(row,'observations.'+k+'.upperRef','Верхняя граница лаборатории');}
 if(composition){S(row,'observations.'+k+'.method','Метод','DXA','BIA');if(fields.includes('metric')){S(row,'observations.asm.metric','Критерий',['ASM','Абсолютная масса'],['ASMI','Индекс по росту']);S(row,'observations.asm.quantity','Измеренная величина',['ALM','ALM — аппендикулярная безжировая масса'],['ASMM','ASMM — аппендикулярная мышечная масса']);}}
 observationRows.push({key:k,row,metadata:fields.filter(f=>f!=='value').map(f=>controls.get('observations.'+k+'.'+f).wrap)});
}
let p=section('1. Пациент и клиническая ситуация','Введите подтверждённые сведения. Неизвестный ответ не считается отрицательным.',true);
D(p,'asOf','Дата оценки');N(p,'demographics.age','Возраст, полных лет');S(p,'demographics.sex','Пол',['male','Мужской'],['female','Женский']);
T(p,'demographics.pregnancy','Беременность');T(p,'demographics.lactation','Лактация');
S(p,'context.ckd','ХБП',['confirmed','Подтверждена'],['suspected','Подозрение'],['no','Нет']);
S(p,'context.stage','Стадия ХБП','G1','G2','G3a','G3b','G4','G5','G5D');
S(p,'context.modality','Заместительная терапия',['none','Нет'],['hd','Гемодиализ'],['pd','Перитонеальный диализ'],['transplant','Трансплантация']);
ctx(p,[['stable','Клинически стабильное состояние'],['aki','Острое повреждение почек'],['diabetes','Сахарный диабет'],['edema','Отёки / избыток жидкости'],['hydrationStable','Стабильная гидратация'],['pew','Белково-энергетическая недостаточность (PEW)'],['catabolic','Гиперкатаболизм'],['frailty','Установленная старческая астения'],['sarcopeniaDiagnosed','Установленная саркопения'],['otherConflict','Другие состояния, меняющие нутритивные цели'],['saltWasting','Состояние с потерей соли'],['ecgChanges','Клинически значимые изменения ЭКГ (калий/ритм)']]);
p=section('2. Антропометрия и расчётная масса','Общую массу можно использовать, если она подходит для белка и энергии. При диализе и отёках нужна подтверждённая сухая масса.',true);
observation(p,'height','Рост');observation(p,'actualMass','Фактическая масса');observation(p,'dryMass','Сухая масса');observation(p,'clinicianMass','Индивидуально выбранная масса');
S(p,'context.massBasis','Исходная расчётная масса',['actual','Фактическая'],['dry','Сухая'],['recommended','Индивидуально выбранная']);
T(p,'context.massConfirmed','Основание выбора массы подтверждено');T(p,'context.bmiReliable','ИМТ клинически применим');S(p,'context.bmiReference','Референс ИМТ GLIM',['non-asian','Неазиатский'],['asian','Азиатский']);
p=section('Дополнительно · масса для отдельных нутриентов','Если для белка или энергии нужна отдельная масса, укажите её вид и основание. При ХБП без диализа и отёков не требуется дополнительно подтверждать общую расчётную массу.');
for(const [k,label] of [['protein','Белок'],['energy','Энергия']]){
 const row=el('div',null,'obs');row.append(el('strong',label));p.append(row);
 S(row,'massPlan.'+k+'.kind','Вид массы',['actual','Фактическая'],['dry','Сухая'],['ideal','Идеальная'],['normalized','Нормализованная'],['adjusted','Скорректированная'],['clinician','Индивидуальная']);
 N(row,'massPlan.'+k+'.referenceMassKg','Подтверждённая масса, кг');N(row,'massPlan.'+k+'.referenceBMI','Медианный референс ИМТ (нормализованная)');
 X(row,'massPlan.'+k+'.reference','Источник и основание');T(row,'massPlan.'+k+'.applicable','Референс применим');
}
p=section('3. Функция почек и лабораторные показатели','Для каждого введённого результата укажите единицу, дату и пригодность. Не подставляйте лабораторные референсы по памяти.',true);
observation(p,'creatinine','Креатинин');observation(p,'cystatin','Цистатин C');observation(p,'reportedEgfr','рСКФ из лаборатории');observation(p,'acr','Альбумин-креатининовое отношение');
S(p,'context.egfrMethod','Метод расчёта рСКФ',['none','Не рассчитывать'],['2021-cr','CKD-EPI 2021 — креатинин'],['2021-cr-cys','CKD-EPI 2021 — креатинин + цистатин C'],['2012-cys','CKD-EPI 2012 — цистатин C'],['ru-2009','Российские КР — CKD-EPI 2009']);
ctx(p,[['reportedEgfrApplicable','Лабораторная рСКФ применима'],['creatinineApplicable','Креатинин пригоден для оценки СКФ'],['creatinineStandardized','Креатинин стандартизован'],['cystatinApplicable','Цистатин C пригоден'],['cystatinStandardized','Цистатин C стандартизован'],['combinedApplicable','Комбинированная формула применима'],['ru2009Applicable','Референсная популяция CKD-EPI 2009 применима'],['labsReviewed','Лабораторные данные клинически проверены']]);
for(const [k,l] of [['potassium','Калий'],['phosphate','Фосфат'],['magnesium','Магний'],['serumAlbumin','Альбумин']])observation(p,k,l);
p=section('4. Питание, потеря массы и риск рефидинга','Длительность малого питания и практически полного отсутствия питания — разные показатели.',true);
S(p,'nutrition.screening','Результат нутритивного скрининга',['positive','Положительный'],['negative','Отрицательный']);X(p,'nutrition.screeningTool','Применённый инструмент скрининга');
S(p,'nutrition.ruleSet','Критерии GLIM',['GLIM-2025','GLIM 2025'],['RU-615_3-2025','Российские КР 615_3 (2025)'],['GLIM-2026-intake','GLIM 2025 + уточнение потребления 2026']);
S(p,'historyMode','Способ оценки динамики',['manual','Подтверждённая клиническая сводка'],['serial','Датированные измерения']);
const manual=el('div',null,'fields wide');manual.id='manualHistory';p.append(manual);
for(const [k,l] of [['lossWithin6mPct','Непреднамеренная потеря за последние 6 мес., %'],['loss3to6mPct','Непреднамеренная потеря за 3–6 мес. для NICE, %'],['lossBeyond6mPct','Непреднамеренная потеря ранее 6 мес., %']])N(manual,'nutrition.'+k,l);
T(manual,'nutrition.historyReviewed','История сопоставимых измерений проверена');D(manual,'nutrition.historyEnd','Дата оценки истории');X(manual,'nutrition.historyBasis','Основание сводки');
const series=el('div',null,'fields wide');series.id='serialHistory';p.append(series);
T(series,'massHistory.coverage.within6m','Анамнез последних 6 месяцев достаточен');T(series,'massHistory.coverage.beyond6m','Анамнез ранее 6 месяцев достаточен');D(series,'massHistory.reviewDate','Дата проверки истории');
const rows=el('div',null,'wide');rows.id='historyRows';series.append(rows);
const add=el('button','Добавить предыдущее измерение');add.type='button';series.append(add);
function addHistory(s={}){
 const row=el('div',null,'history-row'),make=(k,label,type,opts)=>{const w=el('div',null,'field'),l=el('label',label),x=el(type==='select'?'select':'input');x.dataset.hist=k;if(type==='select'){for(const [v,t] of opts){const o=el('option',t);o.value=v;x.append(o);}}else{x.type=type;if(type==='number')x.step='any';}x.value=s[k]??(type==='select'?opts[0][0]:'');l.append(x);w.append(l);row.append(w);};
 make('value','Масса, кг','number');make('date','Дата','date');make('kind','Вид массы','select',choices(['actual','Фактическая'],['dry','Сухая']));make('comparable','Сопоставимо с текущим','select',tri);make('unintentional','Потеря непреднамеренная','select',tri);
 const b=el('button','Удалить');b.type='button';b.addEventListener('click',()=>{markModeEdited('clinical',true);row.remove();clearHistoryReview();invalidate();liveSafety();});row.append(b);rows.append(row);
}
add.addEventListener('click',()=>{markModeEdited('clinical',true);addHistory();clearHistoryReview();invalidate();liveSafety();});
for(const [k,l] of [['lowIntakeDays','Дней очень малого питания'],['negligibleDays','Дней практически без питания'],['reducedIntakeDays','Дней любого снижения питания относительно потребности'],['halfIntakeDays','Дней питания ≤50% потребности'],['lessThanHalfIntakeDays','Дней питания <50% потребности']])N(p,'nutrition.'+k,l);
nt(p,[['expectedLowIntake','Ожидается малое питание ≥5 дней'],['refeedingHistory','Алкоголь / препараты из NICE Box 1'],['poorAbsorptionOrCatabolism','Нарушенное всасывание / повышенные потери или катаболизм'],['assimilationImpaired','Нарушение усвоения пищи'],['inflammationCriterion','Воспаление как этиологический критерий']]);X(p,'nutrition.inflammationBasis','Основание оценки воспаления');
p=section('Дополнительно · GLIM 2026','Заполняйте только для выбранного уточнённого критерия потребления.');
nt(p,[['usualIntakeReviewed','Обычный рацион оценён'],['usualHalfLastWeek','≤ половины обычного рациона за последнюю неделю'],['intentionalDietReduction','Намеренное уменьшение рациона'],['severeNutritionImpact','Выраженные симптомы, влияющие на питание']]);N(p,'nutrition.usualReducedDays','Дней снижения обычного рациона');X(p,'nutrition.nutritionImpactBasis','Основание оценки симптомов');
p=section('5. Мышечная функция и состав тела','Динамометрия не заменяет измерение мышечной массы. Используйте применимые методики и референсы.',true);
observation(p,'asm','Аппендикулярная масса');observation(p,'grip','Сила хвата');observation(p,'chair5','Пять вставаний со стула');observation(p,'gait','Скорость ходьбы');observation(p,'sppb','SPPB');observation(p,'calf','Окружность голени');
S(p,'function.chairCompletion','Тест вставания',['completed','Завершён'],['not_completed','Не завершён']);
ft(p,[['referenceApplicable','Референсы мышечной функции применимы'],['symptoms','Есть клинические признаки снижения функции'],['riskCondition','Есть состояние риска саркопении'],['glimMassReferenceApplicable','Референс мышечной массы GLIM применим']]);
X(p,'function.glimMassBasis','Метод и основание референса GLIM');S(p,'function.glimMassMode','Референс массы GLIM',['ewgsop2','Применимый EWGSOP2'],['reviewed-cutoff','Отдельный проверенный порог']);
N(p,'function.glimMassCutoff','Отдельный порог GLIM');S(p,'function.glimMassCutoffUnit','Единица порога','kg','kg/m2');S(p,'function.glimMassComparison','Сравнение',['lt','Меньше'],['le','Меньше или равно']);
p=section('Дополнительно · саркопеническое ожирение и гериатрический скрининг','Референсы должны соответствовать популяции и методу. В учебном примере не заданы универсальные пороги.');
observation(p,'waist','Окружность талии');observation(p,'fatPct','Доля жировой ткани');
for(const [k,l,units,ops] of [['screenBMI','Скрининг по ИМТ',['kg/m2'],['ge','gt']],['screenWaist','Скрининг по талии',['cm'],['ge','gt']],['strength','Мышечная функция',['kg','s'],['lt','le','gt','ge']],['fat','Избыток жировой ткани',['%'],['gt','ge']],['muscle','Относительная масса ALM/W',['%'],['lt','le']]]){
 const row=el('div',null,'obs');row.append(el('strong',l));p.append(row);const q='sarcopenicObesity.'+k;
 N(row,q+'.cutoff','Порог');S(row,q+'.unit','Единица',...units);S(row,q+'.op','Сравнение',...ops.map(o=>[o,{lt:'<',le:'≤',gt:'>',ge:'≥'}[o]]));
 if(k==='strength')S(row,q+'.test','Тест',['grip','Сила хвата'],['chair5','Пять вставаний']);
 X(row,q+'.source','Источник референса');T(row,q+'.applicable','Применим');
}
T(p,'sarcopenicObesity.complications','Осложнения, клинически связанные с СО');N(p,'frailtyScreen.score','«Возраст не помеха», балл 0–7');D(p,'frailtyScreen.date','Дата скрининга');T(p,'frailtyScreen.usable','Результат скрининга пригоден');
p=section('Дополнительно · минеральный обмен и диализ','Заполняйте при соответствующей клинической задаче.');
for(const [k,l] of [['calciumTotal','Общий кальций'],['pth','Паратгормон'],['sodiumSerum','Сывороточный натрий'],['bicarbonate','Бикарбонат'],['urine24h','Диурез за 24 часа'],['pdAbsorbedEnergy','Усвоенная энергия диализата'],['hdPreviousPostMass','Масса после предыдущего ГД'],['pdNetUF24h','Чистая ультрафильтрация ПД за 24 часа']])observation(p,k,l);
for(const [k,l] of [['mineralContextReviewed','Минеральный обмен оценён'],['serialMineralsReviewed','Динамика Ca/P/ПТГ проверена'],['mineralMedicinesReviewed','Лекарственная терапия проверена'],['activeVitaminD','Приём активных аналогов витамина D'],['fluidContextReviewed','Волемия и потери оценены'],['pdEnergyReviewed','Вклад энергии диализата подтверждён']])T(p,'renalDetails.'+k,l);
T(p,'renalDetails.potassiumContextReviewed','Причины повышения калия, лечение и план контроля оценены');
controls.get('renalDetails.potassiumContextReviewed').wrap.append(el('small','Учитывайте динамику калия, препараты, кислотно-основное состояние, питание и потери. При изменении лечения оцените повторно. Программа не назначает коррекцию лекарств.','muted'));
S(p,'renalDetails.phosphorusRule','Источник правила фосфора',['RU-469_3-2024-text','КР РФ — основной текст'],['RU-469_3-2024-table18','КР РФ — таблица 18'],'KDIGO-2017','KDOQI-2020');S(p,'renalDetails.calciumRule','Источник правила кальция','KDOQI-2020-6.2.1');
for(const [k,l] of [['hdComparable','Взвешивания ГД сопоставимы'],['hdActualIsPredialysis','Фактическая масса перед ГД'],['pdSame24h','Диурез и УФ за одни 24 часа']])T(p,'volumeAssessment.'+k,l);
p=section('6. Выбор рекомендаций и подтверждение контекста','Условные ориентиры разных источников не усредняются.',true);
S(p,'context.renalSource','Белок и энергия',['RU-469_3-2024','Российские КР ХБП 2024'],'KDIGO-2024','KDOQI-2020',['KDIGO-2022-DM','KDIGO 2022 — диабет и ХБП']);
S(p,'context.electrolyteSource','Электролиты',['RU-469_3-2024','Российские КР ХБП 2024'],'KDIGO-2024',['KDIGO-2022-DM','KDIGO 2022 — диабет и ХБП']);S(p,'context.acrSource','Классификация ACR',['RU-469_3-2024','Российские КР ХБП 2024'],'KDIGO-2024');
T(p,'context.sourcesReviewed','Применимость выбранных источников проверена');T(p,'context.contextReviewed','Клинический контекст проверен');
const v=k=>controls.get(k)?.x.value??'';
function put(k,value){const f=controls.get(k);if(f)f.x.value=value==null?(f.kind==='select'&&Array.from(f.x.options).some(o=>o.value==='unknown')?'unknown':''):String(value);}
function unknown(...paths){for(const k of paths)put(k,'unknown');}
function clearHistoryReview(){applyInvalidationPlan(NeedsResearch.profileInvalidationPlan('massHistory.samples'));}
const invalidClinicalFields=new Set();
function clearClinicalFieldErrors(){
 for(const field of invalidClinicalFields){field.removeAttribute('aria-invalid');const ids=(field.getAttribute('aria-describedby')??'').split(/\s+/).filter(id=>id&&!id.startsWith('clinical-validation-'));if(ids.length)field.setAttribute('aria-describedby',ids.join(' '));else field.removeAttribute('aria-describedby');}
 invalidClinicalFields.clear();
}
function markClinicalFieldError(field,id){field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby',[...new Set([...(field.getAttribute('aria-describedby')??'').split(/\s+/).filter(Boolean),id])].join(' '));invalidClinicalFields.add(field);}
function invalidate(){clearClinicalFieldErrors();report=null;reportJump.hidden=true;document.body.classList.remove('printable');$('report').replaceChildren();$('report').hidden=true;$('print').disabled=true;$('status').textContent='Данные изменены. Выполните оценку заново.';}
const sections=[...groups.querySelectorAll(':scope > details')];
const nav=el('nav',null,'section-nav');nav.setAttribute('aria-label','Разделы клинической оценки');groups.before(nav);
const sectionTitles=['Пациент','Рост и масса','Расчётная масса','Функция почек и анализы','Питание и динамика массы','Критерии GLIM 2026','Мышечная функция','Состав тела и астения','Минеральный обмен и диализ','Источники и проверка'];
const navButtons=sections.map((section,i)=>{
 const summary=section.querySelector('summary');summary.addEventListener('click',e=>e.preventDefault());summary.tabIndex=-1;summary.id='clinical-section-title-'+i;section.id='clinical-section-'+i;
 const b=el('button',sectionTitles[i]??summary.textContent);b.type='button';b.dataset.section=String(i);b.setAttribute('aria-controls',section.id);b.addEventListener('click',()=>goToSection(i));nav.append(b);return b;
});
const batchPanels=[];
for(const i of [1,3,6,7,8]){
 const target=sections[i].querySelector('.fields'),panel=el('div',null,'batch-panel wide');
 panel.id='batch-'+i;panel.hidden=true;
 const heading=el('h3','Измерения одной даты'),hint=el('p','Укажите дату, если перечисленные измерения действительно выполнены в этот день и пригодны для оценки. Разные даты и непригодные измерения оформляйте отдельно.','muted');
 const row=el('div',null,'batch-actions'),label=el('label','Общая дата измерений'),date=el('input');date.type='date';date.id='batch-date-'+i;label.htmlFor=date.id;label.append(date);
 const apply=el('button','Подтвердить перечисленные измерения');apply.type='button';apply.id='batch-apply-'+i;apply.disabled=true;
 const list=el('ul',null,'batch-list');list.setAttribute('aria-live','polite');
 const feedback=el('p',null,'muted');feedback.setAttribute('role','status');
 row.append(label,apply);panel.append(heading,hint,row,list,feedback);target.append(panel);
 const b={i,target,panel,date,apply,list,feedback,keys:[]};batchPanels.push(b);
 date.addEventListener('input',()=>{markModeEdited('clinical',true);feedback.textContent='';updateBatchPanels();});
 apply.addEventListener('click',()=>{
  try{
   const a=readProfile(),keys=batchCandidates(b,a);
   if(keys.length===0)throw Error('No selected observations');
   const p=NeedsResearch.confirmObservationBatch(a,keys,date.value);
   for(const k of keys){put('observations.'+k+'.date',p.observations[k].date);put('observations.'+k+'.usable',p.observations[k].usable);}
   for(const k of keys)applyInvalidationPlan(NeedsResearch.profileInvalidationPlan('observations.'+k+'.usable'));
   markModeEdited('clinical',true);invalidate();conditional();liveSafety();
   feedback.textContent='Подтверждено измерений: '+keys.length+'. Клинические подтверждения, зависящие от измерений, необходимо проверить заново.';
  }catch(e){feedback.textContent='Не удалось подтвердить группу. Проверьте дату и сведения об измерениях.';updateBatchPanels();}
 });
}
function batchCandidates(b,a){
 const date=b.date.value;
 if(!date||!a.asOf||date>a.asOf)return [];
 return [...b.target.querySelectorAll('[data-observation]')].map(row=>row.dataset.observation).filter(k=>{
  const x=a.observations[k];
  if(!x||!Number.isFinite(x.value)||!x.unit||x.usable==='no'||x.date&&x.date!==date||x.date===date&&x.usable==='yes')return false;
  if(k==='asm'&&(!['DXA','BIA'].includes(x.method)||!['ASM','ASMI'].includes(x.metric))||k==='fatPct'&&!['DXA','BIA'].includes(x.method))return false;
  return true;
 });
}
function updateBatchPanels(){
 const a=readProfile();
 for(const b of batchPanels){
  const entered=[...b.target.querySelectorAll('[data-observation]')].map(row=>row.dataset.observation).filter(k=>a.observations[k]&&a.observations[k].usable!=='no');
  const keys=batchCandidates(b,a);b.keys=keys;
  b.panel.hidden=!entered.length;
  b.date.max=a.asOf||'';b.apply.disabled=!keys.length;
  b.apply.textContent=keys.length?'Подтвердить измерения ('+keys.length+')':'Подтвердить перечисленные измерения';
  b.list.replaceChildren();
  if(!b.date.value){b.list.append(el('li','Выберите общую дату, чтобы увидеть перечень.'));continue;}
  if(!keys.length){b.list.append(el('li','Нет измерений, подходящих для группового подтверждения.'));continue;}
  for(const k of keys){
   const x=a.observations[k],row=b.target.querySelector('[data-observation="'+k+'"]');
   b.list.append(el('li',row.querySelector('strong').textContent+': '+exact(x.value)+' '+unitText(x.unit)+(x.method?' · '+x.method:'')+(x.metric?' / '+x.metric:'')+(x.date?' · '+dateText(x.date):'')));
  }
 }
}
const primary=[0,1,3,4,6,9];
const next=el('button','Далее');next.type='button';next.id='nextSection';$('calculate').before(next);
const back=el('button','Назад');back.type='button';back.id='previousSection';next.before(back);
function showSection(i){
 sections.forEach((section,j)=>{section.open=i===j;navButtons[j].setAttribute('aria-current',i===j?'step':'false');});
 const prev=primary.filter(j=>j<i).at(-1),following=primary.find(j=>j>i);
 back.disabled=prev==null;next.disabled=following==null;
 back.setAttribute('aria-label',prev==null?'Предыдущий основной раздел': 'Назад: '+sectionTitles[prev]);
 next.setAttribute('aria-label',following==null?'Следующий основной раздел':'Далее: '+sectionTitles[following]);
}
function goToSection(i,path){
 if(!sections[i])return;
 showSection(i);
 const target=path&&controls.get(path)?.x;
 const dest=target&&target.getClientRects().length&&!target.disabled?target:sections[i].querySelector('summary');
 dest.focus({preventScroll:true});dest.scrollIntoView({block:'center'});
}
const reportJump=el('button','К результатам');reportJump.type='button';reportJump.id='clinicalReportJump';reportJump.hidden=true;reportJump.addEventListener('click',()=>focusReport());nav.append(reportJump);
function focusReport(){
 const r=$('report');if(r.hidden)return;
 r.tabIndex=-1;r.focus({preventScroll:true});r.scrollIntoView({block:'start'});
}
function reviewLink(label,path,index){
 const b=el('button',label,'review-link');b.type='button';
 const f=path&&controls.get(path),i=f?sections.indexOf(f.wrap.closest('details')):index;
 if(i<0||i==null)throw Error('Unknown review destination');
 b.dataset.reviewSection=String(i);if(path)b.dataset.reviewPath=path;
 b.addEventListener('click',()=>goToSection(i,path));return b;
}
next.addEventListener('click',()=>{const i=sections.findIndex(x=>x.open),j=primary.find(k=>k>i);if(j!=null)goToSection(j);});
back.addEventListener('click',()=>{const i=sections.findIndex(x=>x.open),j=primary.filter(k=>k<i).at(-1);if(j!=null)goToSection(j);});
for(const i of [2,5,7,8])navButtons[i].classList.add('supplementary');
sections.forEach((section,i)=>section.addEventListener('toggle',()=>navButtons[i].setAttribute('aria-current',section.open?'step':'false')));
function conditional(){
 const mode=v('historyMode');manual.hidden=mode!=='manual';series.hidden=mode!=='serial';
 for(const {key,metadata} of observationRows){const hidden=v('observations.'+key+'.value')==='';for(const wrap of metadata)wrap.hidden=hidden;}
 for(const k of ['pregnancy','lactation'])controls.get('demographics.'+k).wrap.hidden=v('demographics.sex')==='male';
 for(const [k,vis] of [['creatinineApplicable',['2021-cr','2021-cr-cys','ru-2009'].includes(v('context.egfrMethod'))],['creatinineStandardized',['2021-cr','2021-cr-cys','ru-2009'].includes(v('context.egfrMethod'))],['cystatinApplicable',['2012-cys','2021-cr-cys'].includes(v('context.egfrMethod'))],['cystatinStandardized',['2012-cys','2021-cr-cys'].includes(v('context.egfrMethod'))],['combinedApplicable',v('context.egfrMethod')==='2021-cr-cys'],['ru2009Applicable',v('context.egfrMethod')==='ru-2009']])controls.get('context.'+k).wrap.hidden=!vis;
 for(const k of ['glimMassCutoff','glimMassCutoffUnit','glimMassComparison'])controls.get('function.'+k).wrap.hidden=v('function.glimMassMode')!=='reviewed-cutoff';
 for(const k of ['pdAbsorbedEnergy','pdNetUF24h','hdPreviousPostMass'])document.querySelector('[data-observation="'+k+'"]').hidden=k==='hdPreviousPostMass'?v('context.modality')!=='hd':v('context.modality')!=='pd';
 const kValue=v('observations.potassium.value');
 controls.get('renalDetails.potassiumContextReviewed').wrap.hidden=!(kValue!==''&&Number(kValue)>5&&Number(kValue)<6&&v('context.electrolyteSource')==='RU-469_3-2024'&&['G3a','G3b','G4','G5','G5D'].includes(v('context.stage')));
 updateBatchPanels();
}
// The same observation-edit policy is shared with the clinical core.
// The shared core specifies all dependent resets, including currently
// hidden controls. The DOM only applies the plan and invalidates the report.
function applyInvalidationPlan(plan){
 for(const {path,value,preserve} of plan.resets){
  if(preserve!==undefined&&v(path)===preserve)continue;
  put(path,value);
 }
 if(plan.resetHistoryComparisons)for(const x of rows.querySelectorAll('[data-hist="comparable"],[data-hist="unintentional"]'))x.value='unknown';
}
const derivedLabels={negligibleDays:'Дней практически без питания',halfIntakeDays:'Дней питания не более половины потребности',lessThanHalfIntakeDays:'Дней питания менее половины потребности',loss3to6mPct:'Потеря массы за 3–6 месяцев'};
function showDerived(result){
 for(const key of Object.keys(derivedLabels)){
  const f=controls.get('nutrition.'+key);
  if(!f)continue;
  const prior=f.wrap.querySelector('.derived-hint');if(prior)prior.remove();
  f.x.removeAttribute('placeholder');f.x.removeAttribute('aria-describedby');
  const d=result?.derivedInputs?.find(x=>x.field==='nutrition.'+key);
  if(d&&f.x.value===''){
   f.x.placeholder='Рассчитано: '+d.value;
   const note=el('small','Рассчитано автоматически: '+d.value+'. '+d.basis,'derived-hint');
   note.id='derived-'+key;f.x.setAttribute('aria-describedby',note.id);f.wrap.append(note);
  }
 }
}
function liveSafety(){
 const box=$('liveSafety');
 if(!box)return;
 let message='';
 try{
  const a=readProfile(),result=NeedsResearch.reviewUnifiedProfile(a);
  showDerived(result);
  message=presentSafetyAlerts(result,a).map(alert=>alert.liveText).join('\n');
  if(result.assessments?.refeeding?.risk==='high')message+=(message?'\n':'')+'Высокий риск рефидинга. Обычная полная нутритивная цель не является начальным назначением.';
 }catch(e){showDerived(null);message='Не удалось проверить введённые данные. Оцените потенциально опасные результаты отдельно.';}
 if(box.textContent!==message)box.textContent=message;
 box.hidden=!message;
}
$('profile').addEventListener('input',e=>{
 const k=e.target.dataset.path;
 if(e.target.dataset.hist){markModeEdited('clinical',true);clearHistoryReview();invalidate();liveSafety();return;}
 if(!k)return;
 markModeEdited('clinical',true);invalidate();
 applyInvalidationPlan(NeedsResearch.profileInvalidationPlan(k));
 conditional();liveSafety();
});
function assign(o,path,value){const parts=path.split('.');let a=o;for(const k of parts.slice(0,-1))a=a[k]??(a[k]={});a[parts.at(-1)]=value;}
function readProfile(){
 const a={schema:NeedsResearch.SCHEMA,asOf:v('asOf'),demographics:{},context:{},observations:{},nutrition:{},function:{}};
 for(const [k,{x,kind,wrap}] of controls){
  if(k==='historyMode'||k==='asOf'||wrap.hidden||wrap.closest('[hidden]'))continue;
  const raw=x.value;if(raw==='')continue;
  const value=kind==='number'?Number(raw):raw;
  if(k.startsWith('observations.')&&v(k.split('.').slice(0,2).join('.')+'.value')==='')continue;
  if(k.startsWith('massPlan.')&&v(k.split('.').slice(0,2).join('.')+'.kind')==='unknown')continue;
  if(k.startsWith('sarcopenicObesity.')&&k.split('.').length===3&&!v(k.split('.').slice(0,2).join('.')+'.cutoff'))continue;
  if(k.startsWith('frailtyScreen.')&&!v('frailtyScreen.score'))continue;
  if(k==='sarcopenicObesity.complications'&&raw==='unknown')continue;
  if(k.startsWith('volumeAssessment.')&&raw==='unknown')continue;
  if(k==='observations.asm.quantity'&&raw==='unknown')continue;
  if(k.startsWith('function.glimMassCutoff')&&v('function.glimMassMode')!=='reviewed-cutoff'||k==='function.glimMassComparison'&&v('function.glimMassMode')!=='reviewed-cutoff')continue;
  assign(a,k,value);
 }
 if(v('demographics.sex')==='male'){a.demographics.pregnancy='no';a.demographics.lactation='no';}
 if(v('historyMode')==='serial'){
  a.massHistory??={coverage:{},reviewDate:null};a.massHistory.samples=[];
  for(const row of rows.children){const o={unit:'kg'};for(const x of row.querySelectorAll('[data-hist]'))o[x.dataset.hist]=x.dataset.hist==='value'?(x.value===''?null:Number(x.value)):x.value;a.massHistory.samples.push(o);}
 }
 return a;
}
function clear(){
 for(const [k,f] of controls){if(f.kind==='select')f.x.selectedIndex=0;else f.x.value='';}
 for(const b of batchPanels){b.date.value='';b.feedback.textContent='';}
 put('asOf',today());rows.replaceChildren();example=false;markModeEdited('clinical',false);$('demoNotice').hidden=true;conditional();invalidate();showSection(0);liveSafety();$('status').textContent='Введите сведения.';
}
function loadExample(){
 clear();example=true;$('demoNotice').hidden=false;
 const load=(o,path='')=>{for(const [k,val] of Object.entries(o)){const n=path?path+'.'+k:k;if(val&&typeof val==='object')load(val,n);else put(n,val);}};
 load(EXAMPLE);if(!EXAMPLE.function.glimMassMode)put('function.glimMassMode','ewgsop2');put('historyMode','manual');conditional();invalidate();liveSafety();$('status').textContent='Загружен синтетический профиль. Нажмите «Оценить».';
}
const names={protein:'Белок',energy:'Энергия',sodium:'Натрий',potassium:'Калий',phosphorus:'Фосфор',calcium:'Кальций',water:'Жидкость',fat:'Жиры',carbs:'Углеводы',fiber:'Пищевые волокна',vitamins:'Витамины',minerals:'Прочие минералы'};
const states={candidate:'Условный ориентир',missing:'Не хватает данных',review:'Индивидуальная оценка',conflict:'Противоречие',blocked:'Расчёт недоступен',urgent:'Срочная оценка',review_urgent_observation:'Срочно проверить результат',not_applicable:'Неприменимо',reference:'Условный коэффициент'};
const fmt=n=>typeof n==='number'&&Number.isFinite(n)?new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n):'—';
const exact=n=>typeof n==='number'&&Number.isFinite(n)?String(n).replace('.',','):'—';
const dateText=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)?x.split('-').reverse().join('.'):x||'не указана';
const unitText=x=>({cm:'см',kg:'кг',s:'с','m/s':'м/с','mmol/L':'ммоль/л','g/L':'г/л','mg/L':'мг/л','mL/24h':'мл/24 ч','kcal/24h':'ккал/24 ч','pg/mL':'пг/мл',points:'баллы','mL/min/1.73m2':'мл/мин/1,73 м²','umol/L':'мкмоль/л','mg/dL':'мг/дл','mg/g':'мг/г','mg/mmol':'мг/ммоль','kg/m2':'кг/м²'}[x]??x??'');
function range(x){if(typeof x.min==='number'&&typeof x.max==='number')return (x.min===x.max?fmt(x.min):fmt(x.min)+'–'+fmt(x.max))+' '+(x.unit??'');if(typeof x.max==='number')return (x.maxExclusive?'< ':'≤ ')+fmt(x.max)+' '+(x.unit??'');if(typeof x.min==='number')return '≥ '+fmt(x.min)+' '+(x.unit??'');return '—';}
const assessNames={refeeding:'Риск рефидинга (NICE)',glim:'Недостаточность питания (GLIM)',sarcopenia:'Саркопения',massHistory:'Динамика массы',massPlan:'Расчётные массы',sarcopenicObesity:'Саркопеническое ожирение',frailty:'Гериатрический скрининг',volume:'Водный баланс при диализе',renal:'Почечная оценка'};
const assessmentLabels={high:'Высокий риск',incomplete:'Недостаточно данных',not_met:'Критерии высокого риска не выполнены',invalid:'Некорректные данные',unsupported:'Вне области пилота',screening_negative:'Скрининг отрицательный',screening_conflict:'Скрининг противоречит выявленным признакам',screening_required:'Нужен скрининг',criteria_met:'Критерии выявлены',criteria_not_met:'Критерии не выявлены',method_required:'Уточните методику',low_strength_not_demonstrated:'Снижение силы не выявлено',probable_not_confirmed:'Вероятная саркопения, не подтверждена',probable_mass_unknown:'Вероятная саркопения, масса не уточнена',confirmed_criteria_met:'Критерии саркопении выявлены',severe_criteria_met:'Критерии тяжёлой саркопении выявлены',confirmed_severity_unknown:'Критерии выявлены, тяжесть не установлена',low_mass_strength_not_demonstrated:'Снижена масса, снижение силы не выявлено',strength_unknown:'Сила не оценена',moderate_supported:'Признаки умеренной степени',severe_supported:'Признаки тяжёлой степени',ungraded:'Тяжесть не определена',reviewed:'История проверена',partial:'Неполная история',screen_negative:'Скрининг отрицательный',probable_prefrailty:'Вероятная преастения',probable_frailty:'Вероятная астения',within_ru_reference:'В пределах ориентира КР РФ',above_ru_reference:'Выше ориентира КР РФ',negative_change_review:'Отрицательная динамика — уточнить',measured_removal:'Измеренное удаление жидкости',not_applicable:'Неприменимо',research_only:'Исследовательская оценка'};
// Nutrient navigation uses structured core reason codes and field paths.
// Validation navigation uses indexed issue metadata, not localized error text.
// Links never change data, applicability or safety decisions.
function observationDestination(a,key){
 const x=a.observations[key];
 if(!x)return 'observations.'+key+'.value';
 if(!x.unit)return 'observations.'+key+'.unit';
 if(!x.date)return 'observations.'+key+'.date';
 if(x.usable!=='yes')return 'observations.'+key+'.usable';
 return 'observations.'+key+'.value';
}
function reviewDestinations(a,y){
 const findings=new Map();
 const add=(label,path,index)=>{
  if(path&&!controls.has(path))return;
  const key=path??'section-'+index;if(!findings.has(key))findings.set(key,{label,path,index});
 };
 const risk=y.assessments?.refeeding;
 // Only use unresolved criteria in the core; if risk is already high,
 // show the clinical warning rather than suggesting more data as a cure.
 if(risk?.risk==='incomplete'){
  const missing=new Set(risk.missing??[]);
  if(missing.has('bmi_lt16')||missing.has('bmi_lt18_5'))add('Рост, масса и пригодность ИМТ',null,1);
  if(missing.has('loss_gt15')||missing.has('loss_gt10'))add('История непреднамеренной потери массы','historyMode',4);
  if(missing.has('intake_gt10')||missing.has('intake_gt5'))add('Длительность очень малого питания','nutrition.lowIntakeDays',4);
  if(missing.has('alcohol_drugs'))add('Алкоголь и препараты по NICE','nutrition.refeedingHistory',4);
  if(missing.has('low_electrolytes'))for(const [key,label] of [['potassium','Калий'],['phosphate','Фосфат'],['magnesium','Магний']]){
   const x=y.observations?.[key];if(!x?.applicable||x.lowerRef==null||a.context.labsReviewed!=='yes'){
    const path=x?.applicable&&x.lowerRef==null?'observations.'+key+'.lowerRef':x?.applicable&&a.context.labsReviewed!=='yes'?'context.labsReviewed':observationDestination(a,key);
    add(path==='context.labsReviewed'?'Проверить лабораторные данные':label+': измерение и референс',path,3);
   }
  }
 }
 if(risk?.risk==='not_met'&&risk.ordinaryTargetsBlocked&&!risk.nutritionSupportAssessment){
  for(const [key,label] of [['expectedLowIntake','Ожидаемое малое питание'],['poorAbsorptionOrCatabolism','Всасывание, потери и катаболизм'],['negligibleDays','Длительность практически полного отсутствия питания']])
   if((a.nutrition[key]==null||a.nutrition[key]==='unknown')&&!y.derivedInputs?.some(x=>x.field==='nutrition.'+key))add(label,'nutrition.'+key,4);
 }
 const reviewLabels={'context.sourcesReviewed':'Проверить выбранные рекомендации','context.contextReviewed':'Проверить клинический контекст'};
 for(const x of Object.values(y.nutrients??{}))if(x.reasonCode==='context.review_required'){
  for(const path of x.reviewFields??[])if(reviewLabels[path])add(reviewLabels[path],path,9);
 }
 return [...findings.values()];
}
function nutrientReviewLink(key,x,a){
 if(!['missing','review','conflict'].includes(x.status))return null;
 const field=x.reviewFields?.find(p=>controls.has(p));
 switch(x.reasonCode){
  case 'mass.required':case 'mass.conflict':return reviewLink('Проверить расчётную массу',null,1);
  case 'mass.method_review_required':return field?reviewLink('Уточнить основание расчётной массы',field):null;
  case 'renal.function_required':case 'renal.stage_conflict':return reviewLink('Проверить функцию почек',null,3);
  case 'nutrition.muscle_assessment_required':return reviewLink('Оценка мышечной функции',null,6);
  case 'nutrition.sarcopenic_obesity_assessment_required':case 'nutrition.frailty_assessment_required':return reviewLink('Состав тела и астения',null,7);
  case 'renal.potassium_required':return x.reviewObservation==='potassium'?reviewLink('Проверить калий',observationDestination(a,x.reviewObservation),3):null;
  case 'renal.mineral_context_required':case 'renal.mineral_reference_required':return reviewLink('Минеральный обмен',null,8);
  case 'renal.active_vitamin_d_required':return field?reviewLink('Уточнить терапию',field):null;
  case 'renal.potassium_context_required':return field?reviewLink('Оценить причины повышения калия и лечение',field):null;
  case 'renal.fluid_context_required':return reviewLink('Водный баланс',null,8);
  case 'renal.phosphorus_rule_required':return field?reviewLink('Источник правила фосфора',field):null;
  case 'renal.calcium_rule_required':return field?reviewLink('Источник правила кальция',field):null;
  default:return null;
 }
}
function sharedNutrientReasons(nutrients){
 const groups=new Map();
 for(const x of Object.values(nutrients??{})){
  if(!['blocked','missing','conflict'].includes(x.status)||!x.reason)continue;
  const key=JSON.stringify([x.status,x.reason,x.source??null]);
  if(!groups.has(key))groups.set(key,{status:x.status,reason:x.reason,source:x.source,count:0});
  groups.get(key).count++;
 }
 const shared=new Map();
 for(const [key,g] of groups)if(g.count>=3)shared.set(key,{...g,id:shared.size+1});
 return shared;
}
function render(a,y){
 clearClinicalFieldErrors();
 const r=$('report');r.replaceChildren();r.hidden=false;r.append(el('h1','Исследовательская нутритивная оценка'));r.setAttribute('aria-label','Результаты клинической оценки');
 if(example)r.append(el('div','Синтетический учебный пример. Не использовать как данные пациента.','sample-label'));
 r.append(el('p','Дата оценки: '+dateText(a.asOf)+' · Возраст: '+(a.demographics.age??'не указан')+' · ХБП: '+(a.context.stage==='unknown'?'стадия не уточнена':a.context.stage??'стадия не указана')+' · '+({none:'без диализа',hd:'гемодиализ',pd:'перитонеальный диализ',transplant:'трансплантация',unknown:'лечение не уточнено'}[a.context.modality]??'лечение не уточнено')+'. Не является назначением лечения.','muted'));
 const sourceMap=new Map();
 function sourceRef(source){
  if(typeof source!=='string'||!source.trim())return '';
  if(!sourceMap.has(source))sourceMap.set(source,sourceMap.size+1);
  return ' ['+sourceMap.get(source)+']';
 }
 for(const alert of presentSafetyAlerts(y,a))r.append(el('div',(states[alert.status]??'Предупреждение')+': '+alert.reason+sourceRef(alert.source),'urgent'));
 const refeed=y.assessments?.refeeding;
 if(refeed?.risk==='high')r.append(el('div','Высокий риск рефидинга. Обычная полная нутритивная цель не является начальным назначением.'+sourceRef(refeed.source),'urgent'));
 if(y.errors?.length){
  const x=el('div',null,'clinical-errors'),ul=el('ul');x.append(el('h2','Проверьте исходные сведения'));
  const byIndex=new Map((y.validationIssues??[]).map(issue=>[issue.index,issue]));
  const shown=new Set();
  for(const [index,error] of y.errors.entries()){
   const paths=byIndex.get(index)?.fields??[],key=JSON.stringify([error,paths]);if(shown.has(key))continue;shown.add(key);
   const li=el('li',error);li.id='clinical-validation-'+index;
   for(const path of paths){const f=controls.get(path);if(f){markClinicalFieldError(f.x,li.id);const label=f.wrap.querySelector('label').textContent;li.append(reviewLink('Проверить: '+label,path));}}
   ul.append(li);
  }
  x.append(ul);r.append(x);
 }
 const reportActions=el('div',null,'report-actions screen-only');
 const edit=el('button','К исходным данным');edit.type='button';edit.addEventListener('click',()=>goToSection(sections.findIndex(x=>x.open)));reportActions.append(edit);
 const reportPrint=el('button','Печать отчёта');reportPrint.type='button';reportPrint.disabled=Boolean(y.errors?.length);reportPrint.addEventListener('click',()=>$('print').click());reportActions.append(reportPrint);r.append(reportActions);
 const available=['energy','protein','sodium','potassium','phosphorus','calcium','water'].filter(k=>y.nutrients?.[k]?.status==='candidate');
 if(available.length){
  const overview=el('section',null,'clinical-overview screen-only');overview.setAttribute('aria-label','Доступные условные ориентиры');
  overview.append(el('h2','Доступные условные ориентиры'),el('p',(available.length>3?'Показаны 3 из '+available.length+' числовых ориентиров. ':'')+'Условия применимости и ограничения приведены в таблице.','muted'));
  const values=el('div',null,'clinical-values');
  for(const k of available.slice(0,3)){const item=el('div');item.dataset.overviewNutrient=k;item.append(el('span',names[k]),el('strong',range(y.nutrients[k])));values.append(item);}
  overview.append(values);r.append(overview);
 }
 const destinations=reviewDestinations(a,y);
 if(destinations.length){
  const box=el('section',null,'clinical-review screen-only');box.append(el('h2','Что уточнить'));
  box.append(el('p','Эти переходы ведут к сведениям, которые требуют проверки. Заполнение отдельных полей не гарантирует доступность расчёта.','muted'));
  const links=el('div',null,'review-links');
  for(const d of destinations)links.append(reviewLink(d.label,d.path,d.index));
  box.append(links);r.append(box);
 }
 const renal=y.assessments?.renal;
 const measurements=['ИМТ: '+fmt(y.bmi)+' кг/м²'];
 if(y.egfr!=null)measurements.push('рСКФ (расчёт): '+fmt(y.egfr)+' мл/мин/1,73 м²');
 if(renal?.measurements?.reportedEgfr!=null)measurements.push('рСКФ (лаборатория): '+exact(renal.measurements.reportedEgfr)+' мл/мин/1,73 м²');
 if(y.category)measurements.push('Категория по рСКФ: '+y.category);
 if(renal?.acrCategory)measurements.push('Альбуминурия: '+renal.acrCategory);
 r.append(el('p',measurements.join(' · '),'measurement-summary'));
 const candidates=Object.values(y.nutrients??{}).filter(x=>x.status==='candidate').length;
 r.append(el('h2','Нутритивные ориентиры'));
 if(!candidates)r.append(el('p','Индивидуальные числовые ориентиры пока недоступны. Основания приведены ниже.'));
 const shared=sharedNutrientReasons(y.nutrients);
 if(shared.size){
  const block=el('section',null,'shared-reasons');block.append(el('h3','Общие ограничения'));
  const list=el('ol');
  for(const g of shared.values()){const li=el('li',g.reason+sourceRef(g.source));li.id='clinical-reason-'+g.id;li.value=g.id;list.append(li);}
  block.append(list);r.append(block);
 }
 const table=el('table'),head=el('thead'),hr=el('tr');table.className='nutrient-table';table.setAttribute('role','table');head.setAttribute('role','rowgroup');hr.setAttribute('role','row');
 for(const l of ['Показатель','Ориентир','Статус и основание']){const th=el('th',l);th.scope='col';th.setAttribute('role','columnheader');hr.append(th);}head.append(hr);table.append(head);const tb=el('tbody'),notImplemented=[];tb.setAttribute('role','rowgroup');
 for(const [k,x] of Object.entries(y.nutrients??{})){
  if(['fat','carbs','fiber','vitamins','minerals'].includes(k)&&x.status==='review'&&!x.source&&x.reasonCode==='rule.not_implemented'){notImplemented.push(names[k]);continue;}
  const tr=el('tr');tr.dataset.nutrient=k;tr.dataset.state=x.status;
  const value=el('td',x.status==='candidate'?range(x):'—');
  const c=el('td');c.append(el('span',states[x.status]??x.status,'nutrient-state'));c.setAttribute('role','cell');
  const common=shared.get(JSON.stringify([x.status,x.reason,x.source??null]));
  if(common)c.append(el('small','Основание '+common.id));
  else c.append(el('small',x.reason+sourceRef(x.source)));
  const basis=[];if(x.mass!=null)basis.push('Масса: '+fmt(x.mass)+' кг');if(y.perKg?.[k])basis.push('Коэффициент: '+range(y.perKg[k]));
  if(basis.length)c.append(el('small',basis.join(' · ')));
  if(x.massSelection?.reference)c.append(el('small',x.massSelection.reference));
  if(x.sourceReference?.kind==='clinical_rule'&&['review','conflict'].includes(x.status)){
   const sr=x.sourceReference;
   c.append(el('small','Справочно по выбранной рекомендации: '+range(sr)+sourceRef(sr.source)+'; не индивидуальная цель.','source-reference'));
  }
  const link=common?null:nutrientReviewLink(k,x,a);if(link)c.append(link);
  const name=el('td',names[k]??k);tr.setAttribute('role','row');name.setAttribute('role','rowheader');value.setAttribute('role','cell');tr.append(name,value,c);tb.append(tr);
 }
 table.append(tb);r.append(table);
 if(notImplemented.length)r.append(el('p','Пока не рассчитываются: '+notImplemented.map(x=>x.toLowerCase()).join(', ')+'.','muted'));
 if(a.context.modality==='pd'&&y.nonDialysateEnergy){const x=y.nonDialysateEnergy;r.append(el('h2','Энергия без вклада диализата'),el('p',(x.status==='candidate'?range(x):states[x.status]??x.status)+sourceRef(x.source)),el('p',x.reason,'muted'));}
 if(y.reconciliation?.length){
  const block=el('section',null,'clinical-review');block.append(el('h2','Что требует клинического согласования'));
  const list=el('ul');
  for(const d of y.reconciliation){
   const label=d.affected.map(k=>names[k]??k).join(', ');
   const item=el('li',label+': '+d.reason+sourceRef(d.source));
   if(d.alternatives?.length){
    const detail=el('ul',null,'reconciliation-alternatives');
    for(const a of d.alternatives){
     if(a.kind==='conditional_rule')detail.append(el('li',(names[a.nutrient]??a.nutrient)+': справочно по выбранному правилу '+range(a.reference)+sourceRef(a.reference.source)+'. '+a.condition+' Не индивидуальная цель.'));
     else if(a.kind==='clinical_consideration')detail.append(el('li',a.reason+sourceRef(a.source)));
    }
    item.append(detail);
   }
   list.append(item);
  }
  block.append(list);r.append(block);
 }
 r.append(el('h2','Клинические оценки'));
 const assessments=el('div',null,'assessment-results');
 for(const [key,z] of Object.entries(y.assessments??{})){
  if(key==='renal'||key==='massPlan')continue;
  const box=el('div',null,'assessment-row'),code=z.assessment??z.risk??z.status;
  box.append(el('h3',assessNames[key]??key),el('p',(assessmentLabels[code]??code??'—')+sourceRef(z.source)));
  if(z.severity&&z.severity.status!=='not_applicable')box.append(el('p',(assessmentLabels[z.severity.status]??z.severity.status)+sourceRef(z.severity.source)),...(z.severity.limitations??[]).map(x=>el('p',x,'muted')));
  if(key==='massHistory')box.append(el('p','Потеря за 6 мес.: '+fmt(z.lossWithin6mPct)+' %; ранее 6 мес.: '+fmt(z.lossBeyond6mPct)+' %.'));
  if(z.observations?.interdialyticGain){const g=z.observations.interdialyticGain;box.append(el('p','Междиализная прибавка: '+fmt(g.kg)+' кг ('+fmt(g.percent)+' % сухой массы).'));}
  if(z.observations?.measuredRemoval)box.append(el('p','Измеренное удаление жидкости: '+fmt(z.observations.measuredRemoval.value)+' мл/24 ч.'));
  for(const note of [...new Set([...(z.notes??[]),...(z.errors??[])])])box.append(el('p',note,'muted'));
  assessments.append(box);
 }
 r.append(assessments);
 for(const n of [...new Set([...(renal?.notes??[]),...(y.notes??[])])])r.append(el('p',n,'muted'));
 if(y.derivedInputs?.length){
  r.append(el('h2','Вычислено по введённым сведениям'));
  const list=el('ul',null,'derived-report');
  for(const d of y.derivedInputs){const key=d.field.split('.').at(-1);list.append(el('li',(derivedLabels[key]??key)+': '+d.value+(key.endsWith('Pct')?' %':' дн.')+'. '+d.basis));}
  r.append(list);
 }
 r.append(el('h2','Исходные измерения'));
 const obsNames={height:'Рост',actualMass:'Фактическая масса',dryMass:'Сухая масса',clinicianMass:'Индивидуально выбранная масса',creatinine:'Креатинин',cystatin:'Цистатин C',reportedEgfr:'Лабораторная рСКФ',acr:'Альбумин-креатининовое отношение',potassium:'Калий',phosphate:'Фосфат',magnesium:'Магний',serumAlbumin:'Альбумин',asm:'Аппендикулярная масса',grip:'Сила хвата',chair5:'Пять вставаний',gait:'Скорость ходьбы',sppb:'SPPB',calf:'Окружность голени',waist:'Талия',fatPct:'Доля жировой ткани',calciumTotal:'Общий кальций',pth:'Паратгормон',sodiumSerum:'Сывороточный натрий',bicarbonate:'Бикарбонат',urine24h:'Суточный диурез',pdAbsorbedEnergy:'Энергия диализата',hdPreviousPostMass:'Масса после предыдущего ГД',pdNetUF24h:'Чистая ультрафильтрация ПД'};
 const ot=el('table'),oh=el('tr');ot.className='measurements-table';for(const l of ['Показатель','Значение','Дата и пригодность'])oh.append(el('th',l));const ohead=el('thead');ohead.append(oh);ot.append(ohead);const ob=el('tbody');
 for(const [k,x] of Object.entries(a.observations)){
  const row=el('tr'),value=el('td',exact(x.value)+' '+(x.unit==='points'?'балл.':unitText(x.unit))),use=el('td',dateText(x.date));
  if(x.method)value.append(el('small',[x.method,x.metric,x.quantity].filter(Boolean).join(' · ')));
  if(x.lowerRef!=null&&x.upperRef!=null)value.append(el('small','Референс: '+exact(x.lowerRef)+'–'+exact(x.upperRef)));else if(x.lowerRef!=null)value.append(el('small','Нижняя граница: '+exact(x.lowerRef)));else if(x.upperRef!=null)value.append(el('small','Верхняя граница: '+exact(x.upperRef)));
  use.append(el('small',y.observations?.[k]?.applicable?'Пригодность подтверждена':'Пригодность не подтверждена'));
  row.append(el('td',obsNames[k]??k),value,use);ob.append(row);
 }
 ot.append(ob);r.append(ot);
 if(sourceMap.size){r.append(el('h2','Методические источники'));const src=el('ol',null,'sources');for(const [source,i] of sourceMap){const li=el('li',source);li.value=i;src.append(li);}r.append(src);}
 const details=el('details');details.className='technical';details.append(el('summary','Технический протокол (JSON)'));const pre=el('pre',JSON.stringify({input:a,output:y},null,2));details.append(pre);r.append(details);
 r.append(el('small','Версия ядра SHA-256: '+BUILD.version+' · Коммит: '+BUILD.commit+' · Исследовательский прототип.','version-info'));
}
$('profile').addEventListener('submit',e=>{e.preventDefault();invalidate();try{const a=readProfile(),y=NeedsResearch.reviewUnifiedProfile(a);render(a,y);report=y;$('print').disabled=Boolean(y.errors?.length);document.body.classList.toggle('printable',!$('print').disabled);$('status').textContent='Оценка выполнена. Проверьте ограничения и предупреждения.';reportJump.hidden=false;focusReport();}catch(err){invalidate();const status=$('status');status.textContent='Не удалось сформировать отчёт. Введённые сведения сохранены на экране. Повторите оценку.';status.tabIndex=-1;status.focus();console.error('Clinical report generation failed');}});
$('print').addEventListener('click',()=>{if(report&&!$('print').disabled)window.print();});
$('demo').addEventListener('click',()=>{
 if(!confirmClear('clinical','Заменить введённые или изменённые сведения синтетическим примером?'))return;
 loadExample();$('profile').requestSubmit();
});
function isNeedsWebRoute(protocol,pathname){return ['https:','http:'].includes(protocol)&&/^\/tools\/needs\/runtime\/\d+\.\d+\.\d+\/(?:index\.html)?$/.test(pathname);}
if(isNeedsWebRoute(location.protocol,location.pathname))$('backToTools').hidden=false;
$('reset').addEventListener('click',()=>{if(confirmClear('clinical','Очистить клиническую анкету и удалить текущий отчёт?'))clear();});
function switchMode(mode){
 document.body.dataset.mode=mode;
 for(const [name,id] of [['healthy','healthyTab'],['clinical','clinicalTab'],['phys','physTab']]){
  $(name).hidden=name!==mode;$(id).setAttribute('aria-pressed',String(name===mode));
 }
 if(mode==='phys'&&!$('physFrame').hasAttribute('srcdoc'))$('physFrame').srcdoc=STABLE;
}
$('healthyTab').addEventListener('click',()=>switchMode('healthy'));
$('clinicalTab').addEventListener('click',()=>switchMode('clinical'));
$('physTab').addEventListener('click',()=>switchMode('phys'));
switchMode('healthy');
clear();
