import test from 'node:test';import assert from 'node:assert/strict';import {authorized,validateRequest,createCollectionHandler,syncFailure} from './collection-api.mjs';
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

test('stage errors are specific without leaking arbitrary exception content',()=>{
 assert.equal(syncFailure('export',Error('Google Drive OAuth authorization failed; check expiry or reauthorize')).code,'DRIVE_AUTH_FAILED');
 assert.equal(syncFailure('export',Error('Export authorization points to a different Drive')).code,'EXPORT_ROOT_MISMATCH');
 assert.equal(syncFailure('export',Error('Invalid Drive OAuth JSON')).code,'DRIVE_CREDENTIAL_INVALID');
 assert.equal(syncFailure('export',Error('Google Drive request failed (HTTP 403); check folder access')).code,'DRIVE_ACCESS_DENIED');
 assert.equal(syncFailure('selection',Error('Unknown collection: PRIVATE_NAME')).code,'COLLECTION_NOT_FOUND');
 assert.equal(syncFailure('storage',Error('No saved database; initialize explicitly')).code,'STORAGE_NOT_FOUND');
 assert.equal(syncFailure('classification',Error('secret-provider-body')).code,'CLASSIFICATION_FAILED');
 for(const e of ['Unknown collection: PRIVATE_NAME','secret-provider-body'])assert.ok(!JSON.stringify(syncFailure('selection',Error(e))).includes(e));
});
test('failed discovery exposes safe stage and never starts AI',async()=>{
 const token='abcdefghijklmnopqrstuvwxyz123456';
 const handler=createCollectionHandler({token,account:'tester',withStore:fn=>fn({store:{},cloud:{}}),sourceFor:()=>{throw Error('Invalid Drive OAuth JSON')},providerFor:()=>assert.fail('no AI')});
 let payload;const call=(method,url)=>handler({headers:{authorization:'Bearer '+token},method,url},{writeHead(){},end:v=>payload=JSON.parse(v)});
 await call('POST','/v1/collection/discover');await call('GET','/v1/collection/job');
 assert.equal(payload.job.status,'failed');assert.equal(payload.job.diagnostics.stage,'export');assert.equal(payload.job.diagnostics.issue.code,'DRIVE_CREDENTIAL_INVALID');assert.deepEqual(payload.job.diagnostics.completed,['authentication','storage']);
});
