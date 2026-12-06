import assert from 'node:assert/strict';
import {reviewHealthyNeeds} from './healthy-core.mjs';
const base={age:37,sex:"male",heightCm:180,massKg:75,activity:"2",scope:"yes",climate:"yes"};
const cases=[
 [base,[1697.21,2715.536,88.25492,90.51786666666667,386.96388,1.5,1.6]],
 [{...base,sex:"female",age:32,heightCm:165,massKg:60,activity:"1"},[1312.21,1837.094,64.29829,61.23646666666667,257.19316,1,1.1]],
 [{...base,age:40,heightCm:200,massKg:80,activity:"3"},[1857.4,3529.06,110.283125,117.63533333333333,507.302375,1.8,1.9]],
 [{...base,sex:"female",age:50,heightCm:160,massKg:64,activity:"4"},[1232.36,2711.192,81.33576,90.37306666666667,393.12284,1.7,1.8]]
];
export function run(){
 let assertions=0;
 const eq=(x,y)=>{assertions++;assert.deepEqual(x,y);};
 const near=(x,y)=>{assertions++;assert.ok(typeof x==="number"&&Math.abs(x-y)<1e-8,JSON.stringify([x,y]));};
 for(const [p,expected] of cases){
  const before=JSON.stringify(p),r=reviewHealthyNeeds(p);eq(r.status,"estimate");
  [r.restingEnergy,r.energy,r.protein,r.fat,r.carbs,r.drinks.min,r.drinks.max].forEach((v,i)=>near(v,expected[i]));
  near(r.protein*4+r.fat*9+r.carbs*4,r.energy);
  near(r.totalWater.min,r.energy/1000);near(r.totalWater.max,r.energy*1.5/1000);
  eq(JSON.stringify(p),before);
 }
 for(const patch of [{scope:"unknown"},{scope:"no"},{age:18},{age:65},{heightCm:1.8},{massKg:750},{activity:"unknown"},{activity:"__proto__"},{sex:"unknown"},{massKg:100},{massKg:50},{massKg:null}]){
  const r=reviewHealthyNeeds({...base,...patch});eq(r.status,"incomplete");for(const k of ["energy","protein","fat","carbs","totalWater","drinks"])eq(r[k],null);
 }
 for(const climate of ["no","unknown",undefined]){
  const r=reviewHealthyNeeds({...base,climate});near(r.energy,2715.536);eq(r.totalWater,null);eq(r.drinks,null);
 }
 const low=reviewHealthyNeeds({...base,heightCm:200,massKg:79});eq(low.status,"estimate");eq(low.drinks,null);eq(low.totalWater!==null,true);
 const high=reviewHealthyNeeds({...base,heightCm:160,massKg:64.001});eq(high.energy,null);
 const dr={male:[[1.3,1.4],[1.5,1.6],[1.8,1.9],[2.1,2.2]],female:[[1,1.1],[1.2,1.3],[1.4,1.5],[1.7,1.8]]};
 for(const sex of ["male","female"])for(let i=1;i<=4;i++){const r=reviewHealthyNeeds({...base,sex,activity:String(i)});eq([r.drinks.min,r.drinks.max],dr[sex][i-1]);}
 eq(reviewHealthyNeeds({}).energy,null);
 return {numericFixtures:cases.length,assertions};
}
console.log(JSON.stringify(run()));
