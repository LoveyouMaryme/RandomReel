import {knownEntries,knownLabel,labelName} from './taxonomy-labels.mjs';
import {masteryStage} from './skill-mastery-core.mjs';
import {jobLevel} from './progression-core.mjs';
import {reelKey} from './collection-sync-core.mjs';

// Display-only metadata. The existing attribute keys and progression curves
// remain authoritative.
export const CHARACTER_HOBBIES=Object.freeze([
  {key:'social',label:'Social',icon:'people-outline',color:'#896092',background:'#EEE4F1',description:'Grow through connection, communication and shared experiences.'},
  {key:'physical',label:'Physical',icon:'barbell-outline',color:'#A95558',background:'#F4E1DC',description:'Grow through movement, physical challenges and active adventures.'},
  {key:'creative',label:'Creativity',icon:'color-palette-outline',color:'#987229',background:'#F4EBD4',description:'Grow through imagination, self-expression and making original things.'},
  {key:'intellectual',label:'Mind',icon:'bulb-outline',color:'#47778E',background:'#E1EDF0',description:'Grow through learning, curiosity and problem-solving.'},
  {key:'manual',label:'Hands',icon:'hand-left-outline',color:'#4D7C62',background:'#E2ECE0',description:'Grow through practical, hands-on activities and making things.'},
]);
export const UNCLASSIFIED_HOBBY={key:'unclassified',label:'Unclassified',icon:'help-circle-outline',color:'#77796E',background:'#EAE2D8'};
const HOBBY_KEYS=CHARACTER_HOBBIES.map(hobby=>hobby.key);
const number=value=>typeof value==='number'&&Number.isFinite(value)&&value>0?value:0;

export function radarGeometry(attributes={}) {
  const center={x:170,y:145},radius=80;
  const values=HOBBY_KEYS.map(key=>number(attributes?.[key]));
  const maximum=Math.max(1,...values);
  const point=(index,scale)=>{
    const angle=index*2*Math.PI/HOBBY_KEYS.length;
    return {x:center.x+Math.sin(angle)*radius*scale,y:center.y-Math.cos(angle)*radius*scale};
  };
  const polygon=scale=>HOBBY_KEYS.map((_,index)=>point(index,scale));
  const points=values.map((value,index)=>point(index,value/maximum));
  return {center,axes:polygon(1),rings:[.25,.5,.75,1].map(polygon),points,empty:values.every(value=>value===0)};
}

function primaryHobby(quest) {
  const primary=quest.mission?.progression?.primary_attribute;
  if(HOBBY_KEYS.includes(primary))return primary;
  // Legacy journal records may retain actual XP gains but not a mission's
  // primary attribute. Use the largest recorded contribution, never a guess.
  return HOBBY_KEYS.reduce((best,key)=>number(quest.gains?.attributes?.[key])>number(quest.gains?.attributes?.[best])?key:best,null);
}

function discoveryIds(quest,kind) {
  const ids=quest.mission?.progression?.[kind+'_ids']||[];
  const rewarded=kind==='job'?Object.keys(quest.gains?.jobs||{}).filter(id=>number(quest.gains.jobs[id])>0):[];
  return new Set([...ids,...rewarded].map(String));
}

function countEvidence(records,kind) {
  const evidence=new Map();
  for(const record of records) {
    const hobby=primaryHobby(record);
    if(!hobby)continue;
    for(const id of discoveryIds(record,kind)) {
      if(!evidence.has(id))evidence.set(id,new Map());
      const counts=evidence.get(id);
      counts.set(hobby,(counts.get(hobby)||0)+1);
    }
  }
  return evidence;
}

function strongestHobby(counts) {
  if(!counts)return null;
  return HOBBY_KEYS.reduce((best,key)=>(counts.get(key)||0)>(counts.get(best)||0)?key:best,null);
}

function hasName(state,kind,id) {
  // A remote numeric ID without its taxonomy label is not a skill or job name.
  return knownLabel(state,kind,id)&&(!String(id).startsWith('cloud:')||!!state.taxonomy?.[kind]?.[id]);
}

function uniqueClassifiedReels(reels) {
  const seen=new Set();
  return reels.filter(reel=>{
    if(reel.mission?.identity?.kind!=='actionable')return false;
    const key=reelKey(reel.url)||reel.url;
    if(!key)return true;
    if(seen.has(key))return false;
    seen.add(key);
    return true;
  });
}

function discoveredEntries(state,kind) {
  const entries=knownEntries(state,kind,kind==='job'?state.jobs:state.mastery);
  return entries.flatMap(([id,value])=>{
    const stage=kind==='skill'?masteryStage(value||{}):null;
    if(!hasName(state,kind,id)||(kind==='job'&&!number(value))||(kind==='skill'&&stage==='undiscovered'))return [];
    return [{id:String(id),name:labelName(state,kind,id),level:kind==='job'?jobLevel(value):null,stage}];
  });
}

// Each discovery appears exactly once. Prefer completed adventure evidence
// over unattempted reels. If neither can classify a legacy item, retain it in
// an explicit unclassified group rather than inventing a hobby.
export function discoveryGroups(state,kind) {
  const completed=(state.history||[]).filter(quest=>['success','partial','failed'].includes(quest.outcome));
  const history=countEvidence(completed,kind);
  const inventory=countEvidence(uniqueClassifiedReels(state.reels||[]),kind);
  const groups=new Map([...CHARACTER_HOBBIES,UNCLASSIFIED_HOBBY].map(hobby=>[hobby.key,{hobby,entries:[]}]));
  for(const entry of discoveredEntries(state,kind)) {
    const hobby=strongestHobby(history.get(entry.id))||strongestHobby(inventory.get(entry.id))||UNCLASSIFIED_HOBBY.key;
    groups.get(hobby).entries.push(entry);
  }
  return [...groups.values()].filter(group=>group.entries.length).map(group=>({
    ...group,entries:group.entries.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id)),
  }));
}

export const discoveryCount=groups=>groups.reduce((total,group)=>total+group.entries.length,0);

// A tied or brand-new character has no single strongest hobby.
export function strongestAttribute(attributes={}) {
  const maximum=Math.max(0,...HOBBY_KEYS.map(key=>number(attributes?.[key])));
  const leaders=HOBBY_KEYS.filter(key=>number(attributes?.[key])===maximum);
  return maximum>0&&leaders.length===1?leaders[0]:null;
}

// Job titles are cosmetic selections from genuinely discovered, named jobs.
export function jobTitleOptions(state) {
  return discoveredEntries(state,'job').sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}

export function equippedJobTitle(state) {
  return jobTitleOptions(state).find(entry=>entry.id===String(state.equippedJobId))||null;
}

export function equipJobTitle(state,id) {
  if(id===null){delete state.equippedJobId;return;}
  const entry=jobTitleOptions(state).find(option=>option.id===String(id));
  if(!entry)throw Error('Choose a discovered job');
  state.equippedJobId=entry.id;
}

export function recentAttributeAdventures(history,key,limit=3) {
  return (history||[]).filter(quest=>quest.outcome!=='abandoned'&&!quest.journalHidden&&number(quest.gains?.attributes?.[key])>0)
    .slice().sort((a,b)=>(Date.parse(b.finished_at)||0)-(Date.parse(a.finished_at)||0))
    .slice(0,limit);
}
