import test from 'node:test';import assert from 'node:assert/strict';import {authorized,validateRequest,createCollectionHandler} from './collection-api.mjs';
test('private beta token is mandatory, exact and not embedded',()=>{const token='abcdefghijklmnopqrstuvwxyz123456';assert.equal(authorized('Bearer '+token,token),true);for(const header of [undefined,'Bearer wrong',token])assert.equal(authorized(header,token),false);assert.equal(authorized('Bearer short','short'),false);});
test('validate explicit collection selection and canonical known URLs',()=>{assert.deepEqual(validateRequest({collections:['Gifts ','Gifts '],knownUrls:['https://instagram.com/reels/A/']}),{collections:['Gifts '],knownUrls:['https://www.instagram.com/reel/A/']});assert.throws(()=>validateRequest({collections:[]}));assert.throws(()=>validateRequest({knownUrls:['https://example.com/']}));});
test('unauthorized request never opens storage',async()=>{const handler=createCollectionHandler({token:'abcdefghijklmnopqrstuvwxyz123456',account:'tester',withStore:()=>assert.fail('no storage')});let code;await handler({headers:{},method:'GET',url:'/v1/collection/status'},{writeHead:c=>code=c,end(){}});assert.equal(code,401)});

test('discovery reads metadata without selecting lists, scheduling AI, or creating empty backups',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const db=new DatabaseSync(':memory:');const token='abcdefghijklmnopqrstuvwxyz123456';
 try{
  const handler=createCollectionHandler({token,account:'tester',env:{SIDEBLOOM_SYNC_DAILY_AI_LIMIT:'10'},
   withStore:fn=>fn({store:{db},cloud:{save(){assert.fail('empty catalog must not write backup')}}}),
   sourceFor:()=>({folders:new Map(),async list(){return []}}),
   providerFor:()=>assert.fail('catalog must not construct AI provider')});
  async function call(method,url){
   let code,data;
   await handler({headers:{authorization:'Bearer '+token},method,url},{writeHead:c=>code=c,end:v=>data=JSON.parse(v)});
   return {code,data};
  }
  assert.equal((await call('POST','/v1/collection/discover')).code,202);
  const {data:{job}}=await call('GET','/v1/collection/job');
  assert.equal(job.status,'needs_attention');
  assert.deepEqual(job.result.collections,[]);
  assert.equal(job.result.summary.paidRequests,0);
 }finally{db.close()}
});
