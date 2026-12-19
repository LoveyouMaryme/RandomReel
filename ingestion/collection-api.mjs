import {createHash,timingSafeEqual,randomUUID} from 'node:crypto';
import {CumulativeExports} from './cumulative-exports.mjs';
import {syncStatus,scheduledSync,settings,bulkStartupAllowed} from './scheduled-sync.mjs';
import {summarizeInventory} from './collection-refresh.mjs';
import {canonical,select} from './parser.mjs';
import {giftRows} from './gift-collection.mjs';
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
const exportOperations=new Set(['list-root','list-meta-folders','list-account-folders','list-activity-folders','list-saved-folders','list-saved-files','list-exports','relist-exports','download-posts','download-collections','parse-posts','parse-collections','parse-inventory']);
// Allowlist diagnostic fields rather than logging arbitrary exception text, stack, or provider bodies.
export function safeFailureDetails(stage,error){
 const operation=exportOperations.has(error?.exportOperation)?error.exportOperation:undefined;
 const underlying=operation?error.cause:error;
 const type=['Error','TypeError','RangeError','SyntaxError','AbortError','TimeoutError'].includes(underlying?.name)?underlying.name:'UnknownError';
 const http=String(underlying?.message||'').match(/^Google Drive request failed \(HTTP ([1-5]\d\d)\)/)?.[1];
 const nativeCode=underlying?.code;
 const systemCode=['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ENOTFOUND','ECONNREFUSED','UND_ERR_CONNECT_TIMEOUT','ERR_SQLITE_ERROR'].includes(nativeCode)?nativeCode:undefined;
 const frame=String(underlying?.stack||'').split('\n').slice(1).map(line=>line.match(/\/(collection-api|scheduled-sync|cumulative-exports|drive-snapshot|drive-owner-source|drive-source|parser|provider|drive-auth)\.mjs:(\d+):(\d+)\)?$/)).find(Boolean);
 return {stage,operation,type,httpStatus:http?Number(http):undefined,systemCode,source:frame?frame[1]+'.mjs:'+frame[2]+':'+frame[3]:undefined};
}
// Never return raw exception messages, URLs, tokens, account names or provider bodies.
export function syncFailure(stage,error){
 const m=typeof error?.message==='string'?error.message:'';
 let code='SYNC_STAGE_FAILED',message='Synchronization failed at '+stage+'. Check server logs before retrying.';
 const set=(c,t)=>{code=c;message=t;};
 if(/^(Invalid Drive OAuth JSON|Expected OAuth client ID, secret and refresh token|Set SIDEBLOOM_DRIVE_SERVICE_ACCOUNT_JSON securely|Choose only one Drive credential type)/.test(m))set('DRIVE_CREDENTIAL_INVALID','Drive credentials must contain valid OAuth client ID, secret and refresh token.');
 else if(/^(Google Drive OAuth authorization failed|Google service-account authentication failed|Drive authorization unavailable)/.test(m))set('DRIVE_AUTH_FAILED','Google Drive authorization failed. Check or reauthorize the '+(stage==='export'?'Instagram export':'storage')+' account.');
 else if(m==='Export authorization points to a different Drive')set('EXPORT_ROOT_MISMATCH','The export credential belongs to a different Google Drive than the configured expected root.');
 else if(m==='Dedicated Drive root unavailable'||m==='Selected export folder unavailable')set('EXPORT_ROOT_UNAVAILABLE','The authorized export folder is unavailable. Verify the export Drive configuration.');
 else if(/^(Incomplete Drive listing|Drive returned incomplete export listing|Drive listing exceeds page limit|Too many export listing pages|Choose a smaller dedicated export folder)$/.test(m))set('EXPORT_LIST_INCOMPLETE','Drive could not provide a complete export listing. Check the export Drive before retrying.');
 else if(m==='Ambiguous Instagram account export')set('EXPORT_AMBIGUOUS','Multiple matching account folders were found in a Meta export. Review the export folder structure.');
 else if(/^(Invalid Saved JSON|Unexpected Saved JSON schema)$/.test(m))set('EXPORT_JSON_INVALID','A Saved export file is invalid or has an unsupported JSON format.');
 else if(/^(Export changed; list again|Meta export moved outside dedicated Drive root|Export moved outside selected folder|Invalid export ancestry|Export must be listed first|Empty export)$/.test(m))set('EXPORT_INTEGRITY','An export changed or failed an integrity check. Wait for the export to finish and verify it before retrying.');
 else if(/^(Saved files exceed combined size limit|Export exceeds 20 MB download limit|Export must be listed first and within 20 MB)$/.test(m))set('EXPORT_SIZE_LIMIT','A Saved export exceeds the supported size limit.');
 else if(/^More than 100 unprocessed exports/.test(m))set('EXPORT_BATCH_LIMIT','More than 100 new exports need processing. Process them in controlled batches.');
 else if(/^Google Drive request failed \(HTTP 404\)/.test(m))set('EXPORT_FILE_UNAVAILABLE','An export file or folder was not found. Check whether it was moved or removed.');
 else if(/^Google Drive request failed \(HTTP (429|5\d\d)\)/.test(m))set('DRIVE_TEMPORARY_FAILURE','Google Drive is temporarily unavailable or rate limited. Retry later.');
 else if(stage==='export'&&['TimeoutError','AbortError'].includes((error?.cause??error)?.name))set('DRIVE_TIMEOUT','An export operation timed out. Check the server logs before retrying.');
 else if(stage==='classification'&&/^(API key and model required|AI provider configuration required)/.test(m))set('AI_CONFIGURATION','AI classification is not configured. Check the server API key and model.');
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
 return async(req,res,{bulkStartup=false}={})=>{
  if(!authorized(req.headers.authorization,token))return send(res,401,{error:'Invalid beta token'});
  if(!/^[A-Za-z0-9._]{1,30}$/.test(account||''))return send(res,503,{error:'Owner sync is not configured'});
  const username=account.toLowerCase();
  if(req.method==='GET'&&req.url==='/v1/collection/job')return send(res,200,{job});
  if(req.method==='GET'&&req.url==='/v1/collection/status'){
   if(busy||blocked())return send(res,409,{error:'Synchronization in progress'});
   busy=true;
   try{const result=await withStore(async({store})=>snapshotForMobile(store,username,selectedCollections(store.db,username,JSON.parse(env.SIDEBLOOM_SYNC_COLLECTIONS_JSON||'[]'))));return send(res,200,{status:'ready',...result});}
   catch(e){const issue=syncFailure('storage',e);console.error('SideBloom collection status failed: '+JSON.stringify({code:issue.code,...safeFailureDetails('storage',e)}));return send(res,503,{error:issue.message,diagnostics:{stage:'storage',completed:['authentication'],issue}});}finally{busy=false;}
  }
  if(req.method==='GET'&&req.url.startsWith('/v1/collection/gifts?')){
   if(busy||blocked())return send(res,409,{error:'Synchronization in progress'});
   const name=new URL(req.url,'http://localhost').searchParams.get('collection');
   if(!name||name.length>500)return send(res,400,{error:'Choose a collection'});
   busy=true;
   try{
    const gifts=await withStore(async({store})=>giftRows(new CumulativeExports(store.db).inventory(username),name));
    return gifts===null?send(res,404,{error:'Collection unavailable. Refresh the collection list first.'}):send(res,200,{gifts});
   }catch(e){console.error('Gift collection read failed: '+JSON.stringify(safeFailureDetails('storage',e)));return send(res,503,{error:'Gift collection unavailable'});}
   finally{busy=false;}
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
    if(bulkStartup&&!bulkStartupAllowed(store.db,username,config))return {skipped:true};
    preferences(store.db);store.db.prepare('INSERT INTO collection_api_preferences VALUES (?,?) ON CONFLICT(account) DO UPDATE SET collections=excluded.collections').run(username,JSON.stringify(config.collections));
    advance('export');
    const source=sourceFor(username,getToken);
    const summary=await scheduledSync({store,cloud,folder,head,source,config,providerFactory:providerFor,knownUrls:input.knownUrls,onStage:advance,bulkStartup,onProgress:progress=>{job={...job,diagnostics:{...report(),progress}};if(progress.attempted%10===0||progress.failed)console.log('SideBloom classification progress: '+JSON.stringify(progress));}});
    return {summary,...snapshotForMobile(store,username,config.collections)};
   });
   if(result.skipped){job=null;console.log('SideBloom bulk startup already used or expired');return;}
   if(!completed.includes(stage))completed.push(stage);
   const issue=result.summary.status==='ready'?null:discovery?{stage:'export',code:'NO_COMPLETE_EXPORT',message:'No complete Saved export found. Check the export account and both Saved JSON files.'}:{stage:'classification',code:'CLASSIFICATION_NEEDS_REVIEW',message:'Some classifications failed or were interrupted. Review before retrying.'};
   job={id,status:result.summary.status==='ready'?'finished':'needs_attention',result,diagnostics:{stage:'finished',completed,issue}};
   console.log((discovery?'SideBloom collection discovery: ':'SideBloom collection refresh: ')+JSON.stringify({status:job.status,generation:result.summary.generation,ai:result.summary.ai,exports:result.summary.exports,refresh:result.summary.refresh,dailyLimit:result.summary.dailyLimit,delivered:result.reels?.length}));
  }catch(e){const issue=syncFailure(stage,e);job={id,status:'failed',error:issue.message,diagnostics:{...report(),issue}};console.error('SideBloom collection refresh failed: '+JSON.stringify({id,code:issue.code,...safeFailureDetails(stage,e)}));}
  finally{busy=false;}
 };
}
