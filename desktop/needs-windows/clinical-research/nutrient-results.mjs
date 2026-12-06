// Structural result contract only. This module contains no clinical rules.
const keys=Object.freeze("protein energy sodium potassium phosphorus calcium water fat carbs fiber vitamins minerals".split(" "));
export function nutrientKeys(){return [...keys];}
// Calcium is supplied by the unified renal-details extension, not the old flat API.
export function flatRenalNutrientKeys(){return keys.filter(k=>k!=="calcium");}
export function nutrientState(status,reason,extra={}){return {status,reason,...extra};}
export function createNutrientTransitions(out){
 const urgent=k=>["urgent","review_urgent_observation"].includes(out.nutrients[k].status);
 const block=(why,extra={})=>{for(const k of keys)if(!urgent(k))out.nutrients[k]=nutrientState("blocked",why,extra);out.perKg={};};
 const change=(k,status,why,extra={})=>{if(!urgent(k)){out.nutrients[k]=nutrientState(status,why,extra);delete out.perKg[k];}};
 const suppress=(k,status,why,extra={})=>{if(["candidate","missing","review"].includes(out.nutrients[k].status)||out.perKg[k])change(k,status,why,extra);};
 return {urgent,block,change,suppress};
}
