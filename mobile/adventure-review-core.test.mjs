import test from 'node:test';
import assert from 'node:assert/strict';
import {assign, casinoEligibility, draw, eligible, empty} from './engine-core.mjs';
import {adventureDraft, effectiveReel, inventoryRows, playerReview, reviewQueue, saveAdventureReview, saveSafetyReview, safetySwipeDecision} from './adventure-review-core.mjs';

const makeReel = (id, safety='unknown', kind='actionable') => ({
  url:'https://www.instagram.com/reel/'+id+'/',
  is_new:true,
  mission:{
    identity:{kind,name:'Paint',objective:kind==='actionable'?'Paint a flower':null},
    requirements:{safety,active_minutes:{minimum:15,maximum:60},difficulty:3},
    progression:{primary_attribute:'creative',job_ids:[1],skill_ids:[2]},
  },
});
const rows = state => inventoryRows(state,casinoEligibility(state));

test('safety votes only update personal feedback; unknown can enter own casino',()=>{
  const state=empty(),reel=makeReel('a');
  state.reels=[reel];
  const original=structuredClone(reel);
  assert.equal(eligible(state).length,0);
  assert.equal(reviewQueue(state,rows(state),'safety').length,1);
  saveSafetyReview(state,reel.url,'suitable');
  assert.deepEqual(reel,original);
  assert.equal(playerReview(state,reel).safety.official_safety,'unknown');
  assert.equal(eligible(state).length,1);
  assert.equal(reviewQueue(state,rows(state),'safety').length,0);
  saveSafetyReview(state,reel.url,'unsuitable');
  assert.equal(eligible(state).length,0);
  assert.equal(reviewQueue(state,rows(state),'safety').length,0);
});

test('an identified hazard cannot be overridden and exact duplicates cannot bypass it',()=>{
  const state=empty(),flagged=makeReel('a','review_required'),uncertain=makeReel('a');
  uncertain.url='https://instagram.com/reels/a/?source=list';
  state.reels=[uncertain,flagged];
  saveSafetyReview(state,uncertain.url,'suitable');
  assert.equal(playerReview(state,flagged).safety.official_safety,'review_required');
  assert.equal(eligible(state).length,0);
  assert.equal(rows(state).length,1);
  assert.equal(flagged.mission.requirements.safety,'review_required');
});

test('legacy editable safety clearing cannot override original identified hazards',()=>{
  const state=empty(),reel=makeReel('a','clear');
  reel.original_mission=makeReel('a','review_required').mission;
  reel.manual_review={safety:'clear'};
  state.reels=[reel];
  assert.equal(eligible(state).length,0);
  saveSafetyReview(state,reel.url,'suitable');
  assert.equal(eligible(state).length,0);
});

test('an adventure idea preserves official classification and stores new skills as suggestions',()=>{
  const state=empty(),reel=makeReel('a','clear','inspirational');
  state.reels=[reel];state.taxonomy={job:{1:'Artist'},skill:{2:'Painting'}};
  const source=structuredClone(state);
  assert.equal(reviewQueue(state,rows(state),'adventure').length,1);
  saveAdventureReview(state,reel.url,{title:'Paint a flower',hobby:'creative',skills:'Color mixing, Brush control, color mixing'});
  assert.deepEqual(reel,source.reels[0]);
  assert.deepEqual(state.taxonomy,source.taxonomy);
  assert.equal(effectiveReel(state,reel).mission.identity.objective,'Paint a flower');
  assert.deepEqual(playerReview(state,reel).adventure.skills,['color mixing','Brush control']);
  assert.equal(effectiveReel(state,reel).mission.progression.job_ids,undefined);
  assert.equal(eligible(state).length,0);
  assert.equal(reviewQueue(state,rows(state),'adventure').length,0);
  assert.equal(reviewQueue(state,rows(state),'safety').length,1);
  saveSafetyReview(state,reel.url,'suitable');
  assert.equal(eligible(state).length,1);
  draw(state,()=>0);
  assert.equal(reel.is_new,false);
  assign(state,reel);
  assert.equal(state.active[0].mission.identity.objective,'Paint a flower');
  assert.equal(eligible(state).length,0);
});

test('changed objectives need their own safety vote; pending classification is not editable',()=>{
  const state=empty(),reel=makeReel('a','unknown','inspirational'),pending={url:'https://instagram.com/reel/b/'};
  state.reels=[reel,pending];
  saveAdventureReview(state,reel.url,{title:'Paint a flower'});
  saveSafetyReview(state,reel.url,'suitable');
  saveAdventureReview(state,reel.url,{...adventureDraft(state,reel),title:'Paint a sunset'});
  assert.equal(eligible(state).length,0);
  assert.throws(()=>saveAdventureReview(state,pending.url,{title:'New idea'}),/processing/);
  assert.throws(()=>saveSafetyReview(state,pending.url,'suitable'),/objective/);
  assert.equal(reviewQueue(state,rows(state),'adventure').length,0);
});

test('exact reel duplicates show once; distinct reels with similar purposes remain separate',()=>{
  const state=empty(),first=makeReel('a','clear'),second=makeReel('b','clear');
  state.reels=[{url:'https://instagram.com/reels/a/?list=two'},first,second,{...first,url:'https://instagram.com/reel/a/?another=1'}];
  assert.equal(rows(state).length,2);
  assert.deepEqual(rows(state).map(row=>row.reel.url),[first.url,second.url]);
  assert.equal(eligible(state).length,2);
});

test('safety swipe distinguishes intentional horizontal votes from scrolling',()=>{
  assert.equal(safetySwipeDecision(100,10),'suitable');
  assert.equal(safetySwipeDecision(-100,10),'unsuitable');
  assert.equal(safetySwipeDecision(35,0),null);
  assert.equal(safetySwipeDecision(100,150),null);
});

test('a local idea cannot turn an unprocessed duplicate into an independent mission',()=>{
  const state=empty(),source=makeReel('a','clear','inspirational');
  const pending={url:'https://instagram.com/reels/a/?list=two'};
  state.reels=[pending,source];
  saveAdventureReview(state,source.url,{title:'Paint a flower'});
  saveSafetyReview(state,source.url,'suitable');
  assert.deepEqual(eligible(state).map(reel=>reel.url),[source.url]);
  assert.equal(rows(state)[0].reel.url,source.url);
});
