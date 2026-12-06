import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {reviewUnifiedProfile} from '../needs-windows/clinical-research/unified-profile.mjs';
const data=JSON.parse(fs.readFileSync(new URL('../needs-windows/clinical-research/unified-profile-cases.json',import.meta.url),'utf8'));
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('./dist/clinical-bundle.js',import.meta.url),'utf8')+'\nglobalThis.review=NeedsResearch.reviewUnifiedProfile;',context);
for(const [id,patch] of data.cases){
 const p={...data.base,...patch,...Object.fromEntries(["demographics","context","observations","nutrition","function"].map(k=>[k,{...data.base[k],...patch[k]}]))};
 // Cross-realm plain object validation must see a native object in each realm.
 context.json=JSON.stringify(p);
 const actual=vm.runInContext('JSON.stringify(review(JSON.parse(json)))',context);
 assert.deepEqual(JSON.parse(actual),JSON.parse(JSON.stringify(reviewUnifiedProfile(p))),id);
}
console.log('Bundle/source output parity: '+data.cases.length+' fixtures');

import {reviewHealthyNeeds} from '../needs-windows/clinical-research/healthy-core.mjs';
let healthyCases=0;
for(const sex of ["male","female"])for(const age of [18,19,37,64,65])for(const massKg of [59,60,75,81,82])for(const activity of ["1","2","3","4","unknown"])for(const climate of ["yes","no","unknown"])for(const scope of ["yes","no","unknown"]){
 const p={sex,age,massKg,heightCm:180,activity,climate,scope};
 context.json=JSON.stringify(p);
 const actual=vm.runInContext('JSON.stringify(NeedsResearch.reviewHealthyNeeds(JSON.parse(json)))',context);
 assert.deepEqual(JSON.parse(actual),JSON.parse(JSON.stringify(reviewHealthyNeeds(p))),JSON.stringify(p));healthyCases++;
}
console.log("Healthy bundle/source parity: "+healthyCases+" profiles");

import {profileObservationKeys,profileObservationSpec} from '../needs-windows/clinical-research/profile-schema.mjs';
assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(NeedsResearch.profileObservationKeys().map(k=>[k,NeedsResearch.profileObservationSpec(k)]))',context)),profileObservationKeys().map(k=>[k,profileObservationSpec(k)]));
console.log('Bundle/source observation contract parity: '+profileObservationKeys().length+' definitions');
