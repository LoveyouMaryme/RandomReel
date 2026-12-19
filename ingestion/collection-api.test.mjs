import test from 'node:test';import assert from 'node:assert/strict';import {authorized,validateRequest,createCollectionHandler,syncFailure,safeFailureDetails} from './collection-api.mjs';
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

test('export operation diagnostics retain location and safe codes, never raw exception content',async()=>{
 const {exportOperation}=await import('./drive-snapshot.mjs');
 const privateValue='PRIVATE_TOKEN_OR_EXPORT_BODY';
 const original=Object.assign(new TypeError(privateValue),{code:'ECONNRESET'});
 try{await exportOperation('list-exports',()=>exportOperation('download-posts',()=>{throw original}));assert.fail('expected error')}
 catch(e){
  const details=safeFailureDetails('export',e);
  assert.equal(details.operation,'download-posts');assert.equal(details.type,'TypeError');assert.equal(details.systemCode,'ECONNRESET');
  assert.ok(!JSON.stringify(details).includes(privateValue));
  assert.ok(!JSON.stringify(syncFailure('export',e)).includes(privateValue));
 }
 assert.equal(syncFailure('export',Error('Invalid Saved JSON')).code,'EXPORT_JSON_INVALID');
 assert.equal(syncFailure('export',Error('Google Drive request failed (HTTP 429); check folder access')).code,'DRIVE_TEMPORARY_FAILURE');
 assert.equal(syncFailure('classification',Error('API key and model required')).code,'AI_CONFIGURATION');
});
test('selected refresh imports only selected reels and does not initialize AI for a metadata-only refresh',async()=>{
 const {ClassificationStore}=await import('./classification-store.mjs');
 const store=new ClassificationStore(':memory:'),token='abcdefghijklmnopqrstuvwxyz123456';
 const folders=new Map([
  {id:'meta',name:'meta-2026-Dec-15-12-00-00'},
  {id:'account',name:'instagram-tester-2026-12-15-abc',parents:['meta']},
  {id:'activity',name:'your_instagram_activity',parents:['account']},
  {id:'saved',name:'saved',parents:['activity']}
 ].map(f=>[f.id,f]));
 const files=['saved_posts.json','saved_collections.json'].map((name,i)=>({id:String(i),name,parents:['saved'],size:'10',version:'1',md5Checksum:'hash'}));
 const collection=(name,id)=>({label_values:[{label:'Name',value:name},{title:'Media',dict:[{dict:[{label:'URL',href:'https://instagram.com/reel/'+id+'/'},{label:'Caption',value:'Make a lovely gift from paper'}]}]}]});
 const docs=[collection('DO IT','chosen'),collection('Other','unselected')];
 const source={folders,list:async()=>files,download:async f=>Buffer.from(JSON.stringify(f.id==='1'?docs:[]))};
 let generation=1;
 const cloud={save:async()=>({generation:++generation})};
 const makeHandler=(limit,providerFor,sourceFor=()=>source)=>createCollectionHandler({token,account:'tester',env:{SIDEBLOOM_SYNC_DAILY_AI_LIMIT:String(limit)},withStore:fn=>fn({store,cloud,folder:{},head:{generation}}),sourceFor,providerFor});
 const call=async(handler,method,url,body)=>{
  let code,data;
  const req={headers:{authorization:'Bearer '+token},method,url,async *[Symbol.asyncIterator](){if(body)yield Buffer.from(JSON.stringify(body))}};
  await handler(req,{writeHead:c=>code=c,end:v=>data=JSON.parse(v)});return {code,data};
 };
 try{
  const handler=makeHandler(0,()=>assert.fail('no AI for zero limit'));
  assert.equal((await call(handler,'POST','/v1/collection/refresh',{collections:['DO IT']})).code,202);
  let job=(await call(handler,'GET','/v1/collection/job')).data.job;
  assert.equal(job.status,'finished');assert.deepEqual(job.result.selected,['DO IT']);assert.equal(job.result.summary.refresh.newJobs,1);
  assert.equal(store.db.prepare("SELECT count(*) n FROM classification_queue WHERE reel_url LIKE '%/unselected/'").get().n,0);
  const broken=makeHandler(1,()=>{throw Error('API key and model required')});
  await call(broken,'POST','/v1/collection/refresh',{collections:['DO IT']});
  job=(await call(broken,'GET','/v1/collection/job')).data.job;
  assert.equal(job.status,'failed');assert.equal(job.diagnostics.stage,'classification');assert.equal(job.diagnostics.issue.code,'AI_CONFIGURATION');
  assert.ok(job.diagnostics.completed.includes('export'));
  const failedExport=makeHandler(1,()=>assert.fail('no AI before export succeeds'),()=>({...source,list:async()=>{throw Error('Google Drive request failed (HTTP 429); check folder access')}}));
  await call(failedExport,'POST','/v1/collection/refresh',{collections:['DO IT']});
  job=(await call(failedExport,'GET','/v1/collection/job')).data.job;
  assert.equal(job.status,'failed');assert.equal(job.diagnostics.stage,'export');assert.equal(job.diagnostics.issue.code,'DRIVE_TEMPORARY_FAILURE');
 }finally{store.close()}
});
