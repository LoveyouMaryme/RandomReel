import {masteryStage} from './skill-mastery-core.mjs';
import {characterLevel, hobbyLevel, jobLevel, levelBand} from './progression-core.mjs';
import {knownLabel,labelName,labelIcon} from './taxonomy-labels.mjs';
export const ATTRIBUTE_PALETTE=Object.freeze({
 social:['#F1E0E5','#A36C80','Social','people-outline'],
 physical:['#F4E1D1','#B47B4D','Physical','fitness-outline'],
 creative:['#E9E1F1','#8971A5','Creativity','color-palette-outline'],
 intellectual:['#E0E9EE','#52788B','Intellectual','bulb-outline'],
 manual:['#E0EBDD','#46754A','Manual','hand-left-outline']
});
export const iconPalette=key=>ATTRIBUTE_PALETTE[key]||['#EAE2D8','#465744','Unknown','sparkles-outline'];
export const rewardLevel = characterLevel;
export function xpBand(x, l = characterLevel(x)) {
 const band = levelBand(x, 'character', l);
 return {l, high: band.high, f: band.fraction};
}
export function xpSegments(from, to, kind = 'character') {
 const result = [];
 let x = from;
 while (x < to) {
  const band = levelBand(x, kind);
  const end = band.capped ? to : Math.min(to, band.high);
  result.push({from:x, to:end, l:band.level});
  x = end;
 }
 return result.length ? result : [{from,to,l:levelBand(from, kind).level}];
}
export function attributeRows(before,after){return Object.entries(after.attributes||{}).filter(([k,v])=>v>(before.attributes?.[k]||0)).map(([k,to])=>({key:k,from:before.attributes?.[k]||0,to}))}
export function rewardMilestones(before,after,quest){const p=quest?.mission?.progression||{},rows=[];for(const [kind,group,ids] of [['job','jobs',p.job_ids],['skill','mastery',p.skill_ids]]){for(const id of new Set(ids||[])){const prior=before[group]?.[id],next=after[group]?.[id];if(!next||!knownLabel(after,kind,id))continue;const title=labelName(after,kind,id),base={kind,id:String(id),title,icon:labelIcon(title,kind),attribute:p.primary_attribute||null};if(prior===undefined)rows.push({...base,event:'discovery'});else if(kind==='job'&&jobLevel(next)>jobLevel(prior))rows.push({...base,event:'level',level:jobLevel(next)});else if(kind==='skill'&&masteryStage(prior)!=='mastered'&&masteryStage(next)==='mastered')rows.push({...base,event:'mastery'});}}return rows}
export function recordedExplorationBonus(quest){const value=quest?.reward_breakdown?.exploration;return Number.isFinite(value)&&value>0?value:0}
export function recoveredRefusal(before){return before.progress===2&&before.balance<before.cap}

// Hobby levels are attribute XP levels, not skill mastery. Compute from the
// actual pre/post reward snapshots, separately from persisted discoveries.
export function hobbyMilestones(before,after){return attributeRows(before,after).filter(row=>ATTRIBUTE_PALETTE[row.key]&&hobbyLevel(row.to)>hobbyLevel(row.from)).map(row=>{const p=iconPalette(row.key);return {kind:'hobby',id:row.key,title:p[2],icon:p[3],attribute:row.key,event:'level',level:hobbyLevel(row.to)}})}
export function notificationQueue(before,after,quest){return (quest?.discoveries??rewardMilestones(before,after,quest)).filter(item=>item.kind==='job'||item.kind==='skill')}

// Keep major celebrations separate from lightweight discovery notifications.
export function rewardPresentation(before,after,quest){return {hobbies:hobbyMilestones(before,after),notifications:notificationQueue(before,after,quest)}}

// Level-local labels and two-tone reward bar share the same boundaries.
// On rollover, only earned XP that belongs to the new level is shown.
export function rewardProgress(from, value, l, kind = 'character') {
 const band = levelBand(value, kind, l);
 if (band.capped) return {current:band.low, required:band.low, existing:1, earned:0};
 const span = band.high - band.low;
 const total = Math.max(0, Math.min(span, value - band.low));
 const existing = Math.min(total, Math.max(0, Math.min(span, from - band.low)));
 return {current:total, required:span, existing:existing/span, earned:(total-existing)/span};
}

// Show the recovery wallet only for an actual three-adventure refill.
// A concurrent capacity increase is presented by the separate slot celebration.
export function refusalWallet(before,after,complete=false){
 if(!recoveredRefusal(before)||!(after.balance>before.balance))return null;
 return {capacity:before.cap,filled:before.balance+(complete?1:0),recovered:complete?before.balance:null};
}

// Recovery animation timings from the approved prototype. The shimmer loops
// only while the reward wallet is mounted; it never repeats sound or recovery.
export const REFUSAL_ANIMATION=Object.freeze({fillMs:480,bounceUpMs:340,bounceDownMs:510,shimmerMs:2400,starDelays:Object.freeze([0,350,700])});
