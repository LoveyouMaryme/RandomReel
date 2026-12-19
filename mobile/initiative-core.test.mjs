import test from 'node:test';
import assert from 'node:assert/strict';
import {empty,assign,chooseManualAdventure,createCustomAdventure,finish,abandon,eligible} from './engine-core.mjs';
import {initiativeStatus,initiativeCrossings,customMission,INITIATIVE_MILESTONES,withInitiativeOrigins} from './initiative-core.mjs';
import {copyGame} from './sandbox.mjs';
const input={title:'Make a bowl',objective:'Practice pottery',attribute:'manual',difficulty:2,minutes:30,safe:true};
const reel=(key='test',safety='clear')=>({url:'https://instagram.com/reel/'+key+'/',mission:{...customMission(input),requirements:{...customMission(input).requirements,safety}}});
const complete=(s,outcome='success')=>finish(s,s.active[0].id,'I learned something',outcome,2,'assisted',30);
test('all three origins persist and equivalent effort gives equivalent XP',()=>{
 const a=empty(),b=empty(),c=empty();a.reels=[reel()];b.reels=[reel()];
 assign(a,a.reels[0]);chooseManualAdventure(b,b.reels[0].url);createCustomAdventure(c,input);
 assert.deepEqual([a,b,c].map(s=>s.active[0].origin),['roulette','manual_reel','self_created']);
 assert.equal(b.balance,3);assert.equal(c.balance,3);assert.equal(c.reels.length,0);
 [a,b,c].forEach(s=>complete(s));
 assert.equal(a.xp,b.xp);assert.equal(a.xp,c.xp);
 assert.deepEqual([a,b,c].map(s=>initiativeStatus(copyGame(s)).count),[0,1,1]);
});
test('manual start respects pending offers, capacity, safety, duplicates and removed reels',()=>{
 const s=empty();s.reels=[reel(),reel('hazard','review_required')];s.offer=s.reels[0].url;
 assert.throws(()=>chooseManualAdventure(s,s.offer),/Resolve/);assert.throws(()=>createCustomAdventure(s,input),/Resolve/);
 s.offer=null;assert.throws(()=>chooseManualAdventure(s,s.reels[1].url));
 chooseManualAdventure(s,s.reels[0].url);assert.throws(()=>chooseManualAdventure(s,s.reels[0].url));
 createCustomAdventure(s,input);createCustomAdventure(s,input);assert.throws(()=>createCustomAdventure(s,input),/slots/);
 const removed=empty();removed.reels=[reel()];removed.removed=[removed.reels[0].url];assert.throws(()=>chooseManualAdventure(removed,removed.reels[0].url));
});
test('custom adventure validates all input and never joins roulette or opens a reel',()=>{
 for(const invalid of [{title:' '},{objective:''},{attribute:'bad'},{difficulty:0},{minutes:0},{minutes:10081},{safe:false}])assert.throws(()=>customMission({...input,...invalid}));
 const s=empty();createCustomAdventure(s,input);assert.equal(eligible(s).length,0);assert.match(s.active[0].url,/^sidebloom:/);
 const id=s.active[0].id;finish(s,id,'I tried','partial',2,'assisted',30,Date.now(),true);
 assert.equal(s.history[0].outcome,'partial');assert.equal(initiativeStatus(s).count,1);assert.equal(s.reels.length,0);
});
test('lifetime milestones are awarded once across completion and copies; unknown, duplicates and abandon do not count',()=>{
 const state=empty();const crossed=[];
 for(let i=1;i<=52;i++){
  const before=copyGame(state);createCustomAdventure(state,input);complete(state,i%2?'failed':'partial');
  crossed.push(...initiativeCrossings(before,state));
  assert.deepEqual(initiativeCrossings(state,copyGame(state)),[]);
 }
 assert.deepEqual(crossed,INITIATIVE_MILESTONES);
 const before=copyGame(state);state.history.push({...state.history[0]},{id:1000,outcome:'success'},{id:1001,outcome:'success',origin:'unknown'});
 createCustomAdventure(state,input);abandon(state,state.active[0].id);
 assert.equal(initiativeStatus(state).count,52);assert.equal(initiativeStatus(state).next,null);
 assert.equal(initiativeStatus(before).count,52);assert.deepEqual(initiativeCrossings(before,state),[]);
 const sandbox=copyGame(state);createCustomAdventure(sandbox,input);complete(sandbox);
 assert.equal(initiativeStatus(sandbox).count,53);assert.equal(initiativeStatus(state).count,52);
});

test('legacy save remains intact with explicit unknown origins, without retroactive credit',()=>{
 const legacy={xp:400,active:[{id:1,mission:{}}],history:[{id:2,outcome:'success',xp:100,before:'Memory'}]};
 const next=withInitiativeOrigins(legacy);
 assert.equal(next.xp,400);assert.equal(next.history[0].before,'Memory');assert.equal(next.history[0].origin,'unknown');assert.equal(next.active[0].origin,'unknown');assert.equal(initiativeStatus(next).count,0);assert.equal(withInitiativeOrigins(next),next);
});
