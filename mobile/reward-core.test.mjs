import test from 'node:test';import assert from 'node:assert/strict';import {xpBand,xpSegments,attributeRows,rewardMilestones,iconPalette,hobbyMilestones,notificationQueue,rewardPresentation,rewardProgress,recordedExplorationBonus,refusalWallet,REFUSAL_ANIMATION} from './reward-core.mjs';
test('XP boundaries and compact attribute rows',()=>{assert.deepEqual(xpSegments(2430,2520),[{from:2430,to:2500,l:5},{from:2500,to:2520,l:6}]);assert.equal(xpBand(2500,5).f,1);assert.equal(xpBand(2500).f,0);assert.deepEqual(attributeRows({attributes:{manual:10}},{attributes:{manual:50},jobs:{1:80}}),[{key:'manual',from:10,to:50}])});
test('real job level and skill discovery; no fictitious skill level',()=>{const quest={mission:{progression:{primary_attribute:'manual',job_ids:[1],skill_ids:[2,3]}}};const before={jobs:{1:40},mastery:{3:{attempts:2,evidence:1}}};const after={jobs:{1:150},mastery:{2:{attempts:1,evidence:.5},3:{attempts:3,evidence:2}},taxonomy:{job:{1:'Baker'},skill:{2:'Dough kneading',3:'Sewing'}}};const events=rewardMilestones(before,after,quest);assert.deepEqual(events.map(e=>[e.kind,e.event,e.level]),[['job','level',2],['skill','discovery',undefined]]);assert.equal(events[0].attribute,'manual');assert.equal(iconPalette('manual')[0],'#E0EBDD')});

test('reported hobby level-up: Creativity 346 + 30 crosses 360; Manual stays level 5',()=>{const before={attributes:{manual:664,creative:346}},after={attributes:{manual:734,creative:376}};assert.deepEqual(rewardPresentation(before,after,{discoveries:[]}).hobbies,[{kind:'hobby',id:'creative',title:'Creativity',icon:'color-palette-outline',attribute:'creative',event:'level',level:4}])});
test('hobby notifications are queued once per changed hobby, alongside saved discoveries',()=>{const before={attributes:{manual:39,creative:359,social:100}},after={attributes:{manual:40,creative:900,social:101,physical:30}};const job={kind:'job',event:'discovery',title:'Baker'};const presentation=rewardPresentation(before,after,{discoveries:[job]});assert.deepEqual(presentation.hobbies.map(x=>[x.kind,x.title,x.level]),[['hobby','Manual',2],['hobby','Creativity',5]]);assert.deepEqual(presentation.notifications,[job]);assert.deepEqual(notificationQueue(before,after,{discoveries:[]}),[]);assert.deepEqual(hobbyMilestones(after,after),[]);assert.deepEqual(hobbyMilestones({attributes:{}},{attributes:{physical:100}}).map(x=>x.level),[2])});

test('reward progress is level-local and distinguishes old and new XP',()=>{
 assert.deepEqual(rewardProgress(160,280),{current:180,required:300,existing:.2,earned:.4});
 assert.deepEqual(rewardProgress(376,406),{current:6,required:500,existing:0,earned:.012});
 assert.deepEqual(rewardProgress(2450,2500,5),{current:900,required:900,existing:850/900,earned:50/900});
 assert.deepEqual(rewardProgress(2450,2500),{current:0,required:960,existing:0,earned:0});
 assert.deepEqual(rewardProgress(2450,2550),{current:50,required:960,existing:0,earned:50/960});
 assert.deepEqual(rewardProgress(0,84),{current:84,required:100,existing:0,earned:.84});
});

test('refusal wallet shows actual recovery with empty then bright recovered diamond',()=>{
 const before={progress:2,balance:1,cap:3},after={balance:2,cap:3};
 assert.deepEqual(refusalWallet(before,after),{capacity:3,filled:1,recovered:null});
 assert.deepEqual(refusalWallet(before,after,true),{capacity:3,filled:2,recovered:1});
 assert.deepEqual(refusalWallet({...before,cap:4,balance:0},{balance:1,cap:4},true),{capacity:4,filled:1,recovered:0});
 assert.equal(refusalWallet({...before,progress:1},after,true),null);
 assert.equal(refusalWallet({...before,balance:3},{balance:3,cap:3},true),null);
 assert.equal(refusalWallet(before,{balance:1,cap:3},true),null);
 assert.deepEqual(refusalWallet(before,{balance:3,cap:4},true),{capacity:3,filled:2,recovered:1});
});

test('refusal shimmer is staggered and uses the approved recovery timings',()=>{assert.equal(REFUSAL_ANIMATION.fillMs,480);assert.equal(REFUSAL_ANIMATION.bounceUpMs+REFUSAL_ANIMATION.bounceDownMs,850);assert.equal(REFUSAL_ANIMATION.shimmerMs,2400);assert.deepEqual(REFUSAL_ANIMATION.starDelays,[0,350,700])});

test('reward summary reports only recorded positive exploration XP',()=>{
 assert.equal(recordedExplorationBonus({reward_breakdown:{exploration:10}}),10);
 assert.equal(recordedExplorationBonus({reward_breakdown:{exploration:0}}),0);
 assert.equal(recordedExplorationBonus({reward_breakdown:{exploration:-10}}),0);
 assert.equal(recordedExplorationBonus({reward_breakdown:{exploration:'10'}}),0);
 assert.equal(recordedExplorationBonus({xp:100}),0);
});
