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

test('saved sync choices are independent of visibility and survive server status refresh',async()=>{
 const {selectedCollectionNames,withCollectionPreference,collectionPickerRows}=await import('./collection-sync-core.mjs');
 const collections=['DO IT','Gifts','Hidden','Café'].map(name=>({name,reels:1}));
 const original={xp:42,reels:[],collectionSync:{collections,selected:['DO IT'],visibleCollections:['DO IT']}};
 const selected=withCollectionPreference(original,'selection',['Gifts','Hidden','Gifts']);
 assert.deepEqual(selectedCollectionNames(selected.collectionSync),['Gifts','Hidden']);
 assert.deepEqual(selected.collectionSync.selected,['DO IT']);
 assert.deepEqual(original.collectionSync.visibleCollections,['DO IT']);
 const hidden=withCollectionPreference(selected,'visibility',['Café']);
 assert.deepEqual(selectedCollectionNames(hidden.collectionSync),['Gifts','Hidden']);
 assert.deepEqual(hidden.collectionSync.visibleCollections,['Café']);
 const status=appendCloudReels(hidden,{collections,selected:['DO IT']}).state;
 assert.deepEqual(selectedCollectionNames(status.collectionSync),['Gifts','Hidden']);
 assert.equal(status.xp,42);assert.equal(status.reels.length,0);
 assert.throws(()=>withCollectionPreference(original,'selection',[]));
 assert.deepEqual(collectionPickerRows(collections,{visible:['DO IT'],selected:['Hidden']}).map(c=>c.name),['DO IT','Hidden']);
 assert.deepEqual(collectionPickerRows(collections,{visible:['DO IT'],query:'cafe'}).map(c=>c.name),['Café']);
 assert.equal(collectionPickerRows(collections,{kind:'visibility'}).length,4);
});
test('compact sync status reports server counts without fabricating missing values',async()=>{
 const {collectionReport}=await import('./collection-sync-core.mjs');
 assert.equal(collectionReport({}).queued,null);
 assert.equal(collectionReport({}).dailyLimit,null);
 const lastSummary={selectedQueue:{queued:336},queue:{queued:500},dailyLimit:50,refresh:{needsReview:10}};
 const state=appendCloudReels({reels:[]},{collections:[],selected:[],lastSummary,aiAttemptsReservedToday:12}).state;
 assert.deepEqual(collectionReport(state.collectionSync),{queued:336,needsReview:10,dailyLimit:50,reserved:12,summary:lastSummary});
 assert.equal(collectionReport(state.collectionSync,{kind:'discover'}).queued,336);
 assert.equal(collectionReport(state.collectionSync,{kind:'refresh',selectedQueue:{queued:0},dailyLimit:50,reserved:50}).queued,0);
});
