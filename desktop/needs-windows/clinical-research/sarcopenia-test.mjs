import fs from 'node:fs';
import {reviewSarcopenia} from './sarcopenia-core.mjs';
function run(data){
 const failures=[];let assertions=0;
 function check(a,b,label){assertions++;if(a!==b)failures.push({label,actual:a,expected:b});}
 for(const [label,patch,assessment,criteria,ruGait] of data.cases){
  const r=reviewSarcopenia({...data.base,...patch});
  check(r.assessment,assessment,label);
  for(const [k,v] of Object.entries(criteria))check(r.criteria[k],v,label+" "+k);
  if(ruGait!==undefined&&ruGait!==null)check(r.russianFlags?.lowGaitPrognosis,ruGait,label+" RU gait");
  if(r.assessment!=="invalid"&&r.assessment!=="unsupported")check(r.nutritionAdviceStatus,"requires_individual_review",label+" no automatic protein");
 }
 return {cases:data.cases.length,assertions,failures};
}
const result=run(JSON.parse(fs.readFileSync(new URL('./sarcopenia-cases.json',import.meta.url),'utf8')));
console.log(JSON.stringify(result,null,2));if(result.failures.length)process.exitCode=1;
