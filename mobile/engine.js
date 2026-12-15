import {rewardMilestones} from './reward-core.mjs';
import {journalMilestones} from './journal-index-core.mjs';
import {validReflection} from './journal-core.mjs';
// Pure game rules shared by Android and iOS. No HTTP dependencies.
export const level = xp => 1 + Math.floor(Math.sqrt(Math.floor(xp / 100)));
export const capacity = xp => 3 + [5,10,20,35,50].filter(n => level(xp)>=n).length;
export const score = s => (1.5+s.evidence)/(3+s.attempts);
export function reward(m,outcome,independence,mastery) {
 const base=m.requirements.difficulty||2, p=m.progression;
 const ids=[...new Set(p.skill_ids||[])], states=ids.map(id=>mastery[id]||{evidence:0,attempts:0});
 const min=Math.min(...states.map(score));
 const personal=states.length&&states.every(s=>s.attempts>=3)?Math.max(1,Math.min(5,base+(min>=.7?-1:min<.35?1:0))):base;
 const xp=Math.floor((60+20*base+15*Math.max(0,personal-base))*({success:100,partial:75,failed:50}[outcome])/100);
 const attrs={}, jobs={}; const primary=p.primary_attribute, secondary=[...new Set(p.secondary_attributes||[])].filter(a=>a!==primary).sort();
 if(primary){const main=secondary.length?Math.floor((xp*70+50)/100):xp;attrs[primary]=main;secondary.forEach((a,i)=>attrs[a]=Math.floor((xp-main)/secondary.length)+(i<(xp-main)%secondary.length?1:0));}
 for(const id of p.job_ids||[])jobs[id]=xp;
 ids.forEach((id,i)=>{const s=states[i];mastery[id]={attempts:s.attempts+1,evidence:s.evidence+({success:1,partial:.6,failed:.2}[outcome])*(.5+.5*({assisted:.25,guided:.5,independent:.85,advanced:1}[independence]))*(.5+.1*base)};});
 return {xp,attrs,jobs,personal};
}
export function eligible(s){return s.reels.filter(r=>r.mission?.identity.kind==='actionable'&&r.mission.identity.objective?.trim()&&r.mission.requirements.safety==='clear'&&!s.removed.includes(r.url)&&!s.active.some(q=>q.url===r.url)&&!s.excluded.includes(r.url));}
export function occupied(s){return s.active.length+s.cooldowns.filter(t=>t>Date.now()).length;}
export function assign(s,r){if(occupied(s)>=capacity(s.xp))throw Error('All slots occupied');s.active.push({id:s.nextId++,url:r.url,mission:r.mission,source:r.source,thumbnail_url:r.thumbnail_url||null,accepted_at:new Date().toISOString()});s.offer=null;s.excluded=[];}
export function draw(s,rng=Math.random){if(occupied(s)>=capacity(s.xp))throw Error('All slots occupied');const pool=eligible(s);if(!pool.length)throw Error('No eligible quests');let r=pool.find(r=>r.url===s.offer);if(!r){const w=pool.map(r=>Math.max(.000001,.7**(s.refusals[r.url]||0)));let n=rng()*w.reduce((a,b)=>a+b,0);r=pool.find((_,i)=>(n-=w[i])<0)||pool[pool.length-1];}if(s.balance===0)assign(s,r);else s.offer=r.url;}
export function refuse(s){if(!s.offer||!s.balance)throw Error('No refusable offer');s.balance--;s.refusals[s.offer]=(s.refusals[s.offer]||0)+1;s.excluded.push(s.offer);s.offer=null;}
export function finish(s,id,after,outcome,difficulty,independence){const q=s.active.find(q=>q.id===id);if(!q||!validReflection(after)||!['success','partial','failed'].includes(outcome)||!Number.isInteger(difficulty)||difficulty<1||difficulty>5||!['assisted','guided','independent','advanced'].includes(independence))throw Error('Complete all journal fields');const prior={jobs:{...s.jobs},mastery:{...s.mastery},xp:s.xp,attributes:{...s.attributes}};const r=reward(q.mission,outcome,independence,s.mastery);s.progress=(s.progress+1)%3;if(!s.progress)s.balance=Math.min(s.cap,s.balance+1);s.xp+=r.xp;const cap=Math.max(s.cap,capacity(s.xp));s.balance+=cap-s.cap;s.cap=cap;for(const [target,values] of [[s.attributes,r.attrs],[s.jobs,r.jobs]])for(const [k,v] of Object.entries(values))target[k]=(target[k]||0)+v;s.history.push({...q,after,outcome,difficulty,independence,xp:r.xp,gains:{attributes:r.attrs,jobs:r.jobs},discoveries:rewardMilestones(prior,s,q),journal_milestones:journalMilestones(prior,s),finished_at:new Date().toISOString()});s.active=s.active.filter(q=>q.id!==id);}
export function abandon(s,id){const q=s.active.find(q=>q.id===id);if(!q)throw Error('Unknown quest');s.refusals[q.url]=(s.refusals[q.url]||0)+1;if(s.balance)s.balance--;else s.cooldowns.push(Date.now()+86400000);s.history.push({...q,outcome:'abandoned',finished_at:new Date().toISOString()});s.active=s.active.filter(q=>q.id!==id);}
export const empty=()=>({reels:[],active:[],history:[],removed:[],excluded:[],offer:null,refusals:{},balance:3,cap:3,progress:0,xp:0,attributes:{},jobs:{},mastery:{},cooldowns:[],nextId:1});
