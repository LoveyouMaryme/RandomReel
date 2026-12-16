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
   catch{return send(res,503,{error:'Could not restore collection inventory'});}finally{busy=false;}
  }
  const discovery=req.url==='/v1/collection/discover';
  if(req.method!=='POST'||(!discovery&&req.url!=='/v1/collection/refresh'))return send(res,404,{error:'Not found'});
  if(busy||blocked())return send(res,409,{error:'Synchronization in progress'});
  busy=true;
  let input;try{if(!discovery)input=validateRequest(await body(req));}catch{busy=false;return send(res,400,{error:'Invalid collection selection or inventory'});}
  const id=randomUUID();job={id,status:'running'};send(res,202,{job});
  // A single Render process is the only cloud writer; the scheduler uses this same endpoint.
  try{
   const result=await withStore(async({store,cloud,folder,head,getToken})=>{
    if(discovery){
     const catalog=await new CumulativeExports(store.db).refresh(sourceFor(username,getToken),username);
     if(catalog.exports.newlyProcessed)await cloud.save(folder,store.db,head);
     return {collections:summarizeInventory(catalog.inventory).collections,summary:{status:catalog.status,exports:catalog.exports,paidRequests:0}};
    }
    const selections=input.collections||selectedCollections(store.db,username,JSON.parse(env.SIDEBLOOM_SYNC_COLLECTIONS_JSON||'[]'));
    const config=settings({...env,SIDEBLOOM_SYNC_ACCOUNT:username,SIDEBLOOM_SYNC_COLLECTIONS_JSON:JSON.stringify(selections)});
    preferences(store.db);store.db.prepare('INSERT INTO collection_api_preferences VALUES (?,?) ON CONFLICT(account) DO UPDATE SET collections=excluded.collections').run(username,JSON.stringify(config.collections));
    const summary=await scheduledSync({store,cloud,folder,head,source:sourceFor(username,getToken),config,provider:config.dailyLimit?providerFor():null,knownUrls:input.knownUrls});
    return {summary,...snapshotForMobile(store,username,config.collections)};
   });
   job={id,status:result.summary.status==='ready'?'finished':'needs_attention',result};
   console.log((discovery?'SideBloom collection discovery: ':'SideBloom collection refresh: ')+JSON.stringify({status:job.status,generation:result.summary.generation,ai:result.summary.ai,exports:result.summary.exports}));
  }catch{job={id,status:'failed',error:'Refresh failed. Check server configuration and Drive authorization; no automatic retry.'};console.error('SideBloom collection refresh failed');}
  finally{busy=false;}
 };
}
