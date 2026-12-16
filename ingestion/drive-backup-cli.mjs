import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DriveBackup} from './drive-backup.mjs';
import {driveTokenProvider} from './drive-auth.mjs';
import {ClassificationStore} from './classification-store.mjs';
import {CollectionSync} from './collection-sync.mjs';
import {OwnerDriveSource} from './drive-owner-source.mjs';
import {classifyCloud} from './cloud-classification.mjs';
import {OpenAIProvider} from './provider.mjs';
import {CumulativeExports} from './cumulative-exports.mjs';
import {summarizeInventory} from './collection-refresh.mjs';
let store,dir;
try{
 const [command,account,...collections]=process.argv.slice(2);
 if(!['init','stats','refresh','work','collections'].includes(command)||(command==='refresh'&&(!account||!collections.length)||command==='collections'&&!account))throw Error('Usage: node ingestion/drive-backup-cli.mjs init | stats | collections USERNAME | refresh USERNAME COLLECTION... | work LIMIT');
 if(!process.env.SIDEBLOOM_DRIVE_OAUTH_JSON)throw Error('Owner OAuth with drive.readonly and drive.file required');
 const getToken=driveTokenProvider(),cloud=new DriveBackup({getToken});
 const folder=await cloud.folder({initialize:command==='init'});
 dir=mkdtempSync(join(tmpdir(),'sidebloom-cloud-'));const path=join(dir,'sidebloom.db');
 let head;
 if(command==='init'){
  if(await cloud.head(folder))throw Error('Storage already initialized; use stats or refresh');
  store=new ClassificationStore(path);new CollectionSync(store);
  head=await cloud.save(folder,store.db,null);
  console.log(JSON.stringify({status:'initialized',generation:head.generation,paidRequests:0}));
 }else{
  head=await cloud.restore(folder,path);store=new ClassificationStore(path);const sync=new CollectionSync(store);
  if(command==='stats')console.log(JSON.stringify({generation:head.generation,...sync.stats()},null,2));
  else if(command==='work'){
   if(process.env.SIDEBLOOM_ENABLE_PAID_CLASSIFICATION!=='1')throw Error('Paid classification disabled; explicitly enable for a controlled batch');
   const limit=Number(account);if(collections.length||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('Specify batch limit 1–100');
   const provider=new OpenAIProvider(process.env.OPENAI_API_KEY,process.env.OPENAI_MODEL);
   console.log(JSON.stringify(await classifyCloud({store,cloud,folder,head,provider,limit}),null,2));
  }
  else{
   const result=await new CumulativeExports(store.db).refresh(new OwnerDriveSource({account,getToken,allExports:true}),account);
   if(result.status!=='ready')console.log(JSON.stringify({status:result.status,exports:result.exports,paidRequests:0,generation:head.generation}));
   else if(command==='collections'){
    if(result.exports.newlyProcessed)head=await cloud.save(folder,store.db,head);
    console.log(JSON.stringify({status:result.status,exports:result.exports,...summarizeInventory(result.inventory),generation:head.generation},null,2));
   }
   else{
    const raw=process.env.SIDEBLOOM_SYNC_MAX_NEW_JOBS;
    if(raw!==undefined&&!/^\d+$/.test(raw))throw Error('Invalid SIDEBLOOM_SYNC_MAX_NEW_JOBS');
    const summary=sync.apply(result,collections,{maxNewJobs:raw===undefined?0:Number(raw)});
    head=await cloud.save(folder,store.db,head);
    console.log(JSON.stringify({...summary,exports:result.exports,generation:head.generation},null,2));
   }
  }
 }
}catch(e){console.error(e.message);process.exitCode=1}finally{store?.close();if(dir)rmSync(dir,{recursive:true,force:true})}
