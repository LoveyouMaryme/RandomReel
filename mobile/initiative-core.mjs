import {isCompleted,validDuration} from './adventure-reward-core.mjs';
import {CHARACTER_HOBBIES} from './character-core.mjs';

export const INITIATIVE_MILESTONES=Object.freeze([
 {count:1,title:'First Steps'},{count:5,title:'Taking Root'},{count:15,title:'Finding Your Way'},
 {count:30,title:'Growing Wild'},{count:50,title:'Free to Bloom'}
]);
const origins=new Set(['manual_reel','self_created']);
const validOrigins=new Set(['roulette','manual_reel','self_created','unknown']);
export function withInitiativeOrigins(state){
 let changed=false;
 const normalize=quests=>(quests||[]).map(q=>{
  if(validOrigins.has(q.origin))return q;
  changed=true;return {...q,origin:'unknown'};
 });
 const active=normalize(state.active),history=normalize(state.history);
 return changed?{...state,active,history}:state;
}
export const isCustomAdventure=q=>q?.origin==='self_created';
export function initiativeStatus(state){
 const ids=new Set((state.history||[]).filter(q=>q.id!=null&&origins.has(q.origin)&&isCompleted(q.outcome)).map(q=>String(q.id)));
 const count=ids.size,earned=INITIATIVE_MILESTONES.filter(m=>m.count<=count).at(-1)||null,next=INITIATIVE_MILESTONES.find(m=>m.count>count)||null;
 return {count,earned,next,fraction:next?(count-(earned?.count||0))/(next.count-(earned?.count||0)):1};
}
export function initiativeCrossings(before,after){
 const a=initiativeStatus(before).count,b=initiativeStatus(after).count;
 return INITIATIVE_MILESTONES.filter(m=>m.count>a&&m.count<=b);
}
export function customMission(input){
 const title=typeof input.title==='string'?input.title.trim():'',objective=typeof input.objective==='string'?input.objective.trim():'';
 if(!title||title.length>100||!objective||objective.length>500)throw Error('Enter a title and an objective');
 if(!CHARACTER_HOBBIES.some(h=>h.key===input.attribute))throw Error('Choose a hobby');
 if(!Number.isInteger(input.difficulty)||input.difficulty<1||input.difficulty>5)throw Error('Choose a difficulty');
 if(!validDuration(input.minutes))throw Error('Enter a duration from 1 to 10080 minutes');
 if(input.safe!==true)throw Error('Confirm that this adventure is safe for you');
 return {identity:{name:title,objective,kind:'actionable'},requirements:{difficulty:input.difficulty,active_minutes:{minimum:input.minutes,maximum:input.minutes},safety:'clear'},progression:{primary_attribute:input.attribute,secondary_attributes:[],job_ids:[],skill_ids:[]}};
}
