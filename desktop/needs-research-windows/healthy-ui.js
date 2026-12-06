// Healthy needs: no clinical input required. No storage or network.
(() => {
 const h=id=>document.getElementById(id);
 const form=h('healthyForm'),output=h('healthyReport'),empty=h('healthyEmpty'),print=h('healthyPrint'),status=h('healthyStatus');
 for(const field of form.querySelectorAll('input,select')){field.id='healthy-'+field.name;const hint=field.closest('label').querySelector('small');if(hint){hint.id=field.id+'-hint';field.setAttribute('aria-describedby',hint.id);}}
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const f=n=>form.elements.namedItem(n);
 const num=n=>f(n).value===''?null:Number(f(n).value);
 const read=()=>({age:num('age'),sex:f('sex').value,heightCm:num('heightCm'),massKg:num('massKg'),activity:f('activity').value,scope:f('scope').value,climate:f('climate').value});
 const fmt=(n,d=0)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d,minimumFractionDigits:0}).format(n);
 const interval=x=>fmt(x.min,2)+'–'+fmt(x.max,2);
 function invalidate(){
  output.replaceChildren();output.hidden=true;empty.hidden=false;print.disabled=true;document.body.classList.remove('healthy-printable');
  status.textContent='Данные изменились. Выполните расчёт.';
  for(const field of form.querySelectorAll('[aria-invalid]')){field.removeAttribute('aria-invalid');const hint=field.closest('label').querySelector('small:not(.field-error)');if(hint)field.setAttribute('aria-describedby',hint.id);else field.removeAttribute('aria-describedby');}
  for(const error of form.querySelectorAll('.field-error'))error.remove();
 }
 function render(p,r){
  output.hidden=false;empty.hidden=true;
  const heading=node('h2',r.status==='estimate'?'Суточные ориентиры':'Уточните исходные данные');heading.id='healthyResultTitle';output.append(heading);
  if(r.bmi!==null)output.append(node('p','ИМТ: '+fmt(r.bmi,3)+' кг/м²','muted'));
  if(r.status!=='estimate'){
   const list=node('ul',null,'healthy-issues');
   for(const [i,issue] of r.issues.entries()){
    const field=f(issue.field),li=node('li');
    if(field){const link=node('a',issue.message);link.href='#'+field.id;link.addEventListener('click',e=>{e.preventDefault();field.focus();});li.append(link);field.setAttribute('aria-invalid','true');const error=node('span',issue.message,'field-error');error.id=field.id+'-error-'+i;field.after(error);field.setAttribute('aria-describedby',[field.getAttribute('aria-describedby'),error.id].filter(Boolean).join(' '));}
    else li.textContent=issue.message;list.append(li);
   }
   output.append(list);if(r.issues.some(x=>x.field==='scope'&&p.scope==='no'||x.field==='age')){const b=node('button','Открыть справочник норм');b.type='button';b.addEventListener('click',()=>h('physTab').click());output.append(b);}status.textContent='Уточните исходные данные.';
   return;
  }
  output.append(node('p','Поддержание текущей массы тела · '+p.age+' лет · '+(p.sex==='male'?'мужчина':'женщина')+' · '+fmt(p.heightCm,1)+' см · '+fmt(p.massKg,2)+' кг · КФА '+fmt(r.pal,1),'muted'));
  const tiles=node('div',null,'healthy-tiles');
  for(const [key,label,unit] of [['energy','Энергия','ккал'],['protein','Белки','г'],['fat','Жиры','г'],['carbs','Углеводы','г']]){
   const cell=node('div');cell.dataset.healthyResult=key;
   cell.append(node('span',label),node('strong',r[key]===null?'—':fmt(r[key])),node('small',unit+'/сут'));tiles.append(cell);
  }
  output.append(tiles);
  if(r.protein!==null){
   const shares=[['protein','Белки'],['fat','Жиры'],['carbs','Углеводы']].map(([key,label])=>({key,label,value:r.shares[key]}));
   if(shares.every(x=>Number.isFinite(x.value)&&x.value>=0)&&shares.some(x=>x.value>0)){
    const distribution=node('section',null,'macro-distribution');distribution.append(node('h3','Доли энергии'));
    const track=node('div',null,'macro-track');track.setAttribute('aria-hidden','true');
    const legend=node('div',null,'macro-legend');
    for(const x of shares){const part=node('span');part.dataset.macro=x.key;part.style.flexGrow=String(x.value);track.append(part);
     const item=node('span',null,'macro-label');item.dataset.macro=x.key;item.append(node('span',x.label),node('strong',fmt(x.value,1)+'%'));legend.append(item);}
    distribution.append(track,legend);output.append(distribution);
   }
  }
  const water=node('div',null,'healthy-water');
  for(const [key,label,desc] of [['drinks','Вода и напитки','Табличный ориентир МР, без воды из твёрдой пищи.'],['totalWater','Вода из всех источников','Оценка по энергозатратам; включает воду из пищи, напитков и жидких блюд. Не прибавлять к объёму напитков.']]){
   const cell=node('div');cell.dataset.healthyResult=key;
   cell.append(node('h3',label),node('strong',r[key]?interval(r[key])+' л/сут':'—'),node('p',desc,'muted'));water.append(cell);
  }
  output.append(water);if(r.waterReason)output.append(node('p',r.waterReason,'muted'));
  output.append(node('p','Пищевые волокна: '+interval(r.fiber)+' г/сут.'));
  for(const n of r.notes)output.append(node('p',n,'muted'));
  const more=node('details',null,'healthy-method');more.append(node('summary','Как получен результат'));
  more.append(node('p','Энергозатраты в покое: '+fmt(r.restingEnergy)+' ккал/сут. Умножены на КФА '+fmt(r.pal,1)+'. Коэффициенты для макронутриентов: 4, 9 и 4 ккал/г.'));
  for(const s of Object.values(r.method))more.append(node('p',s,'muted'));
  const printMethod=node('section',null,'print-method');printMethod.append(node('h3','Методика и источники'));for(const child of more.children)if(child.tagName!=='SUMMARY')printMethod.append(child.cloneNode(true));
  output.append(more,printMethod,node('p','Витамины, минералы и нормативы для других возрастных и физиологических групп пока доступны отдельно.','muted'));const reference=node('button','Открыть справочник норм');reference.type='button';reference.addEventListener('click',()=>h('physTab').click());output.append(reference);
  const actions=node('div',null,'report-actions screen-only personal-report-actions'),edit=node('button','К исходным данным'),printResult=node('button','Печать отчёта');
  edit.type=printResult.type='button';edit.addEventListener('click',()=>f('age').focus());printResult.addEventListener('click',()=>print.click());actions.append(edit,printResult);output.append(actions);
  output.append(node('small','VesninMed · Исследовательская версия · '+BUILD.commit,'version-info'));
  status.textContent='Расчёт выполнен.';print.disabled=false;document.body.classList.add('healthy-printable');
 }
 form.addEventListener('input',()=>{markModeEdited('healthy',true);invalidate();});
 form.addEventListener('submit',e=>{e.preventDefault();invalidate();try{const p=read();render(p,NeedsResearch.reviewHealthyNeeds(p));output.focus({preventScroll:true});output.scrollIntoView({block:'nearest'});}catch(err){invalidate();status.textContent='Не удалось сформировать результат. Введённые сведения сохранены. Повторите расчёт.';status.tabIndex=-1;status.focus();console.error('Personal report generation failed');}});
 h('healthyReset').addEventListener('click',()=>{if(!confirmClear('healthy','Очистить личную анкету и удалить текущий отчёт?'))return;form.reset();markModeEdited('healthy',false);invalidate();status.textContent='Введите сведения.';});
 h('healthyPrint').addEventListener('click',()=>{if(!print.disabled)window.print();});
})();
