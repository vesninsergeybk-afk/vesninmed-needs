import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {openBuildSnapshot} from './build-snapshot.mjs';
import {readReleaseVersion,releaseHtmlName} from './release-identity.mjs';
import {Script} from 'node:vm';
import {spawnSync} from 'node:child_process';
import {assembleRestrictedBundle} from './module-bundle.mjs';
const here=path.dirname(fileURLToPath(import.meta.url)),coreDir=path.resolve(here,'../needs-windows/clinical-research');
const snapshot=openBuildSnapshot(here);
// Verify the builder itself and all payload inputs; use the immutable blob.
snapshot.read(fileURLToPath(import.meta.url));
snapshot.read(path.join(here,'build-snapshot.mjs'));
snapshot.read(path.join(here,'release-identity.mjs'));
snapshot.read(path.join(here,'module-bundle.mjs'));
const releaseVersion=readReleaseVersion(snapshot.text(path.join(here,'VesninMed-Needs-Research.csproj')));
const htmlName=releaseHtmlName(releaseVersion);
const stable=snapshot.read(path.resolve(here,'../needs-windows/VesninMed-Needs-RU.html'));
const sha=createHash('sha1').update('blob '+stable.length+'\0').update(stable).digest('hex');
if(sha!=='57fe8501b0760c52af534a42a88d659901f69437')throw Error('Stable physiological HTML differs from pinned 0.7.1');
const modules=['profile-schema','nutrient-results','refeeding-core','renal-core','glim-core','sarcopenia-core','renal-details','mass-core','geriatric-core','volume-core','profile-edit','renal-reconciliation','unified-profile','healthy-core'];
const sourceHash=createHash('sha256');
const inputs=new Map();
for(const name of modules){
 const raw=snapshot.text(path.join(coreDir,name+'.mjs'));
 sourceHash.update(name+'\0'+raw+'\0');
 // Native ESM grammar validation, before the restricted adapter changes syntax.
 const checked=spawnSync(process.execPath,['--input-type=module','--check'],{input:raw,encoding:'utf8'});
 if(checked.error||checked.status!==0)throw Error('Invalid source module '+name+': '+(checked.error?.message??checked.stderr));
 inputs.set(name,raw);
}
const bundle=assembleRestrictedBundle(inputs,[['unified-profile',null],['profile-edit',null],['healthy-core',null],['profile-schema',['SCHEMA','profileObservationSpec','profileObservationKeys']]]);
const version=sourceHash.digest('hex'),commit=snapshot.commit;
const example=JSON.parse(snapshot.text(path.join(coreDir,'unified-profile-cases.json'))).base;
const script=['alert-presentation.js','research-ui.js','healthy-ui.js'].map(name=>snapshot.text(path.join(here,name))).join('\n');
const css=snapshot.text(path.join(here,'research-ui.css'));
const esc=s=>s.replace(/<\/script/gi,'<\\/script');
const stableText=stable.toString('utf8');
const html='<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; frame-src about: data:; connect-src \'none\'; form-action \'none\'; base-uri \'none\'; object-src \'none\'"><title>VesninMed Needs '+releaseVersion+' Research</title><style>'+css+'</style></head><body><header><div><strong>VesninMed Needs</strong><small>'+releaseVersion+' Research · демонстрационная редакция</small><a id="backToTools" class="back-to-tools" href="/tools/" hidden>← К инструментам VesninMed</a></div><nav aria-label="Режим"><button type="button" id="healthyTab" aria-pressed="true">Личные потребности</button><button type="button" id="clinicalTab" aria-pressed="false">Клиническая оценка</button><button type="button" id="physTab" aria-pressed="false">Справочник норм</button></nav></header><main id="healthy"><div class="intro"><h1>Личные потребности</h1><p>Расчётные суточные ориентиры энергии, пищевых веществ и воды. Для здоровых взрослых 19–64 лет, поддерживающих текущую массу тела.</p></div><div class="healthy-layout"><form id="healthyForm" autocomplete="off" novalidate aria-labelledby="healthyInputTitle"><h2 id="healthyInputTitle" style="margin-top:0">Исходные данные</h2><div class="healthy-fields"><label>Возраст, полных лет<input name="age" type="number" step="1" min="19" max="64" inputmode="numeric"></label><label>Пол для расчёта<select name="sex"><option value="">Выберите</option><option value="male">Мужской</option><option value="female">Женский</option></select></label><label>Рост, см<input name="heightCm" type="number" step="any" inputmode="decimal"></label><label>Масса тела, кг<input name="massKg" type="number" step="any" inputmode="decimal"></label><label class="wide">Обычная физическая активность<select name="activity"><option value="">Выберите группу</option><option value="1">I · преимущественно сидячая работа (КФА 1,4)</option><option value="2">II · лёгкая физическая работа (КФА 1,6)</option><option value="3">III · физическая работа средней тяжести (КФА 1,9)</option><option value="4">IV · тяжёлая физическая работа (КФА 2,2)</option></select><small>Учитывайте весь обычный день, а не только тренировки.</small></label><label class="wide">Есть ли особые обстоятельства?<small>Заболевания, влияющие на питание или водный баланс; назначенные ограничения питания или жидкости; беременность, лактация, непреднамеренное снижение массы, экстремальные нагрузки или работа на Крайнем Севере.</small><select name="scope"><option value="unknown">Не уточнено</option><option value="yes">Нет перечисленных обстоятельств</option><option value="no">Есть хотя бы одно</option></select></label><label class="wide">Условия для расчёта воды<select name="climate"><option value="unknown">Не уточнено</option><option value="yes">Обычные условия</option><option value="no">Жара или повышенные потери</option></select><small>Обычные условия — комфортная температура без необычных потерь жидкости. Ответ влияет только на расчёт воды.</small></label></div><div class="healthy-actions"><button type="submit" class="primary" id="healthyCalculate">Рассчитать</button><button type="button" id="healthyReset">Очистить</button><button type="button" id="healthyPrint" disabled>Печать</button></div><p id="healthyStatus" role="status" class="muted">Введите сведения.</p></form><div class="healthy-output"><section id="healthyEmpty" class="healthy-empty"><h2>Суточные ориентиры</h2><p>Заполните исходные данные и нажмите «Рассчитать». Здесь появятся энергия, БЖУ, вода и пищевые волокна.</p></section><section id="healthyReport" hidden tabindex="-1" aria-labelledby="healthyResultTitle"></section></div></div></main><main id="clinical" hidden><div class="intro"><h1>Нутритивные потребности</h1><p>Демонстрационная оценка взрослых пациентов с ХБП. Используйте синтетические данные для знакомства с программой. Не предназначена для назначения лечения.</p><div id="demoNotice" hidden>Синтетический учебный пример. Не данные пациента.</div><button id="demo" type="button" class="primary quiet">Показать пример расчёта</button><button id="reset" type="button" class="quiet">Очистить</button></div><div id="liveSafety" role="alert" class="live-safety" hidden></div><form id="profile" autocomplete="off" novalidate><div id="fields"></div><div class="actions"><button id="calculate" type="submit">Оценить</button><button id="print" type="button" disabled>Печать отчёта</button><span id="status" role="status">Введите сведения.</span></div></form><section id="report" hidden></section></main><section id="phys" hidden><iframe title="Физиологические нормы 0.7.1" id="physFrame" sandbox="allow-scripts allow-modals allow-forms"></iframe></section><footer>Разработано Сергеем Вячеславовичем Весниным · Исследовательская версия</footer><script>'+esc(bundle)+'\nconst BUILD='+esc(JSON.stringify({version,commit,releaseVersion,stableSha:sha}))+';\nconst EXAMPLE='+esc(JSON.stringify(example))+';\nconst STABLE='+esc(JSON.stringify(stableText))+';\n'+esc(script)+'</script></body></html>';
// Reject invalid emitted JavaScript before writing release artifacts.
new Script(html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>')),{filename:htmlName});
fs.mkdirSync(path.join(here,'dist'),{recursive:true});
fs.writeFileSync(path.join(here,'dist',htmlName),html);
fs.writeFileSync(path.join(here,'dist/clinical-bundle.js'),bundle);
console.log({releaseVersion,version,commit,stableSha:sha,bytes:Buffer.byteLength(html)});
