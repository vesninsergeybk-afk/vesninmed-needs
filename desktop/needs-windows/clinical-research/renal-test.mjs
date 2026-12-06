import fs from 'node:fs';
import {clinicalReview,egfr2021,egfrCys2012,egfrRU2009,category,acrClass,acrClassKDIGO,riskReview} from './renal-core.mjs';
const data=JSON.parse(fs.readFileSync(new URL('./renal-acceptance.json',import.meta.url),'utf8'));
const result=(()=>{const failures=[];let assertions=0;function check(a,b,label){assertions++;if(typeof b==="number"?typeof a!=="number"||Math.abs(a-b)>1e-8:JSON.stringify(a)!==JSON.stringify(b))failures.push({label,actual:a,expected:b})}
for(const c of data.cases){const r=clinicalReview({...data.base,...c.patch});for(const [k,v] of Object.entries(c.expect)){if(v&&typeof v==="object"){for(const [prop,x] of Object.entries(v))check(r.nutrients[k]?.[prop],x,c.id+":"+k+"."+prop)}else check(r[k],v,c.id+":"+k)}}
for(const v of data.equations)check(egfr2021(v.age,v.sex,v.creatinine,v.unit),v.expect,"eGFR fixture "+JSON.stringify(v));
// Independent Python Decimal reference arithmetic and previously frozen branch fixtures.
for(const [age,sex,cr,expect] of [[65,"male",500,9.66066976534326],[72,"female",100,48.582991483224276],[65,"male",80,89.11143498618289],[65,"male",80.001,88.71876528306146],[72,"female",62,86.78255049133155],[72,"female",62.001,86.63269661202622]]){
 check(egfrRU2009(age,sex,cr,"umol/L"),expect,"RU2009 "+cr);
 check(egfrRU2009(age,sex,cr/88.4,"mg/dL"),expect,"RU2009 converted "+cr);
}
for(const [v,unit,ru,kdigo] of [[29.99,"mg/g","A1","A1"],[30,"mg/g","A2","A2"],[300,"mg/g","A2","A2"],[300.01,"mg/g","A3","A3"],[2200,"mg/g","A3","A3"],[2200.01,"mg/g","A4","A3"],[220,"mg/mmol","A3","A3"],[220.01,"mg/mmol","A4","A3"]]){
 check(acrClass(v,unit),ru,"RU ACR "+v+unit);check(acrClassKDIGO(v,unit),kdigo,"KDIGO ACR "+v+unit);
}
for(const [n,g] of [[0,"G5"],[14.999,"G5"],[15,"G4"],[29.999,"G4"],[30,"G3b"],[44.999,"G3b"],[45,"G3a"],[59.999,"G3a"],[60,"G2"],[89.999,"G2"],[90,"G1"]])check(category(n),g,"G boundary "+n);
for(const key of ["age","weight","height","referenceMass","lossPct","lowIntakeDays","creatinine","potassium","acr","serumAlbumin"])for(const invalid of [-1,Infinity,NaN,"1e2","0x20",true,[],{}, "1.2.3"]){const r=clinicalReview({...data.base,[key]:invalid});check(r.errors.length>0,true,"invalid "+key+" "+String(invalid));check(Object.values(r.nutrients).every(x=>x.status==="blocked"),true,"invalid no candidates")}

const noMass=clinicalReview({...data.base,referenceMass:null,weightBasis:null});
check(noMass.nutrients.protein.status,"missing","missing mass blocks g/day");check(noMass.perKg.protein.max,.8,"missing mass preserves source coefficient");check(noMass.nutrients.sodium.status,"candidate","missing mass preserves independent sodium rule");
const hd=clinicalReview({...data.base,modality:"hd",stage:"G5D",referenceMass:null,weightBasis:null});
check(hd.perKg.protein.min,1,"dialysis coefficient without dry weight");check(hd.nutrients.protein.status,"missing","dialysis no g/day without dry weight");
const noECG=clinicalReview({...data.base,potassium:5.7,ecgChanges:null});check(noECG.nutrients.protein.status,"blocked","K>5.5 unknown ECG");
const malformedEmergency=clinicalReview({...data.base,age:"bad",potassium:6.1});check(malformedEmergency.nutrients.potassium.status,"urgent","unrelated error does not erase critical K");

return {assertions,failures};})();
console.log(JSON.stringify(result,null,2));if(result.failures.length)process.exitCode=1;
