import {memoryItems} from './memory-core.mjs';
import {hobbyMilestones,rewardLevel} from './reward-core.mjs';

export const HOBBIES=Object.freeze([['All','All'],['social','Social'],['physical','Physical'],['creative','Creativity'],['intellectual','Mind'],['manual','Hands']]);
export const journalTitle=q=>q?.mission?.identity?.name||q?.title||'Quest';
export const journalHobby=q=>q?.mission?.progression?.primary_attribute||'Unclassified';
export function coverCandidates(q){
  const valid=uri=>typeof uri==='string'&&uri.startsWith('file://')&&uri.length>7;
  return [...new Set([q.cover_uri,...memoryItems(q).filter(m=>m.kind==='photo').map(m=>m.uri)].filter(valid))];
}
export function journalMilestones(before,after){
  const events=[];
  for(let l=rewardLevel(before.xp)+1;l<=rewardLevel(after.xp);l++)events.push({kind:'player',event:'level',level:l,title:'Level '+l,icon:'ribbon-outline'});
  return [...events,...hobbyMilestones(before,after)];
}
export function entryMilestones(q,hobby='All'){
  return [...(q.journal_milestones||[]),...(q.discoveries||[])].filter(m=>['player','hobby','job','skill'].includes(m.kind)&&(hobby==='All'||m.attribute===hobby));
}
export function milestoneTitle(m){
  if(m.kind==='player')return 'Adventurer reached Level '+m.level+'!';
  if(m.kind==='hobby')return (HOBBIES.find(([k])=>k===m.attribute)?.[1]||m.title)+' reached Level '+m.level+'!';
  return m.event==='level'?m.title+' · Level '+m.level:m.title;
}
export function setJournalHidden(quest,hidden){
  if(!quest||quest.outcome==='abandoned')throw Error('Missing journal adventure');
  if(hidden)quest.journalHidden=true;else delete quest.journalHidden;
}
export function journalSections(history,{hobby='All',search='',contribution=null,hidden=false}={}){
  const query=search.trim().toLocaleLowerCase(),groups=new Map();
  const date=q=>{const value=q.finished_at;if(!value)return NaN;if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value))return Date.parse(value+'T00:00:00');return Date.parse(value)};
  const entries=history.map((q,i)=>({q,i,ts:date(q)})).filter(({q})=>q.outcome!=='abandoned'&&!!q.journalHidden===hidden&&(hobby==='All'||journalHobby(q)===hobby)&&(!contribution||Number(q.gains?.[contribution.group]?.[contribution.key])>0)&&journalTitle(q).toLocaleLowerCase().includes(query)).sort((a,b)=>(Number.isFinite(b.ts)?b.ts:-Infinity)-(Number.isFinite(a.ts)?a.ts:-Infinity)||b.i-a.i);
  for(const {q,ts} of entries){
    const d=Number.isFinite(ts)?new Date(ts):null;
    const key=d?d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'):'undated';
    if(!groups.has(key))groups.set(key,{key,title:d?d.toLocaleDateString(undefined,{month:'long',year:'numeric'}):'Undated adventures',entries:[]});
    groups.get(key).entries.push({q,day:d?String(d.getDate()).padStart(2,'0'):'',month:d?d.toLocaleDateString(undefined,{month:'short'}):'',dateKey:d?key+'-'+String(d.getDate()).padStart(2,'0'):'undated',weekday:d?d.toLocaleDateString(undefined,{weekday:'short'}):'',time:d&&typeof q.finished_at==='string'&&/T\d{2}:\d{2}/.test(q.finished_at)?d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',hour12:false}):'',milestones:entryMilestones(q,hobby)});
  }
  return [...groups.values()];
}

export const localMonthKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
export function journalArchive(sections,now=new Date()){
 const current=localMonthKey(now),year=String(now.getFullYear()),out=[],years=new Map();
 for(const section of sections){
  const item={...section,kind:'month',current:section.key===current};
  const y=section.key.slice(0,4);
  if(section.key==='undated'||y===year){out.push(item);continue}
  if(!years.has(y)){const node={kind:'year',key:y,title:y,months:[]};years.set(y,node);out.push(node)}
  years.get(y).months.push(item);
 }
 return out;
}
export function journalDays(entries){
 const days=new Map();
 for(const e of entries){if(!days.has(e.dateKey))days.set(e.dateKey,{key:e.dateKey,day:e.day,weekday:e.weekday,entries:[]});days.get(e.dateKey).entries.push(e)}
 return [...days.values()];
}
export function memoryPreview(q,limit=3){
 const items=memoryItems(q).filter(m=>['photo','video','text','audio'].includes(m.kind));
 const preferred=items.find(m=>m.kind==='photo'&&m.uri===q.cover_uri);
 const ordered=preferred?[preferred,...items.filter(m=>m!==preferred)]:items;
 // Prefer a photo as hero (or a video if no photo); preserve order for remaining memories.
 const hero=preferred||ordered.find(m=>m.kind==='photo')||ordered.find(m=>m.kind==='video')||ordered[0];
 const max=Math.max(0,Math.min(3,limit));
 const custom=!!(items.length&&q.cover_uri&&!preferred&&coverCandidates(q)[0]===q.cover_uri);
 const chosen=hero?[hero,...ordered.filter(m=>m!==hero)].slice(0,custom?Math.max(0,max-1):max):[];
 const previews=custom&&max>0?[{id:'custom-cover',kind:'photo',uri:q.cover_uri,customCover:true},...chosen]:chosen;
 return {items:previews,overflow:items.length-chosen.length,count:items.length};
}
