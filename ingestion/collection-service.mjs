import {createServer} from 'node:http';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DriveBackup} from './drive-backup.mjs';
import {driveTokenProvider,exportDriveTokenProvider} from './drive-auth.mjs';
import {ClassificationStore} from './classification-store.mjs';
import {OpenAIProvider} from './provider.mjs';
import {createCollectionHandler} from './collection-api.mjs';
import {OwnerDriveSource,ownerExportIds} from './drive-owner-source.mjs';
import {runCollectionSmoke} from './collection-smoke.mjs';
import {localDay} from './scheduled-sync.mjs';

let status='disabled';
const collectionHandler=createCollectionHandler({
 token:process.env.SIDEBLOOM_INTAKE_TOKEN,account:process.env.SIDEBLOOM_SYNC_ACCOUNT,
 blocked:()=>status==='running',
 sourceFor:(account,getToken)=>new OwnerDriveSource({account,getToken:process.env.SIDEBLOOM_EXPORT_DRIVE_OAUTH_JSON?exportDriveTokenProvider():getToken,allExports:true,exportIds:ownerExportIds(),expectedRoot:process.env.SIDEBLOOM_EXPORT_DRIVE_OAUTH_JSON?process.env.SIDEBLOOM_EXPORT_EXPECTED_ROOT:undefined}),
 providerFor:()=>new OpenAIProvider(process.env.OPENAI_API_KEY,process.env.OPENAI_MODEL),
 withStore:async fn=>{
  let dir,store;try{
   const getToken=driveTokenProvider(),cloud=new DriveBackup({getToken}),folder=await cloud.folder();
   dir=mkdtempSync(join(tmpdir(),'sidebloom-api-'));const path=join(dir,'sidebloom.db');
   const head=await cloud.restore(folder,path);store=new ClassificationStore(path);
   return await fn({store,cloud,folder,head,getToken});
  }finally{store?.close();if(dir)rmSync(dir,{recursive:true,force:true});}
 }
});
const server=createServer((req,res)=>{
 res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
 if(req.method==='GET'&&req.url==='/health'){res.writeHead(200);res.end(JSON.stringify({status:'ok',service:'sidebloom-collection',smoke:status}));}
 else if(req.url?.startsWith('/v1/collection/'))void collectionHandler(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end();});
 else{res.writeHead(404);res.end(JSON.stringify({error:'Not found'}));}
});
async function smoke(){
 const smokeId=process.env.SIDEBLOOM_COLLECTION_SMOKE_ID;
 if(!smokeId||process.env.SIDEBLOOM_ENABLE_PAID_CLASSIFICATION!=='1')return;
 status='running';let dir,store;
 try{
  const provider=new OpenAIProvider(process.env.OPENAI_API_KEY,process.env.OPENAI_MODEL);
  const cloud=new DriveBackup({getToken:driveTokenProvider()}),folder=await cloud.folder();
  dir=mkdtempSync(join(tmpdir(),'sidebloom-smoke-'));const path=join(dir,'sidebloom.db');
  const head=await cloud.restore(folder,path);store=new ClassificationStore(path);
  const result=await runCollectionSmoke({store,cloud,folder,head,provider,smokeId});
  status=result.status;console.log('SideBloom collection smoke: '+JSON.stringify(result));
 }catch{status='failed';console.error('SideBloom collection smoke failed; inspect storage and authorization before retrying. No automatic retry.');}
 finally{store?.close();if(dir)rmSync(dir,{recursive:true,force:true});}
}
async function refreshCatalogOnRequest(){
 if(process.env.SIDEBLOOM_DISCOVER_ON_START!=='1')return;
 try{
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/v1/collection/discover',{
   method:'POST',headers:{Authorization:'Bearer '+process.env.SIDEBLOOM_INTAKE_TOKEN},signal:AbortSignal.timeout(5000)
  });
  if(res.status!==202)console.error('SideBloom startup catalog discovery was not accepted');
 }catch{console.error('SideBloom startup catalog discovery could not start')}
}
async function startup(){
 if(process.env.SIDEBLOOM_SYNC_BULK_DAY===localDay(new Date())){
  // Internal call uses the same single-writer handler, saved collection selection,
  // daily reservations and verified checkpoints. Never expose the beta token.
  const req={headers:{authorization:'Bearer '+process.env.SIDEBLOOM_INTAKE_TOKEN},method:'POST',url:'/v1/collection/refresh',async *[Symbol.asyncIterator](){}};
  await collectionHandler(req,{writeHead(code){console.log('SideBloom bulk startup response: '+code)},end(){}},{bulkStartup:true});
  return;
 }
 await smoke();await refreshCatalogOnRequest();
}
server.listen(Number(process.env.PORT)||8080,process.env.HOST||'0.0.0.0',()=>{console.log('SideBloom collection service listening');void startup().catch(()=>console.error('SideBloom startup failed; inspect logs before retrying'))});
