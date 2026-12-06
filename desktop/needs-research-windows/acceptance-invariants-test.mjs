import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {reviewUnifiedProfile} from '../needs-windows/clinical-research/unified-profile.mjs';
import {reviewHealthyNeeds} from '../needs-windows/clinical-research/healthy-core.mjs';
const base=JSON.parse(fs.readFileSync(new URL('../needs-windows/clinical-research/unified-profile-cases.json',import.meta.url),'utf8')).base;
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('./dist/clinical-bundle.js',import.meta.url),'utf8'),context);
const clone=x=>JSON.parse(JSON.stringify(x));
function bundled(name,p){context.input=JSON.stringify(p);return JSON.parse(vm.runInContext('JSON.stringify(NeedsResearch.'+name+'(JSON.parse(input)))',context));}
function finite(x){if(typeof x==='number')assert(Number.isFinite(x));else if(x&&typeof x==='object')for(const v of Object.values(x))finite(v);}
let clinical=0,urgent=0,invalid=0,candidate=0,personal=0;
// These inputs deliberately mix independent error, freshness and safety axes.
// This is an engineering check of existing safety contracts, not clinical validation.
for(const potassium of [2.4,2.5,4.2,5.5,5.6,6,6.1,16])
for(const usable of ['yes','no','unknown'])
for(const date of [base.asOf,'2020-01-01','2099-12-31',null])
for(const ecg of ['yes','no','unknown'])
for(const age of [base.demographics.age,-1])
for(const review of ['yes','unknown']){
 const p=clone(base);p.observations.potassium={value:potassium,unit:'mmol/L',date,usable,lowerRef:3.5,upperRef:5};
 p.context.ecgChanges=ecg;p.context.contextReviewed=review;p.demographics.age=age;
 const before=clone(p),r=reviewUnifiedProfile(p);assert.deepEqual(p,before,'source must not mutate input');
 assert.deepEqual(bundled('reviewUnifiedProfile',p),clone(r),'bundle/source contract');finite(r);
 if(potassium>=6||potassium<2.5||ecg==='yes'||potassium>5.5&&ecg==='unknown'){
  assert(['urgent','review_urgent_observation'].includes(r.nutrients.potassium.status),'urgent K remains visible');
  assert(r.alerts.length>0);urgent++;
 }
 if(r.errors.length)invalid++;
 if(r.errors.length||r.alerts.length){assert(!Object.values(r.nutrients).some(x=>x.status==='candidate'),'invalid or urgent profile must not give ordinary targets');assert.deepEqual(r.perKg,{});}
 for(const x of Object.values(r.nutrients)){
  if(x.status==='candidate'){
   candidate++;assert(typeof x.unit==='string'&&typeof x.source==='string');assert(Number.isFinite(x.min)||Number.isFinite(x.max));
   if(x.min!=null&&x.max!=null)assert(x.min<=x.max);
  }else assert(x.min==null&&x.max==null,'non-candidate must not contain a daily numeric target');
 }
 for(const issue of r.validationIssues??[]){assert(Number.isInteger(issue.index)&&issue.index>=0&&issue.index<r.errors.length);assert(typeof issue.code==='string'&&Array.isArray(issue.fields));}
 clinical++;
}
for(const sex of ['male','female'])for(const age of [18,19,37,64,65])for(const massKg of [59,60,75,81,82])for(const activity of ['1','2','3','4','unknown'])for(const climate of ['yes','no','unknown'])for(const scope of ['yes','no','unknown']){
 const p={sex,age,massKg,heightCm:180,activity,climate,scope},r=reviewHealthyNeeds(p);assert.deepEqual(bundled('reviewHealthyNeeds',p),clone(r));finite(r);
 if(scope!=='yes'||age<19||age>64||activity==='unknown'||massKg<18.5*1.8**2||massKg>25*1.8**2)assert.equal(r.energy,null,'outside pilot no energy target');
 if(r.status==='estimate'){
  if(r.protein!==null)assert(Math.abs(4*r.protein+9*r.fat+4*r.carbs-r.energy)<1e-8,'energy and macro amounts agree');
  else assert(r.fat===null&&r.carbs===null);
  if(climate!=='yes')assert(r.drinks===null&&r.totalWater===null);
  const other=reviewHealthyNeeds({...p,climate:'unknown'});assert.equal(r.energy,other.energy);assert.equal(r.protein,other.protein);
 }
 personal++;
}
assert(urgent>0&&invalid>0&&candidate>0);
console.log(JSON.stringify({clinical,personal,urgent,invalid,candidate,assertions:'bundle/source, finite numbers, input immutability, urgent safety, no numeric target in noncandidate, independent energy balance'}));
