// Independent source-based numeric and logical checks. Frozen decimal
// fixtures were generated separately in Python Decimal (45-digit precision)
// from NIDDK Table 1, Table 2 and the 2012 cystatin equation, using their
// piecewise expressions rather than the min/max implementation under test.
// https://www.niddk.nih.gov/research-funding/research-programs/kidney-clinical-research-epidemiology/laboratory/glomerular-filtration-rate-equations/adults
import {egfr2021,egfrCys2012} from './renal-core.mjs';
import {evaluateNICECriteria,reviewRefeeding} from './refeeding-core.mjs';
const frozen=[
["2021-cr",72,"female",0.6999,null,91.83564140679593],["2021-cr-cys",72,"female",0.6999,0.7999,98.13024127013593],["2021-cr-cys",72,"female",0.6999,0.8,98.12627909399045],["2021-cr-cys",72,"female",0.6999,0.8001,98.11673737366732],["2021-cr-cys",72,"female",0.6999,2.2,44.666764522584145],["2021-cr",72,"female",0.7,null,91.83247946542862],["2021-cr-cys",72,"female",0.7,0.7999,98.12717102416393],["2021-cr-cys",72,"female",0.7,0.8,98.12320897198488],["2021-cr-cys",72,"female",0.7,0.8001,98.11366755019795],["2021-cr-cys",72,"female",0.7,2.2,44.66536701298789],["2021-cr",72,"female",0.7001,null,91.81673922814075],["2021-cr-cys",72,"female",0.7001,0.7999,98.1195459820827],["2021-cr-cys",72,"female",0.7001,0.8,98.11558423777775],["2021-cr-cys",72,"female",0.7001,0.8001,98.10604355741383],["2021-cr-cys",72,"female",0.7001,2.2,44.661896258664775],["2021-cr",72,"female",2.5,null,19.933609583352442],["2021-cr-cys",72,"female",2.5,0.7999,49.09567637083107],["2021-cr-cys",72,"female",2.5,0.8,49.093694049018296],["2021-cr-cys",72,"female",2.5,0.8001,49.08892021776157],["2021-cr-cys",72,"female",2.5,2.2,22.3472905716812],["2012-cys",72,"female",null,0.7999,92.88958244197268],["2012-cys",72,"female",null,0.8,92.88378827283228],["2012-cys",72,"female",null,0.8001,92.86837180709009],["2012-cys",72,"female",null,2.2,24.238520226918318],
["2021-cr",65,"male",0.8999,null,94.78452211637445],["2021-cr-cys",65,"male",0.8999,0.7999,104.72475661957387],["2021-cr-cys",65,"male",0.8999,0.8,104.72052817860451],["2021-cr-cys",65,"male",0.8999,0.8001,104.71034523881309],["2021-cr-cys",65,"male",0.8999,2.2,47.668445354521054],["2021-cr",65,"male",0.9,null,94.78134144573444],["2021-cr-cys",65,"male",0.9,0.7999,104.72308094377857],["2021-cr-cys",65,"male",0.9,0.8,104.71885257046749],["2021-cr-cys",65,"male",0.9,0.8001,104.70866979361085],["2021-cr-cys",65,"male",0.9,2.2,47.667682623122495],["2021-cr",65,"male",0.9001,null,94.76870547794347],["2021-cr-cys",65,"male",0.9001,0.7999,104.71675155824646],["2021-cr-cys",65,"male",0.9001,0.8,104.71252344049513],["2021-cr-cys",65,"male",0.9001,0.8001,104.702341279078],["2021-cr-cys",65,"male",0.9001,2.2,47.66480162365203],["2021-cr",65,"male",2.5,null,27.815434727676834],["2021-cr-cys",65,"male",2.5,0.7999,60.07184504393446],["2021-cr-cys",65,"male",2.5,0.8,60.069419540558876],["2021-cr-cys",65,"male",2.5,0.8001,60.06357843859801],["2021-cr-cys",65,"male",2.5,2.2,27.34340527736142],["2012-cys",65,"male",null,0.7999,102.5028001027041],["2012-cys",65,"male",null,0.8,102.49640629033519],["2012-cys",65,"male",null,0.8001,102.47939436214345],["2012-cys",65,"male",null,2.2,26.746984196610143]];
export function run(){
 const failures=[];let assertions=0,logicalProfiles=0;
 const check=(actual,expected,caseId)=>{assertions++;if(typeof expected==="number"?typeof actual!=="number"||Math.abs(actual-expected)>1e-8:actual!==expected)failures.push({caseId,actual,expected});};
 for(const [method,age,sex,cr,cy,expected] of frozen){
  const id=[method,age,sex,cr,cy].join("/");
  if(method==="2012-cys")check(egfrCys2012(age,sex,cy),expected,id);
  else{
   check(egfr2021(age,sex,cr,"mg/dL",cy),expected,id+"/mg/dL");
   check(egfr2021(age,sex,cr*88.4,"umol/L",cy),expected,id+"/umol/L");
  }
 }
 // NICE CG32 Box 1 and 1.3.2/1.3.3: source-based truth-table oracle.
 // Unknown values are completed across clinically relevant threshold bands.
 // Expected certainty = every possible completion; possibility = any.
 // Not a test of statistical prevalence or clinical prediction accuracy.
 const B=[15.99,16,18.49,18.5,19.99,20,25],L=[0,5,5.01,10,10.01,15,15.01],D=[0,5,6,10,11],T=[false,true];
 const complete=(x,domain)=>x===null?domain:[x];
 const high=(b,l,d,e,a)=>b<16||l>15||d>10||e||((b<18.5?1:0)+(l>10?1:0)+(d>5?1:0)+(a?1:0)>=2);
 const mal=(b,l)=>b<18.5||l>10||(b<20&&l>5);
 const status=values=>values.every(Boolean)?"present":values.every(x=>!x)?"absent":"unknown";
 for(const b of [...B,null])for(const l of [...L,null])for(const d of [...D,null])for(const e of [...T,null])for(const a of [...T,null]){
  const highs=[],mals=[];
  for(const bb of complete(b,B))for(const ll of complete(l,L)){
   mals.push(mal(bb,ll));
   for(const dd of complete(d,D))for(const ee of complete(e,T))for(const aa of complete(a,T))highs.push(high(bb,ll,dd,ee,aa));
  }
  const x=evaluateNICECriteria({bmi:b,lossPct:l,lowIntakeDays:d,lowElectrolytes:e,alcoholOrDrugs:a,expectedLowIntake:false,poorAbsorptionOrCatabolism:false});
  const id=JSON.stringify([b,l,d,e,a]);logicalProfiles++;
  check(x.highRisk,highs.every(Boolean),id+" certain high");
  check(x.possibleHighRisk,highs.some(Boolean),id+" possible high");
  check(x.malnutrition,status(mals),id+" malnutrition");
 }
 // Lower bounds: no negative inference from partial history.
 for(const [lower,alcohol,risk] of [[10,false,false],[10,true,false],[10.01,true,true],[15,false,false],[15.01,false,true]]){
  const x=evaluateNICECriteria({bmi:25,lossLowerBoundPct:lower,lowIntakeDays:0,lowElectrolytes:false,alcoholOrDrugs:alcohol,expectedLowIntake:false,poorAbsorptionOrCatabolism:false});
  check(x.highRisk,risk,"lower bound "+lower+"/"+alcohol);check(x.possibleHighRisk,true,"partial still possible");
 }
 const base={age:70,pregnancy:"no",bmi:25,bmiReliable:"yes",lossPct:0,lossWindow:"yes",lowIntakeDays:0,negligibleDays:0,lowK:"no",lowP:"no",lowMg:"no",alcoholOrDrugs:"no",expectedLowIntake5d:"no",poorAbsorptionOrCatabolism:"no"};
 for(const [patch,malnutrition,support,risk,blocked] of [
  [{},"absent","absent","not_met",false],
  [{poorAbsorptionOrCatabolism:"yes"},"absent","present","not_met",true],
  [{expectedLowIntake5d:"yes"},"absent","present","not_met",true],
  [{lowIntakeDays:6},"absent","present","not_met",true],
  [{bmi:18.4},"present","absent","not_met",true],
  [{bmi:16,lossPct:10},"present","absent","not_met",true],
  [{bmi:15.99},"present","absent","high",true]
 ]){
  const r=reviewRefeeding({...base,...patch}),id=JSON.stringify(patch);
  check(r.evidence.malnutrition,malnutrition,id+" mal");
  check(r.evidence.supportRisk,support,id+" risk of mal");
  check(r.risk,risk,id+" refeeding");
  check(r.ordinaryTargetsBlocked,blocked,id+" pilot block");
 }
 return {numericFixtures:frozen.length,logicalProfiles,assertions,failures};
}
const result=run();
console.log(JSON.stringify(result,null,2));if(result.failures.length)process.exitCode=1;
