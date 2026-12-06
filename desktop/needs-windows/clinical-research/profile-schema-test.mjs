import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {reviewUnifiedProfile} from './unified-profile.mjs';
import {profileObservationKeys,profileObservationSpec} from './profile-schema.mjs';
import {profileInvalidationPlan,replaceObservation,confirmObservationBatch} from './profile-edit.mjs';
const base=JSON.parse(fs.readFileSync(new URL('./unified-profile-cases.json',import.meta.url),'utf8')).base;
const clone=x=>JSON.parse(JSON.stringify(x));
const cases=[base,null,{},[],{...base,schema:'future'}];
const add=fn=>{const p=clone(base);fn(p);cases.push(p);};
// Independent, fixed inventory from 0.8.6. A new measurement requires an intentional fixture update.
const names='height actualMass dryMass clinicianMass creatinine cystatin reportedEgfr acr potassium phosphate magnesium serumAlbumin asm grip chair5 gait sppb calf calciumTotal pth sodiumSerum bicarbonate urine24h pdAbsorbedEnergy waist fatPct hdPreviousPostMass pdNetUF24h'.split(' ');
assert.deepEqual(profileObservationKeys(),names);
const observation=(key,value,unit)=>({value,unit,date:base.asOf,usable:'yes',...(key==='asm'?{method:'DXA',metric:'ASM',quantity:'ALM'}:key==='fatPct'?{method:'DXA'}:{})});
for(const key of names){
 const s=profileObservationSpec(key);assert(Object.isFrozen(s)&&Object.isFrozen(s.fields)&&Object.isFrozen(s.groups));
 const units=Array.isArray(s.units)?s.units:[s.units];
 for(const unit of units)for(const value of [s.min-1,s.min,(s.min+s.max)/2,s.max,s.max+1,null,'bad'])add(p=>{p.observations[key]=observation(key,value,unit);});
 for(const field of ['date','usable','unit'])for(const value of [null,'bad'])add(p=>{p.observations[key]={...observation(key,s.min,units[0]),[field]:value};});
 add(p=>{delete p.observations[key];});
}
for(const key of Object.keys(base.context))for(const value of ['unknown','yes','no','bad'])add(p=>{p.context[key]=value;});
for(const age of [-1,0,17,18,59,60,64,65,120,121,null])add(p=>{p.demographics.age=age;});
for(const stage of ['G1','G2','G3a','G3b','G4','G5','G5D','unknown'])for(const modality of ['none','hd','pd','transplant','unknown'])for(const edema of ['yes','no','unknown'])add(p=>{Object.assign(p.context,{stage,modality,edema});});
let seed=20261206;const next=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
for(let i=0;i<512;i++)add(p=>{for(let j=0;j<5;j++){const k=['stable','aki','diabetes','pew','catabolic','frailty','edema','sarcopeniaDiagnosed','labsReviewed','contextReviewed','sourcesReviewed','ecgChanges'][next(12)];p.context[k]=['yes','no','unknown'][next(3)];}p.observations.potassium=observation('potassium',[2,2.5,4,5,5.6,6,6.1,16][next(8)],'mmol/L');});
function canonical(x){if(Array.isArray(x))return x.map(canonical);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));return x;}
function legacy(x){const y=clone(x);delete y.validationIssues;return y;}
const clinicalHash=createHash('sha256');let structured=0;
const baselineDir=process.env.NEEDS_BASELINE_DIR;
const old=baselineDir?await import(pathToFileURL(path.resolve(baselineDir,'unified-profile.mjs'))):null;
const oldEdit=baselineDir?await import(pathToFileURL(path.resolve(baselineDir,'profile-edit.mjs'))):null;
for(const input of cases){const copy=clone(input),result=reviewUnifiedProfile(input);assert.deepEqual(input,copy,'input mutation');if(old)assert.deepEqual(legacy(result),legacy(old.reviewUnifiedProfile(input)));clinicalHash.update(JSON.stringify(canonical(legacy(result)))+'\n');for(const issue of result.validationIssues??[]){assert(Number.isInteger(issue.index)&&issue.index>=0&&issue.index<result.errors.length);assert(typeof issue.code==='string'&&Array.isArray(issue.fields));structured++;}}
const edits=[];
for(const key of names){const s=profileObservationSpec(key);for(const field of s.fields){const path='observations.'+key+'.'+field,plan=profileInvalidationPlan(path);if(oldEdit)assert.deepEqual(plan,oldEdit.profileInvalidationPlan(path));edits.push(plan);}
 const x=observation(key,s.min,Array.isArray(s.units)?s.units[0]:s.units);const result=replaceObservation(base,key,x);if(oldEdit)assert.deepEqual(result,oldEdit.replaceObservation(base,key,x));edits.push(result);
 const p=clone(base);p.observations[key]=x;const confirmed=confirmObservationBatch(p,[key],p.asOf);if(oldEdit)assert.deepEqual(confirmed,oldEdit.confirmObservationBatch(p,[key],p.asOf));edits.push(confirmed);}
for(const section of ['context','nutrition','function','demographics'])for(const key of Object.keys(base[section])){const path=section+'.'+key,plan=profileInvalidationPlan(path);if(oldEdit)assert.deepEqual(plan,oldEdit.profileInvalidationPlan(path));edits.push(plan);}
for(const path of ['asOf','massPlan.protein.kind','massPlan.energy.reference','historyMode','massHistory.samples']){const plan=profileInvalidationPlan(path);if(oldEdit)assert.deepEqual(plan,oldEdit.profileInvalidationPlan(path));edits.push(plan);}
const editHash=createHash('sha256').update(JSON.stringify(canonical(edits))).digest('hex'),hash=clinicalHash.digest('hex');
// The two digests freeze legacy behaviour from the verified pre-refactor source.
// Direct same-runtime baseline comparison is the release gate: Math.pow may differ
// in the last bits between JS engines. Standalone golden digests remain unchanged
// for the reference Node environment. Clinical policy changes require separate review.
if(!old){assert.equal(hash,'97387875cc3894ef4b36325679efca45fbc4275697d9d26b4ce637fd31aa020e');assert.equal(editHash,'80e3d162afdfd6c3fe733ab168d6dea460f066c4a1124a5d6fe213b499faa988');}
const invalid=clone(base);invalid.demographics.age=-1;invalid.observations.potassium=observation('potassium',16,'mmol/L');invalid.observations.creatinine=observation('creatinine',80,'wrong');const r=reviewUnifiedProfile(invalid);
assert(r.validationIssues.some(x=>x.code==='profile.invalid_age'&&x.fields[0]==='demographics.age'));
assert(r.validationIssues.some(x=>x.code==='observation.invalid_value_or_unit'&&x.fields[0]==='observations.creatinine.unit'));
assert(r.validationIssues.some(x=>x.code==='observation.invalid_value_or_unit'&&x.fields[0]==='observations.potassium.value'));
assert.equal(r.nutrients.potassium.status,'review_urgent_observation');assert.equal(r.nutrients.protein.status,'blocked');
assert.equal(profileObservationSpec('__proto__'),null);assert.equal(profileObservationSpec('constructor'),null);
console.log(JSON.stringify({profiles:cases.length,editScenarios:edits.length,structuredIssues:structured,clinicalHash:hash,editHash,directBaseline:!!old}));
