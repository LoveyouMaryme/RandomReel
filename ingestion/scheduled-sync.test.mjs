import test from 'node:test';import assert from 'node:assert/strict';
import {ClassificationStore} from './classification-store.mjs';
import {scheduledSync,settings,nextSync,syncStatus,localDay,effectiveDailyLimit,bulkStartupAllowed} from './scheduled-sync.mjs';
import {CollectionSync} from './collection-sync.mjs';
import {inventory} from './parser.mjs';
const clock=()=>new Date('2026-12-16T03:10:00Z');
const nodes=(id)=>[{label:'URL',href:'https://instagram.com/reel/'+id+'/'},{label:'Caption',value:'Make a lovely gift from paper'}];
const docs=[{label_values:[{label:'Name',value:'Gifts '},{title:'Media',dict:['a','b'].map(id=>({dict:nodes(id)}))}]}];
const answer={model:'mock',input_tokens:10,output_tokens:5,data:{identity:{kind:'actionable',objective:'Make a gift',category:'Craft'},requirements:{safety:'clear'},progression:{primary_attribute:'manual',jobs:['Crafter']},evidence:{}}};
function fixture({count=2}={}){
 const store=new ClassificationStore(':memory:'),sync=new CollectionSync(store);
 const meta={id:'meta',name:'meta-2026-Dec-15-12-00-00',createdTime:'2026-12-15T12:00:00Z'};
 const fs=[meta,{id:'account',name:'instagram-tester-2026-12-15-abc',parents:['meta']},{id:'activity',name:'your_instagram_activity',parents:['account']},{id:'saved',name:'saved',parents:['activity']}];
 const files=['saved_posts.json','saved_collections.json'].map((name,i)=>({id:String(i),name,parents:['saved'],size:'10',version:'1',md5Checksum:'hash'}));
 let head={generation:1},calls=0,downloads=0;
 const source={folders:new Map(fs.map(f=>[f.id,f])),list:async()=>files,download:async f=>{downloads++;const data=count===2?docs:[{label_values:[{label:'Name',value:'Gifts '},{title:'Media',dict:Array.from({length:count},(_,i)=>({dict:nodes('r'+i)}))}]}];return Buffer.from(JSON.stringify(f.id==='1'?data:[]))}};
 const cloud={save:async(folder,db,previous)=>{assert.equal(previous.generation,head.generation);head={generation:head.generation+1};return head;},head:async()=>head};
 const run=(dailyLimit,provider={classify:async()=>{calls++;return answer}})=>scheduledSync({store,source,cloud,folder:{},head,config:{account:'tester',collections:['Gifts '],dailyLimit},provider,clock});
 const bulk=(extra={},provider={classify:async()=>{calls++;return answer}})=>scheduledSync({store,source,cloud,folder:{},head,config:{account:'tester',collections:['Gifts '],dailyLimit:50,bulkDay:localDay(clock()),bulkLimit:101},provider,clock,...extra});
 return {store,sync,run,bulk,get calls(){return calls},get downloads(){return downloads}};
}
test('10 PM Toronto schedule follows daylight saving and uses next day after 10 PM',()=>{
 assert.equal(nextSync(new Date('2026-12-15T20:00:00Z')),'2026-12-16T03:00:00.000Z');
 assert.equal(nextSync(new Date('2026-07-15T20:00:00Z')),'2026-07-16T02:00:00.000Z');
 assert.equal(nextSync(clock()),'2026-12-17T03:00:00.000Z');
 assert.equal(localDay(clock()),'2026-12-15');
 assert.equal(settings({SIDEBLOOM_SYNC_ACCOUNT:'Tester',SIDEBLOOM_SYNC_COLLECTIONS_JSON:'["Gifts "]'}).dailyLimit,0);
 assert.throws(()=>settings({SIDEBLOOM_SYNC_ACCOUNT:'tester',SIDEBLOOM_SYNC_COLLECTIONS_JSON:'["Gifts"]',SIDEBLOOM_SYNC_DAILY_AI_LIMIT:'51'}));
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

test('normal cap is 50; a date-scoped bulk allowance expires without a redeploy',()=>{
 const env={SIDEBLOOM_SYNC_ACCOUNT:'tester',SIDEBLOOM_SYNC_COLLECTIONS_JSON:'["Gifts"]',SIDEBLOOM_SYNC_DAILY_AI_LIMIT:'50',SIDEBLOOM_SYNC_BULK_DAY:'2026-12-15',SIDEBLOOM_SYNC_BULK_LIMIT:'336'};
 const config=settings(env);
 assert.equal(effectiveDailyLimit(config,'2026-12-15'),336);
 assert.equal(effectiveDailyLimit(config,'2026-12-16'),50);
 assert.throws(()=>settings({...env,SIDEBLOOM_SYNC_BULK_LIMIT:'501'}));
 assert.throws(()=>settings({...env,SIDEBLOOM_SYNC_BULK_DAY:''}));
});
test('bulk sync crosses the 100-attempt batch boundary and never replenishes the same day',async()=>{
 const f=fixture({count:102});try{
  const progress=[];const config={dailyLimit:50,bulkDay:localDay(clock()),bulkLimit:101};
  assert.equal(bulkStartupAllowed(f.store.db,'tester',config,clock()),true);
  const a=await f.bulk({bulkStartup:true,onProgress:p=>progress.push(p)});
  assert.equal(a.dailyLimit,101);assert.equal(a.ai.attempted,101);assert.equal(a.ai.completed,101);
  assert.equal(a.aiAttemptsReservedToday,101);assert.equal(a.selectedQueue.queued,1);
  assert.equal(progress.at(-1).completed,101);assert.equal(f.calls,101);
  assert.equal(bulkStartupAllowed(f.store.db,'tester',config,clock()),false);
  const b=await f.bulk();assert.equal(b.ai.attempted,0);assert.equal(f.calls,101);
  const c=await f.bulk({clock:()=>new Date('2026-12-17T03:10:00Z')});assert.equal(c.dailyLimit,50);assert.equal(c.ai.completed,1);assert.equal(f.calls,102);
 }finally{f.store.close();}
});
test('bulk startup is consumed even when the provider stops on its first failed attempt',async()=>{
 const f=fixture();try{
  const a=await f.bulk({bulkStartup:true},{classify:async()=>{throw Error('failure')}});
  assert.equal(a.ai.attempted,1);assert.equal(a.ai.failed,1);assert.equal(a.status,'needs_attention');
  assert.equal(bulkStartupAllowed(f.store.db,'tester',{bulkDay:localDay(clock()),bulkLimit:101},clock()),false);
 }finally{f.store.close();}
});
