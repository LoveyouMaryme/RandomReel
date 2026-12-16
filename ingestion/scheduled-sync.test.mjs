import test from 'node:test';import assert from 'node:assert/strict';
import {ClassificationStore} from './classification-store.mjs';
import {scheduledSync,settings,nextSync,syncStatus,localDay} from './scheduled-sync.mjs';
import {CollectionSync} from './collection-sync.mjs';
import {inventory} from './parser.mjs';
const clock=()=>new Date('2026-12-16T03:10:00Z');
const nodes=(id)=>[{label:'URL',href:'https://instagram.com/reel/'+id+'/'},{label:'Caption',value:'Make a lovely gift from paper'}];
const docs=[{label_values:[{label:'Name',value:'Gifts '},{title:'Media',dict:['a','b'].map(id=>({dict:nodes(id)}))}]}];
const answer={model:'mock',input_tokens:10,output_tokens:5,data:{identity:{kind:'actionable',objective:'Make a gift',category:'Craft'},requirements:{safety:'clear'},progression:{primary_attribute:'manual',jobs:['Crafter']},evidence:{}}};
function fixture(){
 const store=new ClassificationStore(':memory:'),sync=new CollectionSync(store);
 const meta={id:'meta',name:'meta-2026-Dec-15-12-00-00',createdTime:'2026-12-15T12:00:00Z'};
 const fs=[meta,{id:'account',name:'instagram-tester-2026-12-15-abc',parents:['meta']},{id:'activity',name:'your_instagram_activity',parents:['account']},{id:'saved',name:'saved',parents:['activity']}];
 const files=['saved_posts.json','saved_collections.json'].map((name,i)=>({id:String(i),name,parents:['saved'],size:'10',version:'1',md5Checksum:'hash'}));
 let head={generation:1},calls=0,downloads=0;
 const source={folders:new Map(fs.map(f=>[f.id,f])),list:async()=>files,download:async f=>{downloads++;return Buffer.from(JSON.stringify(f.id==='1'?docs:[]))}};
 const cloud={save:async(folder,db,previous)=>{assert.equal(previous.generation,head.generation);head={generation:head.generation+1};return head;},head:async()=>head};
 const run=(dailyLimit,provider={classify:async()=>{calls++;return answer}})=>scheduledSync({store,source,cloud,folder:{},head,config:{account:'tester',collections:['Gifts '],dailyLimit},provider,clock});
 return {store,sync,run,get calls(){return calls},get downloads(){return downloads}};
}
test('10 PM Toronto schedule follows daylight saving and uses next day after 10 PM',()=>{
 assert.equal(nextSync(new Date('2026-12-15T20:00:00Z')),'2026-12-16T03:00:00.000Z');
 assert.equal(nextSync(new Date('2026-07-15T20:00:00Z')),'2026-07-16T02:00:00.000Z');
 assert.equal(nextSync(clock()),'2026-12-17T03:00:00.000Z');
 assert.equal(localDay(clock()),'2026-12-15');
 assert.equal(settings({SIDEBLOOM_SYNC_ACCOUNT:'Tester',SIDEBLOOM_SYNC_COLLECTIONS_JSON:'["Gifts "]'}).dailyLimit,0);
 assert.throws(()=>settings({SIDEBLOOM_SYNC_ACCOUNT:'tester',SIDEBLOOM_SYNC_COLLECTIONS_JSON:'["Gifts"]',SIDEBLOOM_SYNC_DAILY_AI_LIMIT:'11'}));
});
test('metadata-only sync is default, caches exports and records last successful time',async()=>{
 const f=fixture();try{const a=await f.run(0,null);assert.equal(a.refresh.newJobs,2);assert.equal(a.ai.attempted,0);assert.equal(a.lastSuccessfulSync,clock().toISOString());assert.equal(a.automaticOnLaunch,false);const b=await f.run(0,null);assert.equal(b.refresh.newJobs,0);assert.equal(b.exports.alreadyProcessed,1);assert.equal(f.downloads,2);assert.equal(f.calls,0);}finally{f.store.close();}
});
test('manual and scheduled reruns share daily budget, unrelated queued reels not classified',async()=>{
 const f=fixture();try{
 f.sync.apply({status:'ready',inventory:inventory([[{label_values:[{label:'Name',value:'Other'},{title:'Media',dict:[{dict:nodes('outside')}]}]}]])},['Other']);
 const a=await f.run(1);assert.equal(a.ai.completed,1);assert.equal(a.aiAttemptsReservedToday,1);const b=await f.run(1);assert.equal(b.ai.attempted,0);assert.equal(f.calls,1);assert.equal(b.queue.queued,2);assert.equal(f.store.db.prepare("SELECT status FROM classification_queue WHERE reel_url LIKE '%/outside/'").get().status,'queued');
 }finally{f.store.close();}
});
test('failed paid request consumes its reservation and does not mark synchronization successful',async()=>{
 const f=fixture();try{const a=await f.run(1,{classify:async()=>{throw Error('failure')}});assert.equal(a.status,'needs_attention');assert.equal(a.aiAttemptsReservedToday,1);assert.equal(a.lastSuccessfulSync,null);assert.equal((await f.run(1)).ai.attempted,0);assert.equal(f.calls,0);}finally{f.store.close();}
});
