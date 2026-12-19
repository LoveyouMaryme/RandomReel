import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryGroups,discoveryCount,equipJobTitle,equippedJobTitle,jobTitleOptions,radarGeometry,recentAttributeAdventures,strongestAttribute} from './character-core.mjs';

const quest=(primary,jobIds=[],skillIds=[],outcome='success')=>({
  outcome,mission:{identity:{kind:'actionable'},progression:{primary_attribute:primary,job_ids:jobIds,skill_ids:skillIds}},
});
const groupsById=groups=>Object.fromEntries(groups.flatMap(group=>group.entries.map(entry=>[entry.id,group.hobby.key])));
const state=()=>({
  jobs:{1:120,2:70,3:50,4:0,5:20},mastery:{11:{attempts:2,points:10},12:{attempts:6,successes:4,points:38},13:{attempts:0},14:{legacyDiscovered:true}},
  taxonomy:{job:{1:'Baker',2:'Artist',3:'Dancer',4:'Not discovered',5:'Legacy job'},skill:{11:'Kneading',12:'Painting',13:'Not discovered',14:'Legacy skill'}},
  history:[quest('manual',[1],[11]),quest('manual',[1],[11]),quest('creative',[1,2],[12]),quest('physical',[1,3],[11],'abandoned')],
  reels:[quest('physical',[3],[]),quest('creative',[1],[11]),quest('creative',[1],[11]),quest('creative',[1],[11])],
});

test('discovery collections group by actual completed adventures, fallback inventory, and retain legacy items',()=>{
  const s=state(),before=structuredClone(s);
  const jobs=discoveryGroups(s,'job'),skills=discoveryGroups(s,'skill');
  assert.deepEqual(groupsById(jobs),{1:'manual',2:'creative',3:'physical',5:'unclassified'});
  assert.deepEqual(groupsById(skills),{11:'manual',12:'creative',14:'unclassified'});
  assert.equal(discoveryCount(jobs),4);
  assert.equal(discoveryCount(skills),3);
  assert.equal(jobs.find(g=>g.hobby.key==='manual').entries[0].level,2);
  assert.equal(skills.find(g=>g.hobby.key==='creative').entries[0].stage,'capable');
  assert.deepEqual(s,before);
});

test('mixed numeric and string IDs, partial and failed outcomes and deterministic ties are supported',()=>{
  const s=state();
  s.history=[quest('physical',['1'],['11'],'partial'),quest('social',[1],[11],'failed')];
  assert.equal(groupsById(discoveryGroups(s,'job'))['1'],'social');
  assert.equal(groupsById(discoveryGroups(s,'skill'))['11'],'social');
  assert.equal(discoveryGroups({jobs:{}},'job').length,0);
  assert.equal(discoveryGroups({mastery:{}},'skill').length,0);
});

test('historical actual gains classify jobs without a saved mission; unknown labels remain hidden',()=>{
  const s=state();
  s.jobs[999]=100;
  s.history=[{outcome:'success',gains:{attributes:{manual:18,creative:22},jobs:{1:40}}}];
  assert.equal(groupsById(discoveryGroups(s,'job'))['1'],'creative');
  assert.equal(groupsById(discoveryGroups(s,'job'))['999'],undefined);
});

test('radar retains relative XP scale with finite coordinates and handles a new character',()=>{
  const normal=radarGeometry({social:100,creative:50});
  assert.equal(normal.points[0].y,65);
  assert.ok(Math.abs(Math.hypot(normal.points[2].x-normal.center.x,normal.points[2].y-normal.center.y)-40)<.001);
  assert.deepEqual(normal.points[1],normal.center);
  assert.equal(normal.rings.length,4);
  const empty=radarGeometry({social:NaN,manual:-1});
  assert.equal(empty.empty,true);
  assert.ok(empty.points.every(point=>point.x===empty.center.x&&point.y===empty.center.y));
});

test('recent attribute adventures retain only actual contributions and sort without mutating history',()=>{
  const history=[
    {id:1,outcome:'success',finished_at:'2026-01-01',gains:{attributes:{manual:5}}},
    {id:2,outcome:'abandoned',finished_at:'2026-01-04',gains:{attributes:{manual:5}}},
    {id:3,outcome:'success',finished_at:'2026-01-03',gains:{attributes:{manual:12}}},
    {id:4,outcome:'success',finished_at:'2026-01-05',gains:{attributes:{social:25}}},
  ];
  assert.deepEqual(recentAttributeAdventures(history,'manual').map(q=>q.id),[3,1]);
  assert.deepEqual(history.map(q=>q.id),[1,2,3,4]);
});

test('duplicate imported aliases do not multiply evidence and unlabeled remote IDs are hidden',()=>{
  const s=state();
  s.history=[];
  s.jobs['cloud:99']=100;
  s.reels=[
    {...quest('manual',[1]),url:'https://instagram.com/reel/abc/'},
    {...quest('manual',[1]),url:'https://instagram.com/reels/abc/?list=other'},
    {...quest('social',[1]),url:'https://instagram.com/reel/xyz/'},
  ];
  assert.equal(groupsById(discoveryGroups(s,'job'))['1'],'social');
  assert.equal(groupsById(discoveryGroups(s,'job'))['cloud:99'],undefined);
});

test('only a uniquely strongest positive hobby gets the crown',()=>{
  assert.equal(strongestAttribute({manual:320,creative:120,social:40}),'manual');
  assert.equal(strongestAttribute({manual:100,physical:100}),null);
  assert.equal(strongestAttribute({manual:0,creative:-1,social:NaN}),null);
  assert.equal(strongestAttribute({manual:1,unknown:999}),'manual');
});

test('equipped titles are optional and persist by discovered job ID without changing progression',()=>{
  const s=state(),before=structuredClone(s);
  assert.equal(equippedJobTitle(s),null);
  assert.deepEqual(jobTitleOptions(s).map(x=>x.name),['Artist','Baker','Dancer','Legacy job']);
  equipJobTitle(s,1);
  const saved=JSON.parse(JSON.stringify(s));
  assert.equal(equippedJobTitle(saved).name,'Baker');
  saved.taxonomy.job[1]='Pastry Chef';
  assert.equal(equippedJobTitle(saved).name,'Pastry Chef');
  assert.throws(()=>equipJobTitle(s,4),/discovered job/);
  assert.throws(()=>equipJobTitle(s,999),/discovered job/);
  assert.equal(equippedJobTitle({...s,jobs:{}}),null);
  equipJobTitle(s,null);
  assert.deepEqual(s,before);
});
