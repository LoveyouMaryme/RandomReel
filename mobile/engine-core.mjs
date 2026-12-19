import {customMission,isCustomAdventure} from './initiative-core.mjs';
import {awardTreasureXP,newTreasure} from './treasure-core.mjs';
import {masteryStage as independenceStage} from './skill-mastery-core.mjs';
import {rewardMilestones} from './reward-core.mjs';
import {journalMilestones} from './journal-index-core.mjs';
import {validReflection} from './journal-core.mjs';
import {characterLevel, slotCapacity, adventureCapacity, walletCapacity} from './progression-core.mjs';
import {calculateReward, validDuration} from './adventure-reward-core.mjs';
import {PROGRESSION_VERSION} from './progression-migration.mjs';
import {reelKey} from './collection-sync-core.mjs';
import {effectiveReel, hazardousReelKeys, personalSafety} from './adventure-review-core.mjs';

export const level = characterLevel;
export const capacity = slotCapacity;
export const score = skill => (skill.points || 0) / 100;
export const rejectionCount = (state, url) => state.refusals[url] || 0;
export const finalDecision = (state, url) => rejectionCount(state, url) >= 2;
export const isRemoved = (state, url) => state.removed.some(value => value === url || (reelKey(url) && reelKey(value) === reelKey(url)));

export const identity = url => reelKey(url) ? 'instagram:'+reelKey(url) : url;
export const isFavorite = (state,url) => !!state.favorites?.[identity(url)];
export function toggleFavorite(state,url) {
  if (!state.reels.some(r=>identity(r.url)===identity(url))) throw Error('Unknown adventure');
  state.favorites={...state.favorites};
  const key=identity(url);
  if(state.favorites[key]) delete state.favorites[key]; else state.favorites[key]=true;
}
export const selectionWeight = (state,url) => Math.max(.000001,.7 ** rejectionCount(state,url))*(isFavorite(state,url)?3:1);
export function attemptsFor(state,url) {
  return state.history.filter(q=>identity(q.url)===identity(url)&&q.outcome!=='abandoned');
}
export function returnToCasino(state,url) {
  if (!state.reels.some(r=>identity(r.url)===identity(url)) || isRemoved(state,url) || state.active.some(q=>identity(q.url)===identity(url)) || !attemptsFor(state,url).length) throw Error('Adventure unavailable');
  state.requeued={...state.requeued,[identity(url)]:true};
  state.excluded=state.excluded.filter(value=>identity(value)!==identity(url));
}
export function casinoEligibility(state) {
  const active=new Set(state.active.map(q=>identity(q.url)));
  const retired=new Set(state.history.filter(q=>['success','partial','failed'].includes(q.outcome)&&!state.requeued?.[identity(q.url)]).map(q=>identity(q.url)));
  const excluded=new Set(state.excluded.map(identity)), removed=new Set(state.removed.map(identity));
  const seen=new Set(), hazardKeys=hazardousReelKeys(state);
  return state.reels.map(reel=>{
    const key=identity(reel.url), mission=effectiveReel(state,reel).mission;
    let reason;
    if(removed.has(key)) reason='Removed';
    else if(active.has(key)) reason='Active';
    else if(retired.has(key)) reason='Attempted';
    else if(excluded.has(key)) reason='Deferred';
    else if(!mission?.identity?.kind) reason='Awaiting classification';
    else if(mission.identity.kind!=='actionable') reason='Not actionable';
    else if(typeof mission.identity.objective!=='string'||!mission.identity.objective.trim()) reason='Missing objective';
    else if(!personalSafety(state,reel,hazardKeys)) reason='Safety not cleared';
    else if(seen.has(key)) reason='Duplicate';
    else {reason='In casino';seen.add(key);}
    return {reel,reason};
  });
}
export function eligible(state) {
  return casinoEligibility(state).filter(row=>row.reason==='In casino').map(row=>effectiveReel(state,row.reel));
}
export const occupied = state => state.active.length;
function requireSlot(state) {
  if (occupied(state) >= adventureCapacity(state)) throw Error('All slots occupied');
}
function startReel(state, reel, origin) {
  requireSlot(state);
  if (!eligible(state).some(item => item.url === reel.url)) throw Error('Adventure unavailable');
  if(state.requeued) delete state.requeued[identity(reel.url)];
  const stored=state.reels.find(item=>item.url===reel.url);
  reel=effectiveReel(state,stored);
  stored.is_new=false;
  state.active.push({
    id: state.nextId++, url: reel.url, mission: reel.mission,
    thumbnail_url: reel.thumbnail_url || null, accepted_at: new Date().toISOString(),
    origin, final_commitment: finalDecision(state, reel.url)
  });
  state.offer = null;
  state.excluded = [];
}

export function assign(state,reel){return startReel(state,reel,'roulette');}
function requireManualStart(state){
  requireSlot(state);
  if(state.offer)throw Error('Resolve the current roulette offer before choosing your own adventure');
}
export function chooseManualAdventure(state,url){
  requireManualStart(state);
  const reel=eligible(state).find(r=>identity(r.url)===identity(url));
  if(!reel)throw Error('Adventure unavailable');
  startReel(state,reel,'manual_reel');
}
export function createCustomAdventure(state,input){
  requireManualStart(state);
  const mission=customMission(input),id=state.nextId++;
  state.active.push({id,url:'sidebloom://adventure/'+id,mission,origin:'self_created',accepted_at:new Date().toISOString(),final_commitment:false});
}

export function draw(state, rng = Math.random) {
  requireSlot(state);
  const pool = eligible(state);
  if (!pool.length) throw Error('No eligible quests');
  let reel = pool.find(item => item.url === state.offer);
  if (!reel) {
    const weights = pool.map(item => selectionWeight(state,item.url));
    let cursor = rng() * weights.reduce((sum, weight) => sum + weight, 0);
    reel = pool.find((item, index) => (cursor -= weights[index]) < 0) || pool[pool.length - 1];
  }
  state.reels.find(item=>item.url===reel.url).is_new=false;
  if (state.balance === 0 && !finalDecision(state, reel.url)) assign(state, reel);
  else state.offer = reel.url;
}

export function refuse(state) {
  const url = state.offer;
  if (!url || !state.balance || finalDecision(state, url)) throw Error('Choose to commit or remove this adventure');
  state.balance--;
  state.refusals[url] = rejectionCount(state, url) + 1;
  state.excluded.push(url);
  state.offer = null;
  // A small inventory must not become permanently exhausted by one spin session.
  if (!eligible(state).length) state.excluded = [];
}

export function removeAdventure(state, url) {
  if (!state.reels.some(reel => reel.url === url)) throw Error('Unknown reel');
  if (!isRemoved(state, url)) state.removed.push(url);
  if(state.requeued) delete state.requeued[identity(url)];
  if (state.offer === url) state.offer = null;
  state.excluded = state.excluded.filter(value => value !== url);
  for (const quest of state.active.filter(item => item.url === url)) {
    state.history.push({...quest, outcome: 'abandoned', removal: true, finished_at: new Date().toISOString()});
  }
  state.active = state.active.filter(quest => quest.url !== url);
}

export function restoreAdventure(state, url) {
  if (!state.reels.some(reel => reel.url === url)) throw Error('Unknown reel');
  state.removed = state.removed.filter(value => value !== url && !(reelKey(url) && reelKey(value) === reelKey(url)));
  state.excluded = state.excluded.filter(value => value !== url);
}

export function abandon(state, id, confirmRemoval = false) {
  const quest = state.active.find(item => item.id === id);
  if (!quest) throw Error('Unknown quest');
  if (quest.final_commitment || finalDecision(state, quest.url)) {
    if (!confirmRemoval) throw Error('Confirm permanent removal');
    removeAdventure(state, quest.url);
    return;
  }
  state.refusals[quest.url] = rejectionCount(state, quest.url) + 1;
  if (state.balance) state.balance--;
  state.history.push({...quest, outcome: 'abandoned', finished_at: new Date().toISOString()});
  state.active = state.active.filter(item => item.id !== id);
}

export function recoverDiamond(state) {
  if (state.balance >= state.cap) { state.progress = 0; return; }
  state.progress++;
  if (state.progress >= 3) {
    state.balance++;
    state.progress = 0;
  }
}

export function unlockWallet(state) {
  const cap = Math.max(state.cap, walletCapacity(state));
  state.balance += cap - state.cap;
  state.cap = cap;
  if (state.balance === cap) state.progress = 0;
}

export function finish(state, id, after, outcome, difficulty, independence, activeMinutes, now = Date.now(), retry = false) {
  const quest = state.active.find(item => item.id === id);
  if (!quest || !validReflection(after)) throw Error('Complete all journal fields');
  const minutes = activeMinutes ?? quest.assessment?.activeMinutes;
  if (!validDuration(minutes)) throw Error('Enter your active duration');
  const prior = {jobs: {...state.jobs}, mastery: {...state.mastery}, xp: state.xp, attributes: {...state.attributes}};
  const reward = calculateReward(quest.mission, {outcome, difficulty, independence, activeMinutes: minutes}, state, now);
  recoverDiamond(state);
  awardTreasureXP(state,quest.id,reward.xp);
  state.xp += reward.xp;
  unlockWallet(state);
  state.mastery = reward.mastery;
  for (const [target, values] of [[state.attributes, reward.attrs], [state.jobs, reward.jobs]]) {
    for (const [key, value] of Object.entries(values)) target[key] = (target[key] || 0) + value;
  }
  const independenceMilestone = outcome === 'success' && ['independent','advanced'].includes(independence) && [...new Set(quest.mission?.progression?.skill_ids || [])].some(id => {
    const previous = independenceStage(prior.mastery[id]);
    const next = independenceStage(state.mastery[id]);
    return previous !== next && ['capable','confident'].includes(next);
  });
  state.history.push({...quest, after, outcome, difficulty, independence, activeMinutes: minutes, xp: reward.xp, independence_milestone: independenceMilestone,
    reward_breakdown: reward.breakdown, gains: {attributes: reward.attrs, jobs: reward.jobs},
    discoveries: rewardMilestones(prior, state, quest), journal_milestones: journalMilestones(prior, state),
    finished_at: new Date(now).toISOString()});
  state.active = state.active.filter(item => item.id !== id);
  if(outcome==='partial'&&retry&&!isCustomAdventure(quest)) returnToCasino(state,quest.url);
}

export const empty = () => ({
  progressionVersion: PROGRESSION_VERSION, reels: [], active: [], history: [], removed: [], excluded: [],
  offer: null, refusals: {}, balance: 3, cap: 3, progress: 0, xp: 0, attributes: {}, jobs: {},
  mastery: {}, cooldowns: [], nextId: 1, treasure:newTreasure()
});
