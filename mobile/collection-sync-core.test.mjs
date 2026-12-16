import test from 'node:test';import assert from 'node:assert/strict';import {appendCloudReels,knownUrls} from './collection-sync-core.mjs';
test('cloud refresh appends once, preserves existing progress and remaps colliding IDs',()=>{
 const original={reels:[{url:'https://www.instagram.com/reel/old/',mission:{existing:true}}],history:[{id:4}],active:[{id:5}],xp:123,removed:[],taxonomy:{job:{1:'Baker'},skill:{}}};
 const mission={identity:{kind:'actionable'},requirements:{},progression:{job_ids:[1],skill_ids:[]}};
 const payload={reels:[{url:'https://instagram.com/reels/new/',mission},{url:'https://instagram.com/reel/old/',mission}],taxonomy:[{id:1,kind:'job',name:'Crafter',status:'approved'}],selected:['Gifts'],collections:[]};
 const a=appendCloudReels(original,payload);assert.equal(a.added,1);assert.equal(a.state.xp,123);assert.deepEqual(a.state.history,original.history);assert.deepEqual(a.state.active,original.active);assert.deepEqual(a.state.reels[0].mission,{existing:true});assert.equal(a.state.reels[1].mission.progression.job_ids[0],'cloud:1');assert.equal(a.state.taxonomy.job[1],'Baker');assert.equal(a.state.taxonomy.job['cloud:1'],'Crafter');assert.equal(appendCloudReels(a.state,payload).added,0);assert.equal(knownUrls(a.state).length,2);
});

test('collection visibility is opt-in, searchable, and survives catalog payloads',async()=>{
 const {visibleCollectionNames,matchesCollectionName}=await import('./collection-sync-core.mjs');
 const collections=['First','Second','Third','DO IT','Café'].map(name=>({name,reels:1}));
 assert.deepEqual(visibleCollectionNames(collections,undefined,['DO IT']),['DO IT','First','Second']);
 assert.deepEqual(visibleCollectionNames(collections,['Café','DO IT','Removed'],['First']),['Café','DO IT']);
 assert.deepEqual(visibleCollectionNames(collections,[],['DO IT']),[]);
 assert.equal(matchesCollectionName('Café',' CAFE '),true);
 const state={reels:[],collectionSync:{visibleCollections:['DO IT'],selected:['First']}};
 const next=appendCloudReels(state,{collections,selected:['First']}).state;
 assert.deepEqual(next.collectionSync.visibleCollections,['DO IT']);
 assert.deepEqual(next.collectionSync.selected,['First']);
});
