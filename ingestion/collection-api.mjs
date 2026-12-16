import {createHash,timingSafeEqual,randomUUID} from 'node:crypto';
import {CumulativeExports} from './cumulative-exports.mjs';
import {syncStatus,scheduledSync,settings} from './scheduled-sync.mjs';
import {summarizeInventory} from './collection-refresh.mjs';
import {canonical,select} from './parser.mjs';
import {Taxonomy} from './taxonomy.mjs';
const digest=s=>createHash('sha256').update(s).digest();
export function authorized(header,token){return typeof token==='string'&&token.length>=24&&typeof header==='string'&&header.startsWith('Bearer ')&&timingSafeEqual(digest(header.slice(7)),digest(token));}
export function validateRequest(body){
 if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid refresh request');
 const collections=body.collections;
 if(collections!==undefined&&(!Array.isArray(collections)||!collections.length||collections.length>100||collections.some(c=>typeof c!=='string'||!c.trim()||c.length>500)))throw Error('Choose valid collections');
 const knownUrls=body.knownUrls??[];
 if(!Array.isArray(knownUrls)||knownUrls.length>5000||knownUrls.some(u=>typeof u!=='string'||u.length>500))throw Error('Invalid known inventory');
 return {collections:collections&&[...new Set(collections)],knownUrls:[...new Set(knownUrls.map(canonical))]};
}
function preferences(db){db.exec('CREATE TABLE IF NOT EXISTS collection_api_preferences(account TEXT PRIMARY KEY,collections TEXT NOT NULL)');}
export function selectedCollections(db,account,fallback=[]){preferences(db);return JSON.parse(db.prepare('SELECT collections FROM collection_api_preferences WHERE account=?').get(account)?.collections||JSON.stringify(fallback));}
export function snapshotForMobile(store,account,collections){
 const db=store.db,inv=new CumulativeExports(db).inventory(account),summary=summarizeInventory(inv);
 const available=collections.filter(c=>inv.collections.includes(c)),urls=new Set(select(inv,available).map(r=>r.url));
 const taxonomy=new Taxonomy(db).listLabels().map(({id,kind,name,status,merged_into})=>({id,kind,name,status,merged_into}));
 const rows=db.prepare('SELECT p.id,p.reel_url,r.metadata FROM mission_predictions p JOIN reels r ON r.url=p.reel_url WHERE p.id=(SELECT max(id) FROM mission_predictions WHERE reel_url=p.reel_url)').all();
 const reels=rows.filter(r=>urls.has(r.reel_url)).map(r=>({...JSON.parse(r.metadata),url:r.reel_url,mission:store.effective(r.id).effective}));
 return {collections:summary.collections,selected:available,reels,taxonomy,...syncStatus(db,account)};
}
// Never return raw exception messages, URLs, tokens, account names or provider bodies.
export function syncFailure(stage,error){
 const m=typeof error?.message==='string'?error.message:'';
 let code='SYNC_STAGE_FAILED',message='Synchronization failed at '+stage+'. Check server logs before retrying.';
 const set=(c,t)=>{code=c;message=t;};
 if(/^(Invalid Drive OAuth JSON|Expected OAuth client ID, secret and refresh token|Set SIDEBLOOM_DRIVE_SERVICE_ACCOUNT_JSON securely|Choose only one Drive credential type)/.test(m))set('DRIVE_CREDENTIAL_INVALID','Drive credentials must contain valid OAuth client ID, secret and refresh token.');
 else if(/^(Google Drive OAuth authorization failed|Google service-account authentication failed|Drive authorization unavailable)/.test(m))set('DRIVE_AUTH_FAILED','Google Drive authorization failed. Check or reauthorize the '+(stage==='export'?'Instagram export':'storage')+' account.');
 else if(m==='Export authorization points to a different Drive')set('EXPORT_ROOT_MISMATCH','The export credential belongs to a different Google Drive than the configured expected root.');
 else if(/^Unknown collection: /.test(m))set('COLLECTION_NOT_FOUND','A selected collection is not in the discovered inventory. Refresh the collection list first.');
 else if(/^No complete export inventory available/.test(m))set('NO_COMPLETE_EXPORT','No complete Instagram Saved export is available. Check that both Saved JSON files are present.');
 else if(/^(Google Drive request failed|Drive backup request failed) \(HTTP (401|403)\)/.test(m))set('DRIVE_ACCESS_DENIED','Google Drive denied access. Check the '+(stage==='export'?'export':'storage')+' account permissions.');
 else if(/^Expected exactly one initialized SideBloom Storage folder|^No saved database/.test(m))set('STORAGE_NOT_FOUND','The initialized SideBloom Storage backup is missing or ambiguous. Do not create a replacement automatically.');
 else if(/^Backup history conflict|^Stale database snapshot|^Backup checksum mismatch|^Cloud checkpoint failed|^Backup publication could not be verified|^Cloud state changed/.test(m))set('STORAGE_INTEGRITY','Cloud backup verification failed. Reconcile storage before retrying.');
 else if(/^Daily AI limit must be|^Configure SIDEBLOOM_SYNC_|^Invalid collection configuration/.test(m))set('SYNC_CONFIGURATION','Check the server sync account, collection selection and daily AI allowance.');
 else if(stage==='classification')set('CLASSIFICATION_FAILED','Classification could not finish. Check the AI provider and reserved attempts before retrying.');
 return {stage,code,message};
}
export function createCollectionHandler({token,account,withStore,sourceFor,providerFor,env=process.env,blocked=()=>false}){
 let job=null,busy=false;
 const send=(res,code,obj)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
 async function body(req){let n=0,parts=[];for await(const c of req){n+=c.length;if(n>1024*1024)throw Error('Request too large');parts.push(c)}return JSON.parse(Buffer.concat(parts).toString()||'{}');}
 return async(req,res)=>{
  if(!authorized(req.headers.authorization,token))return send(res,401,{error:'Invalid beta token'});
  if(!/^[A-Za-z0-9._]{1,30}$/.test(account||''))return send(res,503,{error:'Owner sync is not configured'});
  const username=account.toLowerCase();
  if(req.method==='GET'&&req.url==='/v1/collection/job')return send(res,200,{job});
  if(req.method==='GET'&&req.url==='/v1/collection/status'){
   if(busy||blocked())return send(res,409,{error:'Synchronization in progress'});
   busy=true;
   try{const result=await withStore(async({store})=>snapshotForMobile(store,username,selectedCollections(store.db,username,JSON.parse(env.SIDEBLOOM_SYNC_COLLECTIONS_JSON||'[]'))));return send(res,200,{status:'ready',...result});}
   catch(e){const issue=syncFailure('storage',e);console.error('SideBloom collection status failed: '+JSON.stringify({stage:issue.stage,code:issue.code}));return send(res,503,{error:issue.message,diagnostics:{stage:'storage',completed:['authentication'],issue}});}finally{busy=false;}
  }
  const discovery=req.url==='/v1/collection/discover';
  if(req.method!=='POST'||(!discovery&&req.url!=='/v1/collection/refresh'))return send(res,404,{error:'Not found'});
  if(busy||blocked())return send(res,409,{error:'Synchronization in progress'});
  busy=true;
  let input;try{if(!discovery)input=validateRequest(await body(req));}catch{busy=false;return send(res,400,{error:'Invalid collection selection or inventory'});}
  const id=randomUUID();let stage='storage',completed=['authentication'];
  const report=()=>({stage,completed:[...completed]});
  const advance=next=>{if(stage!==next){if(!completed.includes(stage))completed.push(stage);completed=completed.filter(x=>x!==next);stage=next;}job={...job,diagnostics:report()};};
  job={id,status:'running',diagnostics:report()};send(res,202,{job});
  // A single Render process is the only cloud writer; the scheduler uses this same endpoint.
  try{
   const result=await withStore(async({store,cloud,folder,head,getToken})=>{
    if(discovery){
     advance('export');
     const source=sourceFor(username,getToken);
     const catalog=await new CumulativeExports(store.db).refresh(source,username);
     if(catalog.exports.newlyProcessed){advance('checkpoint');await cloud.save(folder,store.db,head);}
     advance('delivery');
     return {collections:summarizeInventory(catalog.inventory).collections,summary:{status:catalog.status,exports:catalog.exports,paidRequests:0}};
    }
    advance('configuration');
    const selections=input.collections||selectedCollections(store.db,username,JSON.parse(env.SIDEBLOOM_SYNC_COLLECTIONS_JSON||'[]'));
    const config=settings({...env,SIDEBLOOM_SYNC_ACCOUNT:username,SIDEBLOOM_SYNC_COLLECTIONS_JSON:JSON.stringify(selections)});
    preferences(store.db);store.db.prepare('INSERT INTO collection_api_preferences VALUES (?,?) ON CONFLICT(account) DO UPDATE SET collections=excluded.collections').run(username,JSON.stringify(config.collections));
    advance('export');
    const source=sourceFor(username,getToken);
    const summary=await scheduledSync({store,cloud,folder,head,source,config,provider:config.dailyLimit?providerFor():null,knownUrls:input.knownUrls,onStage:advance});
    return {summary,...snapshotForMobile(store,username,config.collections)};
   });
   if(!completed.includes(stage))completed.push(stage);
   const issue=result.summary.status==='ready'?null:discovery?{stage:'export',code:'NO_COMPLETE_EXPORT',message:'No complete Saved export found. Check the export account and both Saved JSON files.'}:{stage:'classification',code:'CLASSIFICATION_NEEDS_REVIEW',message:'Some classifications failed or were interrupted. Review before retrying.'};
   job={id,status:result.summary.status==='ready'?'finished':'needs_attention',result,diagnostics:{stage:'finished',completed,issue}};
   console.log((discovery?'SideBloom collection discovery: ':'SideBloom collection refresh: ')+JSON.stringify({status:job.status,generation:result.summary.generation,ai:result.summary.ai,exports:result.summary.exports,refresh:result.summary.refresh,dailyLimit:result.summary.dailyLimit,delivered:result.reels?.length}));
  }catch(e){const issue=syncFailure(stage,e);job={id,status:'failed',error:issue.message,diagnostics:{...report(),issue}};console.error('SideBloom collection refresh failed: '+JSON.stringify({id,stage,code:issue.code}));}
  finally{busy=false;}
 };
}
