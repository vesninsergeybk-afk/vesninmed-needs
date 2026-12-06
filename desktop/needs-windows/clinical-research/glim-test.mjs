import fs from 'node:fs';
import {reviewGLIM,classifyCriteria} from './glim-core.mjs';
function run(data){
 const failures=[];let assertions=0;
 function check(a,b,label){assertions++;if(a!==b)failures.push({label,actual:a,expected:b});}
 for(const [label,patch,assessment,evidence] of data.cases){const r=reviewGLIM({...data.base,...patch});check(r.assessment,assessment,label+" assessment");if(evidence!==null)check(r.evidence,evidence,label+" evidence");}
 for(const [label,patch,expected] of data.severityCases??[]){const r=reviewGLIM({...data.base,...patch});check(r.severity?.status,expected,label+" severity");}
 // Independent truth table: confirm if >=1 present in each category;
 // exclude only on complete assessment with no qualifying pair.
 const v=[true,false,null];
 for(const a of v)for(const b of v)for(const c of v)for(const d of v)for(const e of v){
  const nP=Number(a===true)+Number(b===true)+Number(c===true),nE=Number(d===true)+Number(e===true);
  const known=[a,b,c,d,e].filter(x=>x!==null).length;
  const expected=nP*nE>0?"criteria_met":known===5?"criteria_not_met":"incomplete";
  check(classifyCriteria([a,b,c],[d,e]),expected,JSON.stringify([a,b,c,d,e]));
 }
 return {cases:data.cases.length,assertions,failures};
}
const result=run(JSON.parse(fs.readFileSync(new URL('./glim-cases.json',import.meta.url),'utf8')));
console.log(JSON.stringify(result,null,2));if(result.failures.length)process.exitCode=1;
