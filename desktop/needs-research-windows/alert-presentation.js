// Presentation contract only: no medical thresholds or calculation decisions.
// The historical electrolyte alert refers to potassium. Future alerts supply
// their own reason/source and optional observationLabel/observation.
function presentSafetyAlerts(result,profile){
 const urgentStatuses=['urgent','review_urgent_observation'];
 const alerts=[...(result.alerts??[])];
 const potassium=result.nutrients?.potassium;
 // Preserve the live warning if an older engine supplies only a nutrient status.
 if(urgentStatuses.includes(potassium?.status)&&!alerts.some(a=>a.code==='electrolyte'))alerts.push({code:'electrolyte',status:potassium.status});
 const nonempty=x=>typeof x==='string'&&x.trim()?x:null;
 return alerts.map(alert=>{
  const legacy=alert.code==='electrolyte';
  const item=legacy?potassium:null;
  const status=nonempty(alert.status)??'review_urgent_observation';
  const reason=nonempty(alert.reason)??nonempty(item?.reason)??'Проверьте опасное наблюдение.';
  const source=nonempty(alert.source)??nonempty(item?.source);
  const observation=legacy?(profile?.observations?.potassium??alert.observation):alert.observation;
  const label=legacy?'Калий':nonempty(alert.observationLabel);
  const unit=legacy?(observation?.unit==='mmol/L'?'ммоль/л':null):nonempty(observation?.unit);
  const detail=label&&unit&&Number.isFinite(observation?.value)?label+': '+String(observation.value).replace('.',',')+' '+unit+'. ':'';
  const prefix=status==='urgent'?'Срочная клиническая оценка. ':status==='review_urgent_observation'?'Срочно проверьте лабораторный результат. ':'Проверьте предупреждение. ';
  return {status,reason,source,liveText:prefix+detail+reason};
 });
}
