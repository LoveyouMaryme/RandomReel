import test from 'node:test';import assert from 'node:assert/strict';
import {ClassificationStore} from './classification-store.mjs';import {CollectionSync} from './collection-sync.mjs';
import {runCollectionSmoke} from './collection-smoke.mjs';
const url='https://www.instagram.com/reel/Example/';
function setup(){const store=new ClassificationStore(':memory:'),sync=new CollectionSync(store);store.db.prepare('INSERT INTO reels VALUES (?,?)').run(url,JSON.stringify({url,title:'Make a lovely gift',description:'',hashtags:[]}));sync.queue.request(url);return store}
const response={model:'mock',input_tokens:10,output_tokens:5,data:{identity:{kind:'actionable',objective:'Make a gift',category:'Craft'},requirements:{safety:'clear'},progression:{primary_attribute:'manual',jobs:['Crafter']},evidence:{}}};
test('one smoke ID reserves before paid call and cannot repeat',async()=>{const store=setup();let calls=0,saves=0;
try{const cloud={save:async(f,db,head)=>{saves++;assert.equal(db.prepare('SELECT count(*) n FROM collection_smoke_runs').get().n,1);return {generation:head.generation+1}}};const args={store,cloud,folder:{},head:{generation:3},provider:{classify:async()=>{assert.ok(saves>=2);calls++;return response}},smokeId:'gift-first-20261215'};
const result=await runCollectionSmoke(args);assert.equal(result.completed,1);assert.equal(calls,1);assert.equal(result.generation,6);assert.equal((await runCollectionSmoke({...args,head:{generation:6}})).status,'already_reserved');assert.equal(calls,1);
}finally{store.close()}});
test('failed reservation upload prevents any paid call',async()=>{const store=setup();try{await assert.rejects(runCollectionSmoke({store,cloud:{save:async()=>{throw Error('unavailable')}},folder:{},head:{generation:3},provider:{classify:async()=>assert.fail('unexpected paid call')},smokeId:'gift-first-20261215'}),/unavailable/)}finally{store.close()}});
