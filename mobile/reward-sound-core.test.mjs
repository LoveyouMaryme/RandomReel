import test from 'node:test';import assert from 'node:assert/strict';import {REWARD_SOUNDS,rewardHaptic,xpSoundPlan,XP_SOUND_TIMING} from './reward-sound-core.mjs';
test('reward fills and discovery never vibrate; check and milestones have distinct feedback',()=>{for(const event of ['reward-overall-fill','reward-hobby-fill','reward-overall-finish','reward-hobby-finish','reward-discovery','reward-job-level','reward-refill'])assert.equal(rewardHaptic(event),null);assert.equal(rewardHaptic('reward-check'),'light');assert.equal(rewardHaptic('reward-hobby-level'),'hobby');assert.equal(rewardHaptic('reward-player-level'),'grand')});
test('player crescendo lasts longer and builds higher than hobby crescendo',()=>{const end=notes=>Math.max(...notes.map(n=>n.delay+n.length)),peak=notes=>Math.max(...notes.map(n=>n.volume));assert.ok(Math.abs(end(REWARD_SOUNDS['reward-player-level'])-1.95)<1e-9);assert.ok(Math.abs(end(REWARD_SOUNDS['reward-hobby-level'])-1.25)<1e-9);assert.ok(REWARD_SOUNDS['reward-player-level'].length>REWARD_SOUNDS['reward-hobby-level'].length);assert.equal(REWARD_SOUNDS['reward-check'],undefined);for(const notes of Object.values(REWARD_SOUNDS))for(const n of notes)assert.ok(n.frequency>0&&n.end>0&&n.delay>=0&&n.length>0&&n.volume>0)});

test('one continuous melody and one completion chord for any number of XP segments',()=>{
 for(const overall of [true,false])for(const count of [1,2,3,7]){
  const p=xpSoundPlan(overall,count);
  assert.equal(p.segments.length,count);
  assert.equal(p.segments.reduce((a,b)=>a+b,0),p.totalMs);
  assert.equal(p.totalMs,overall?1250:850);
  assert.ok(Math.max(...REWARD_SOUNDS[p.fill].map(n=>n.delay+n.length))<=p.totalMs/1000);
  assert.ok(Math.abs(Math.max(...REWARD_SOUNDS[p.finish].map(n=>n.delay+n.length))*1000-XP_SOUND_TIMING.finishMs)<1e-7);
 }
});

test('reward confirmation is silent but preserves light haptic feedback',()=>{assert.equal(Object.hasOwn(REWARD_SOUNDS,'reward-check'),false);assert.equal(rewardHaptic('reward-check'),'light')});
