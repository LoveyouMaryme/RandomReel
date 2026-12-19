import test from 'node:test';
import assert from 'node:assert/strict';
import {empty,eligible} from './engine-core.mjs';
import {resetPlayerProgress} from './player-progress-core.mjs';

test('reset returns progression and quest state to zero without touching inventory or connections',()=>{
 const reel={url:'https://instagram.com/reel/abc/',mission:{identity:{kind:'actionable',objective:'Try the adventure'},requirements:{safety:'clear'},progression:{primary_attribute:'manual'}}};
 const state={...empty(),reels:[reel],history:[{id:9,url:reel.url,outcome:'success',xp:700,journalHidden:true}],active:[{id:10}],xp:700,attributes:{manual:700},jobs:{1:700},mastery:{2:{attempts:9}},excluded:[reel.url],refusals:{[reel.url]:2},balance:0,cap:6,progress:2,offer:reel.url,nextId:11,equippedJobId:'1',legacySlotCapacity:6,legacyDiamondCapacity:6,legacyMastery:{2:{}},requeued:{test:true},cooldowns:[1],collectionSync:{selectedCollections:['Recipes']},favorites:{abc:true},removed:['other'],taxonomy:{job:{1:'Baker'}},profilePhoto:'file:///avatar.jpg',playerReviews:{test:{safety:'suitable'}}};
 const before=structuredClone(state);
 resetPlayerProgress(state);
 const fresh=empty();
 for(const key of ['xp','attributes','jobs','mastery','active','history','excluded','refusals','offer','balance','cap','progress','cooldowns','nextId'])assert.deepEqual(state[key],fresh[key],key);
 for(const key of ['reels','collectionSync','favorites','removed','taxonomy','profilePhoto','playerReviews'])assert.deepEqual(state[key],before[key],key);
 for(const key of ['legacySlotCapacity','legacyDiamondCapacity','legacyMastery','equippedJobId','requeued'])assert.equal(Object.hasOwn(state,key),false);
 assert.equal(eligible(state).some(r=>r.url===reel.url),true);
});
