import {taxonomyNames} from './taxonomy-labels.mjs';
export function reelKey(url){const m=typeof url==='string'&&url.match(/^https?:\/\/(?:www\.|m\.)?instagram\.com\/reels?\/([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/i);return m?m[1]:null;}
export function knownUrls(state){return [...new Set(state.reels.filter(r=>r.mission&&reelKey(r.url)).map(r=>'https://www.instagram.com/reel/'+reelKey(r.url)+'/'))];}
export function appendCloudReels(state,payload){
 const next=JSON.parse(JSON.stringify(state)),known=new Map(next.reels.map(r=>[reelKey(r.url),r])),labels=taxonomyNames(payload.taxonomy||[]);
 next.taxonomy??={job:{},skill:{}};let added=0;
 // Remote IDs are from a separate database. Reuse local matching labels by name,
 // otherwise assign namespaced keys to avoid corrupting existing progression.
 const remap=(kind,id)=>{
  const label=labels[kind]?.[id];
  if(!label)return 'cloud:'+id;
  const map=next.taxonomy[kind]??(next.taxonomy[kind]={});
  const existing=Object.keys(map).find(key=>map[key].trim().toLowerCase()===label.trim().toLowerCase());
  if(existing!==undefined)return existing;
  const key='cloud:'+id;map[key]=label;return key;
 };
 for(const r of payload.reels||[]){
  const key=reelKey(r.url);if(!key|| (next.removed||[]).some(url=>reelKey(url)===key)||!r.mission?.identity||!r.mission?.progression||!r.mission?.requirements)continue;
  const prior=known.get(key);if(prior?.mission)continue;
  const incoming=JSON.parse(JSON.stringify(r)),p=incoming.mission.progression,req=incoming.mission.requirements;
  if(Array.isArray(p.job_ids))p.job_ids=p.job_ids.map(id=>remap('job',id));
  if(Array.isArray(p.skill_ids))p.skill_ids=p.skill_ids.map(id=>remap('skill',id));
  if(Array.isArray(req.prerequisite_skills))req.prerequisite_skills=req.prerequisite_skills.map(id=>remap('skill',id));
  incoming.is_new=true;
  incoming.url=prior?.url||'https://www.instagram.com/reel/'+key+'/';
  if(prior)Object.assign(prior,incoming);else{next.reels.push(incoming);known.set(key,incoming);}
  added++;
 }
 next.collectionSync={...next.collectionSync,collections:payload.collections||[],selected:payload.selected||[],lastSuccessfulSync:payload.lastSuccessfulSync||null,nextScheduledSync:payload.nextScheduledSync||null,lastSummary:payload.summary||payload.lastSummary||next.collectionSync?.lastSummary||null,aiAttemptsReservedToday:payload.aiAttemptsReservedToday??next.collectionSync?.aiAttemptsReservedToday??null};
 return {state:next,added};
}

// Visibility only affects the picker. It never changes the selected sync lists.
export function visibleCollectionNames(collections,preferred,selected=[]){
 const names=[...new Set(collections.map(c=>c.name))];
 if(Array.isArray(preferred))return preferred.filter(name=>names.includes(name));
 return [...new Set([...selected.filter(name=>names.includes(name)),...names])].slice(0,Math.max(3,selected.filter(name=>names.includes(name)).length));
}
export function matchesCollectionName(name,query){
 const fold=value=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
 return fold(name).includes(fold(query));
}

 // A saved local selection stays intact when a read-only status check returns
 // the previously synchronized server selection.
export function selectedCollectionNames(info={}){
 return [...new Set(Array.isArray(info.preferredSelected)?info.preferredSelected:Array.isArray(info.selected)?info.selected:[])];
}
export function withCollectionPreference(state,kind,names){
 if(kind!=='selection'&&kind!=='visibility')throw Error('Unknown collection preference');
 const info=state.collectionSync||{},allowed=new Set((info.collections||[]).map(c=>c.name));
 const clean=[...new Set(names)].filter(n=>allowed.has(n));
 if(kind==='selection'&&!clean.length)throw Error('Choose at least one collection to sync');
 return {...state,collectionSync:{...info,[kind==='selection'?'preferredSelected':'visibleCollections']:clean}};
}
export function collectionPickerRows(collections,{visible=[],selected=[],query='',showAll=false,kind='selection'}={}){
 const include=new Set([...visible,...selected]);
 return collections.filter(c=>matchesCollectionName(c.name,query)&&(kind==='visibility'||showAll||query.trim()||include.has(c.name)));
}
export function collectionReport(info={},report=null){
 const value=report?.kind==='refresh'?report:info.lastSummary;
 return {queued:value?.selectedQueue?.queued??value?.queue?.queued??null,needsReview:value?.refresh?.needsReview??null,dailyLimit:value?.dailyLimit??null,reserved:report?.reserved??info.aiAttemptsReservedToday??null,summary:value||null};
}
