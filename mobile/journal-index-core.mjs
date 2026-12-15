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
export function journalSections(history,{hobby='All',search='',contribution=null}={}){
  const query=search.trim().toLocaleLowerCase(),groups=new Map();
  const date=q=>q.finished_at?Date.parse(q.finished_at):NaN;
  const entries=history.map((q,i)=>({q,i,ts:date(q)})).filter(({q})=>q.outcome!=='abandoned'&&(hobby==='All'||journalHobby(q)===hobby)&&(!contribution||Number(q.gains?.[contribution.group]?.[contribution.key])>0)&&journalTitle(q).toLocaleLowerCase().includes(query)).sort((a,b)=>(Number.isFinite(b.ts)?b.ts:-Infinity)-(Number.isFinite(a.ts)?a.ts:-Infinity)||b.i-a.i);
  for(const {q,ts} of entries){
    const d=Number.isFinite(ts)?new Date(ts):null;
    const key=d?d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'):'undated';
    if(!groups.has(key))groups.set(key,{key,title:d?d.toLocaleDateString(undefined,{month:'long',year:'numeric'}):'Undated adventures',entries:[]});
    groups.get(key).entries.push({q,day:d?String(d.getDate()).padStart(2,'0'):'',month:d?d.toLocaleDateString(undefined,{month:'short'}):'',milestones:entryMilestones(q,hobby)});
  }
  return [...groups.values()];
}
