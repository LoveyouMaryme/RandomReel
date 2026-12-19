import test from 'node:test';
import {xpBreakdownRows, journalHighlight} from './xp-breakdown-core.mjs';
import assert from 'node:assert/strict';
import {characterXP, characterLevel, hobbyLevel, jobLevel, levelBand, slotCapacity, diamondCapacity, adventureCapacity} from './progression-core.mjs';
import {calculateReward, durationXP, explorationBonus, estimatedMinutes} from './adventure-reward-core.mjs';
import {practiceSkill, masteryStage, experienceDifficulty} from './skill-mastery-core.mjs';
import {migrateProgression} from './progression-migration.mjs';
import {empty, draw, refuse, assign, abandon, finish, removeAdventure, restoreAdventure, returnToCasino, casinoEligibility, eligible, recoverDiamond, occupied} from './engine-core.mjs';
import {appendCloudReels} from './collection-sync-core.mjs';
import {xpSegments, rewardProgress} from './reward-core.mjs';

const now = Date.parse('2026-12-17T12:00:00Z');
const reel = (id = 'a') => ({
  url: 'https://www.instagram.com/reel/' + id + '/',
  mission: {
    identity: {kind: 'actionable', objective: 'Practice the skill'},
    requirements: {difficulty: 2, safety: 'clear', active_minutes: {minimum:15, maximum:30}},
    progression: {primary_attribute: 'manual', secondary_attributes:['creative','social','creative'], job_ids:[1,1], skill_ids:[2,2]}
  }
});
const assessment = {outcome:'success', difficulty:3, independence:'independent', activeMinutes:30};

test('character thresholds are monotonic and cap at 50; independent curves and unlocks', () => {
  assert.equal(characterXP(5), 1600);
  assert.equal(characterXP(50), 75400);
  for (let level = 2; level <= 50; level++) {
    assert.equal(characterLevel(characterXP(level) - 1), level - 1);
    assert.equal(characterLevel(characterXP(level)), level);
  }
  assert.equal(characterLevel(999999), 50);
  assert.equal(hobbyLevel(33640), 30);
  assert.equal(jobLevel(18050), 20);
  assert.equal(slotCapacity(characterXP(10)), 5);
  assert.equal(diamondCapacity(characterXP(10)), 4);
  assert.equal(diamondCapacity(characterXP(30)), 5);
  assert.equal(levelBand(999999).fraction, 1);
  assert.deepEqual(xpSegments(75399, 75401), [{from:75399,to:75400,l:49},{from:75400,to:75401,l:50}]);
  assert.equal(rewardProgress(75400, 999999).existing, 1);
});

test('exact reward formula, unique skills/jobs, conserved attribute XP, duration boundaries', () => {
  const state = empty();
  const mission = reel().mission;
  assert.equal(estimatedMinutes(mission), 30);
  const reward = calculateReward(mission, assessment, state, now);
  assert.equal(reward.xp, 82);
  assert.equal(reward.breakdown.personal, 2.2);
  assert.deepEqual(reward.attrs, {manual:57, creative:13, social:12});
  assert.deepEqual(reward.jobs, {1:82});
  assert.equal(reward.mastery[2].attempts, 1);
  assert.equal(state.mastery[2], undefined);
  assert.deepEqual([1,14,15,44,45,89,90,179,180,10080].map(durationXP), [0,0,10,10,20,20,35,35,50,50]);
  assert.throws(() => calculateReward(mission, {...assessment,activeMinutes:0}, state, now));
  assert.equal(calculateReward(mission, {...assessment,outcome:'failed'}, state, now).xp, 57);
});

test('exploration requires evidence, less than 10 percent share, and three bonuses per rolling month', () => {
  const state = empty();
  state.attributes = {creative:1000,manual:90};
  state.history = Array.from({length:5}, () => ({outcome:'success'}));
  assert.equal(explorationBonus(state,'manual',now), 10);
  state.attributes.manual = 120;
  assert.equal(explorationBonus(state,'manual',now), 0);
  state.attributes.manual = 90;
  for(let i=0;i<3;i++) state.history.push({outcome:'failed',mission:reel().mission,reward_breakdown:{exploration:10},finished_at:new Date(now-i*86400000).toISOString()});
  assert.equal(explorationBonus(state,'manual',now), 0);
  assert.equal(explorationBonus(state,'manual',now+31*86400000), 10);
});

test('mastery is nondecreasing, tier-stable, and cannot be achieved by failed attempts', () => {
  for (const [tier, minimum] of [['foundational',15],['intermediate',25],['complex',40]]) {
    let state;
    for(let i=0;i<minimum;i++) {
      state=practiceSkill(state,'success','independent',tier);
      if(i<minimum-1) assert.notEqual(masteryStage(state),'mastered');
    }
    assert.equal(masteryStage(state),'mastered');
    const failed=practiceSkill(state,'failed','assisted','foundational');
    assert.equal(failed.points,100);
    assert.equal(failed.tier,tier);
    assert.equal(masteryStage(failed),'mastered');
  }
  let state;
  for(let i=0;i<50;i++) state=practiceSkill(state,'failed','advanced','foundational');
  assert.equal(state.points,0);
  assert.equal(experienceDifficulty(2,[1],{1:state}),3);
  assert.equal(experienceDifficulty(2,[1],{}),2);
});

test('third selection demands decision even with zero diamonds; remove and restore preserve refusal history', () => {
  const state=empty(), item=reel();
  state.reels=[item];
  draw(state,()=>0); refuse(state);
  draw(state,()=>0); refuse(state);
  state.balance=0;
  draw(state,()=>0);
  assert.equal(state.offer,item.url);
  assert.throws(()=>refuse(state));
  assign(state,item);
  assert.equal(state.active[0].final_commitment,true);
  assert.throws(()=>abandon(state,state.active[0].id));
  abandon(state,state.active[0].id,true);
  assert.equal(occupied(state),0);
  assert.deepEqual(eligible(state),[]);
  assert.equal(state.refusals[item.url],2);
  assert.equal(appendCloudReels({...state,reels:[]},{reels:[item]}).added,0);
  restoreAdventure(state,item.url);
  assert.equal(eligible(state).length,1);
  assert.equal(state.refusals[item.url],2);
});

test('zero wallet abandonment frees slot, full wallet never banks progress, completion is once only', () => {
  const state=empty(), item=reel();
  state.reels=[item];
  state.balance=0;
  draw(state,()=>0);
  abandon(state,state.active[0].id);
  assert.equal(occupied(state),0);
  assert.equal(state.cooldowns.length,0);
  draw(state,()=>0);
  state.progress=2;
  const id=state.active[0].id;
  finish(state,id,'I tried',assessment.outcome,assessment.difficulty,assessment.independence,30,now);
  assert.equal(state.balance,1);
  assert.equal(state.xp,82);
  assert.equal(xpBreakdownRows(state.history.at(-1)).reduce((sum,row)=>sum+row.xp,0),82);
  assert.throws(()=>finish(state,id,'Again','success',3,'independent',30,now));
  state.balance=state.cap;
  state.progress=2;
  recoverDiamond(state);
  assert.equal(state.progress,0);
});

test('versioned migration preserves historical data, unlocks and old evidence; no fabricated practice', () => {
  const old=empty();
  delete old.progressionVersion;
  old.xp=115600;
  old.balance=7; old.cap=7;
  old.mastery={2:{attempts:10,evidence:8}};
  old.history=[{id:1,mission:reel().mission,outcome:'success',independence:'independent',after:'Memory',xp:120}];
  old.attributes={manual:99};old.jobs={1:120};old.cooldowns=[now];
  const original=JSON.stringify(old);
  const migrated=migrateProgression(old);
  assert.equal(JSON.stringify(old),original);
  assert.equal(migrated.xp,old.xp);
  assert.deepEqual(migrated.history,old.history);
  assert.deepEqual(migrated.attributes,old.attributes);
  assert.deepEqual(migrated.jobs,old.jobs);
  assert.equal(migrated.mastery[2].attempts,1);
  assert.deepEqual(migrated.legacyMastery,old.mastery);
  assert.equal(migrated.balance,7);
  assert.equal(adventureCapacity(migrated),7);
  assert.equal(migrateProgression(migrated),migrated);
});

test('recorded XP contributions reconcile across outcomes and survive save round trip', () => {
  for (const outcome of ['success','partial','failed']) {
    const reward = calculateReward(reel().mission, {...assessment,outcome}, empty(), now);
    const quest = JSON.parse(JSON.stringify({xp:reward.xp,reward_breakdown:reward.breakdown}));
    assert.equal(xpBreakdownRows(quest).reduce((sum,row)=>sum+row.xp,0),reward.xp);
    assert.ok(xpBreakdownRows(quest).some(row=>row.key==='base'));
  }
  assert.deepEqual(xpBreakdownRows({xp:100}),[]);
  assert.deepEqual(xpBreakdownRows({xp:100,reward_breakdown:{personal:2}}),[]);
});

test('journal highlights only exceptional recorded events, at most one', () => {
  assert.equal(journalHighlight({xp:92}),null);
  assert.equal(journalHighlight({reward_breakdown:{time:50,exploration:0}}),null);
  assert.match(journalHighlight({reward_breakdown:{exploration:10}}).text,/comfort zone/);
  assert.match(journalHighlight({independence_milestone:true}).text,/independence/);
  const event={kind:'skill',event:'mastery',id:'2',title:'Baking'};
  assert.equal(journalHighlight({discoveries:[event],independence_milestone:true,reward_breakdown:{exploration:10}}).event,event);
});

test('casino excludes completed identities, including historical aliases and reimports', () => {
  const state=empty(), done=reel('done'), partial=reel('partial'), failed=reel('failed'), fresh=reel('fresh');
  state.reels=[done,partial,failed,fresh,{...fresh,url:'https://instagram.com/reels/fresh/?igsh=x'}];
  state.history=[{url:'https://instagram.com/reels/done/?igsh=x',outcome:'success'},{url:partial.url,outcome:'partial'},{url:failed.url,outcome:'failed'}];
  assert.deepEqual(eligible(state).map(r=>r.url),[fresh.url]);
  assert.throws(()=>assign(state,done),/unavailable/);
  state.reels=state.reels.filter(r=>r!==done);
  const synced=appendCloudReels(state,{reels:[done]}).state;
  assert.ok(!eligible(synced).some(r=>r.url===done.url));
  assert.deepEqual(eligible(JSON.parse(JSON.stringify(synced))).map(r=>r.url),[fresh.url]);
  state.reels=[done,partial]; state.offer=done.url;
  assert.throws(()=>draw(state),/No eligible/);
});
test('completion immediately removes mission but preserves journal and permits failed retries',()=>{
  for(const outcome of ['success','partial','failed']){
    const state=empty(), item=reel();state.reels=[item];assign(state,item);
    finish(state,state.active[0].id,'Memory',outcome,3,'independent',30,now);
    assert.equal(state.history.length,1);
    assert.equal(eligible(state).length,0);
  }
});

test('intentional retry and partial retry preserve attempts',()=>{const s=empty(),r=reel();s.reels=[r];assign(s,r);finish(s,1,'Memory','failed',3,'independent',30,now);assert.equal(eligible(s).length,0);returnToCasino(s,r.url);assign(s,r);finish(s,2,'Memory','partial',3,'independent',30,now,true);assert.equal(eligible(s).length,1);assert.equal(s.history.length,2);assign(s,r);finish(s,3,'Memory','success',3,'independent',30,now);assert.equal(eligible(s).length,0);assert.equal(s.history.length,3);});

test('casino diagnostics account for every reel without bypassing safety',()=>{const s=empty(),a=reel('a'),b=reel('b'),c=reel('c'),d=reel('d');b.mission=null;c.mission.requirements.safety='unknown';d.mission.identity.kind='inspirational';s.reels=[a,b,c,d,{...a,url:'https://instagram.com/reels/a/?x=1'}];assert.deepEqual(casinoEligibility(s).map(x=>x.reason),['In casino','Awaiting classification','Safety not cleared','Not actionable','Duplicate']);assert.deepEqual(eligible(s),[a]);});
