import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {OpenAIProvider} from './provider.mjs';
import {createClassifier,searchReel,createIntakeServer,parseDailyLimit} from './intake-service.mjs';
const url='https://www.instagram.com/reel/Example25/';
const raw={identity:{kind:'actionable',name:'Bake bread',objective:'Bake a loaf'},requirements:{safety:'clear',difficulty:2,active_minutes:{minimum:20,maximum:30}},progression:{primary_attribute:'manual',jobs:['Baker'],skills:['Bread making']},evidence:{}};
// Opt in for one Render build; ordinary CI must never call paid APIs.
test('operator smoke: live search and authenticated classification', {
 skip: process.env.SIDEBLOOM_LIVE_SMOKE !== '1',
 timeout: 140000
},async()=>{
 const key=process.env.OPENAI_API_KEY;
 const model=process.env.SIDEBLOOM_SMOKE_CLASSIFIER || process.env.OPENAI_MODEL;
 const searchModel=process.env.OPENAI_SEARCH_MODEL;
 assert.ok(key&&model&&searchModel,'Smoke requires the deployed OpenAI settings');
 const safeModel=id=>/^(?:gpt-|o[134](?:-|$)|chatgpt-)[a-z0-9.-]{0,80}$/.test(id)?id:'unrecognized';
 const projectModels=await fetch('https://api.openai.com/v1/models',{
  headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)
 }).catch(()=>null);
 const modelList=projectModels?.ok?(await projectModels.json()).data:undefined;
 console.log('SideBloom model probe '+JSON.stringify({
  classifier:safeModel(model),search:safeModel(searchModel),inventoryStatus:projectModels?.status,
  compatibleCandidates:['gpt-5-mini','gpt-5.4-mini','gpt-4.1-mini','gpt-4o-mini'].filter(id=>modelList?.some(m=>m.id===id))
 }));
 const events=[];
 const log=event=>events.push(event);
 // Classify the provider's error privately. Never print the body or key.
 const fetcher=async(...args)=>{
  const response=await fetch(...args);
  if(!response.ok){
   const message=(await response.clone().json().catch(()=>null))?.error?.message||'';
   const hint=/scope|permission|restricted/i.test(message)?'key_permissions':
    /incorrect api key|invalid api key|missing api key|revoked/i.test(message)?'key_invalid':
    /organization.*verif|verif.*organization/i.test(message)?'organization_verification':
    /quota|billing|credit/i.test(message)?'billing_or_quota':
    /model.*(?:access|exist|found)/i.test(message)?'model_access':'other';
   log({event:args[0].endsWith('/responses')?'search_access':'classifier_access',hint});
  }
  return response;
 };
 const classifier=createClassifier({
  provider:new OpenAIProvider(key,model,fetcher),log,
  resolve:u=>searchReel(u,{key,model:searchModel,fetcher})
 });
 // Synthetic metadata and a non-existent test reel keep private app data out.
 await withServer(async({post,enroll})=>{
  const token=await enroll(inviteA);
  const res=await post('/classify',{url,text:'Make a simple origami paper boat by folding one sheet of paper.'},token);
  const result=await res.json();
  const report=events.map(({event,stage,code,status,reason,result,providerCode,providerType,parameter,hint})=>({event,stage,code,status,reason,result,providerCode,providerType,parameter,hint}));
  console.log('SideBloom live smoke '+JSON.stringify({status:res.status,result:result.status,events:report}));
  // Keep provider outages from breaking deployment; the operator reads the report.
 },{classify:classifier,log});
});
test('bare link resolves exact reel evidence before invoking existing LLM',async()=>{let metadata;const classify=createClassifier({resolve:async()=>({description:'Bake bread from scratch',source:'indexed exact-reel search'}),provider:{classify:async m=>{metadata=m;return {data:raw,model:'test'}}}});const r=await classify({url});assert.equal(r.status,'classified');assert.equal(r.mission.progression.jobs[0],'Baker');assert.match(metadata.description,/Bake bread/);assert.equal(r.url,url)});
test('inaccessible link stays pending without hallucinated classification',async()=>{const classify=createClassifier({provider:{classify:async()=>{throw Error('must not run')}}});assert.equal((await classify({url})).status,'needs_context')});
test('search result must cite exact reel and have content',async()=>{const result=(citation,text)=>async()=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text,annotations:[{type:'url_citation',url:citation}]}]}]})});assert.equal(await searchReel(url,{key:'x',model:'x',fetcher:result('https://www.instagram.com/reel/Other/','A long description of another reel')}),null);assert.equal(await searchReel(url,{key:'x',model:'x',fetcher:result(url,'UNAVAILABLE')}),null);assert.match((await searchReel(url,{key:'x',model:'x',fetcher:result(url,'An actual tutorial for baking bread from scratch')})).description,/baking bread/)});
const inviteA='a'.repeat(48),inviteB='b'.repeat(48),digest=v=>createHash('sha256').update(v).digest('hex');
async function withServer(fn,opts={}){
 const server=createIntakeServer({secret:'s'.repeat(64),inviteHashes:[digest(inviteA),digest(inviteB)],limit:2,userLimit:1,classify:async({url})=>({status:'needs_context',url}),...opts});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const post=(path,body,token)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 const enroll=async invite=>{const res=await post('/beta/enroll',{invite});assert.equal(res.status,200);return (await res.json()).token};
 try{await fn({base,post,enroll})}finally{await new Promise(r=>server.close(r))}
}
test('private invitations issue distinct signed credentials and reject unknown or forged access',async()=>withServer(async({post,enroll})=>{
 assert.equal((await post('/beta/enroll',{invite:'c'.repeat(48)})).status,403);
 const a=await enroll(inviteA),b=await enroll(inviteB);assert.notEqual(a,b);assert.equal(a,await enroll(inviteA));
 assert.equal((await post('/classify',{url},'s'.repeat(64))).status,401);
 assert.equal((await post('/classify',{url},a.slice(0,65)+'0'.repeat(64))).status,401);
 assert.equal((await post('/classify',{url},a)).status,200);
}));
test('per-user and global limits protect paid inference; exact retries are cached',async()=>{let calls=0;await withServer(async({post,enroll})=>{
 const a=await enroll(inviteA),b=await enroll(inviteB);
 assert.equal((await post('/classify',{url},a)).status,200);
 assert.equal((await post('/classify',{url},a)).status,200);assert.equal(calls,1);
 assert.equal((await post('/classify',{url,text:'new context'},a)).status,429);
 assert.equal((await post('/classify',{url},b)).status,200);assert.equal(calls,2);
 },{classify:async({url})=>{calls++;return {status:'needs_context',url}}})});
test('global budget blocks another beta user even with individual allowance',async()=>withServer(async({post,enroll})=>{
 const a=await enroll(inviteA),b=await enroll(inviteB);assert.equal((await post('/classify',{url},a)).status,200);
 assert.equal((await post('/classify',{url},b)).status,429);
},{limit:1,userLimit:3}));
test('health check does not consume quota or invoke inference',async()=>{let calls=0;await withServer(async({base,post,enroll})=>{
 const health=await fetch(base+'/health');assert.deepEqual(await health.json(),{status:'ok',service:'sidebloom-intake'});assert.equal(calls,0);
 assert.equal((await post('/classify',{url},await enroll(inviteA))).status,200);assert.equal(calls,1);
 },{classify:async()=>{calls++;return {status:'needs_context',url}}})});
test('revoked invitation cannot enroll or authenticate',async()=>{let token;await withServer(async({enroll})=>{token=await enroll(inviteA)});await withServer(async({post})=>{assert.equal((await post('/beta/enroll',{invite:inviteA})).status,403);assert.equal((await post('/classify',{url},token)).status,401)},{inviteHashes:[digest(inviteB)]})});

test('explicit zero disables both quotas without disabling authentication or caching',async()=>{let calls=0;await withServer(async({post,enroll})=>{
 const a=await enroll(inviteA);
 assert.equal((await post('/classify',{url},'invalid')).status,401);
 for(let i=0;i<12;i++)assert.equal((await post('/classify',{url,text:'context '+i},a)).status,200);
 assert.equal((await post('/classify',{url,text:'context 11'},a)).status,200);assert.equal(calls,12);
 },{limit:0,userLimit:0,classify:async({url})=>{calls++;return {status:'needs_context',url}}})});
test('owner can independently enable global and per-user quotas',async()=>{
 await withServer(async({post,enroll})=>{const a=await enroll(inviteA),b=await enroll(inviteB);assert.equal((await post('/classify',{url},a)).status,200);assert.equal((await post('/classify',{url,text:'different'},a)).status,429);assert.equal((await post('/classify',{url},b)).status,200)},{limit:0,userLimit:1});
 await withServer(async({post,enroll})=>{const a=await enroll(inviteA),b=await enroll(inviteB);assert.equal((await post('/classify',{url},a)).status,200);assert.equal((await post('/classify',{url},b)).status,429)},{limit:1,userLimit:0});
});
test('quota environment parsing preserves zero, defaults missing settings and rejects invalid values',()=>{
 assert.equal(parseDailyLimit('0',10,'limit'),0);assert.equal(parseDailyLimit('25',10,'limit'),25);assert.equal(parseDailyLimit(undefined,10,'limit'),10);
 for(const x of ['', ' ', '-1','1.5','NaN','Infinity','1e3','9007199254740992'])assert.throws(()=>parseDailyLimit(x,10,'limit'));
});
test('unlimited still permits only one active classification',async()=>{let release,start;const began=new Promise(r=>{start=r});const gate=new Promise(r=>{release=r});await withServer(async({post,enroll})=>{const a=await enroll(inviteA);const first=post('/classify',{url},a);await began;try{const second=await post('/classify',{url,text:'other'},a);assert.equal(second.status,429);assert.equal((await second.json()).code,'busy')}finally{release();await first}},{limit:0,userLimit:0,classify:async({url})=>{start();await gate;return {status:'needs_context',url}}})});

test('search provider failures preserve safe stage/status/code but never body or credentials',async()=>{
 const log=[];const fetcher=async()=>({ok:false,status:429,headers:new Headers({'x-request-id':'req_example'}),json:async()=>({error:{code:'insufficient_quota',type:'insufficient_quota',message:'SECRET caption and API key'}})});
 const classify=createClassifier({resolve:url=>searchReel(url,{key:'private',model:'test',fetcher}),provider:{classify:async()=>{throw Error('must not run')}},log:e=>log.push(e)});
 await withServer(async({post,enroll})=>{const a=await enroll(inviteA);const response=await post('/classify',{url},a);assert.equal(response.status,502);assert.equal((await response.json()).code,'search_provider_http')},{classify,log:e=>log.push(e)});
 const data=JSON.stringify(log);assert.match(data,/classification_received/);assert.match(data,/insufficient_quota/);assert.match(data,/req_example/);assert.doesNotMatch(data,/SECRET|private|Example25|Bearer/);
});
test('provider errors report the classification stage and sanitized details',async()=>{
 const log=[];const provider=new OpenAIProvider('private','test',async()=>({ok:false,status:401,headers:new Headers(),json:async()=>({error:{code:'invalid_api_key',message:'private key'}})}));
 await withServer(async({post,enroll})=>{const a=await enroll(inviteA);assert.equal((await post('/classify',{url,text:'Bake bread'},a)).status,502)},{classify:createClassifier({provider}),log:e=>log.push(e)});
 assert.ok(log.some(x=>x.event==='classification_failed'&&x.stage==='classification'&&x.status===401&&x.providerCode==='invalid_api_key'));assert.doesNotMatch(JSON.stringify(log),/private key|Bake bread/);
});
test('incomplete search identifies exhausted output budget',async()=>{
 await assert.rejects(()=>searchReel(url,{key:'test',model:'test',fetcher:async()=>({ok:true,json:async()=>({status:'incomplete',incomplete_details:{reason:'max_output_tokens'}})})}),e=>e.diagnostic.stage==='search'&&e.diagnostic.reason==='max_output_tokens');
});

