import {identity} from './engine-core.mjs';
export const REVIEW_REASONS=['Safety not cleared','Not actionable','Awaiting classification','Missing objective'];
export function reviewDraft(reel){
 const m=reel.mission||{},r=m.requirements||{},p=m.progression||{};
 return {name:m.identity?.name||reel.title||'',objective:m.identity?.objective||'',hobby:p.primary_attribute||'manual',minutes:String(r.active_minutes?.maximum||30),difficulty:String(r.difficulty||2),safety:r.safety==='clear'?'clear':'unknown',jobs:(p.job_ids||[]).map(String),skills:(p.skill_ids||[]).map(String)};
}
export function saveReview(state,url,draft){
 const reel=state.reels.find(r=>identity(r.url)===identity(url));
 if(!reel)throw Error('Adventure not found');
 const minutes=Number(draft.minutes),difficulty=Number(draft.difficulty);
 if(!draft.name.trim()||!draft.objective.trim()||!['manual','creative','social','physical','intellectual'].includes(draft.hobby)||!Number.isInteger(minutes)||minutes<1||minutes>10080||!Number.isInteger(difficulty)||difficulty<1||difficulty>5||!['clear','unknown','review_required'].includes(draft.safety))throw Error('Complete the adventure fields');
 const original=reel.mission||{}, req=original.requirements||{},p=original.progression||{};
 if(!Object.prototype.hasOwnProperty.call(reel,'original_mission'))reel.original_mission=reel.mission?JSON.parse(JSON.stringify(reel.mission)):null;
 reel.mission={...original,identity:{...original.identity,kind:'actionable',name:draft.name.trim(),objective:draft.objective.trim()},requirements:{...req,active_minutes:{minimum:minutes,maximum:minutes},total_minutes:null,difficulty,safety:draft.safety},progression:{...p,primary_attribute:draft.hobby,secondary_attributes:(p.secondary_attributes||[]).filter(x=>x!==draft.hobby),job_ids:[...new Set(draft.jobs)],skill_ids:[...new Set(draft.skills)]}};
 reel.manual_review={reviewed_at:new Date().toISOString(),safety:draft.safety};
}
