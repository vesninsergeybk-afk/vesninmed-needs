import fs from 'node:fs';
import assert from 'node:assert/strict';
import {reviewRefeeding} from './refeeding-core.mjs';
const f=JSON.parse(fs.readFileSync(new URL('./refeeding-cases.json',import.meta.url),'utf8'));
for(const [id,p,risk,blocked,extreme] of f.cases){const r=reviewRefeeding({...f.base,...p});assert.equal(r.risk,risk,id);assert.equal(r.ordinaryTargetsBlocked,blocked,id);if(extreme!==undefined)assert.equal(r.extreme,extreme,id)}
console.log(JSON.stringify({riskCases:f.cases.length,failures:0}));
