import {mkdirSync} from 'node:fs';import {dirname} from 'node:path';
import {ClassificationStore} from './classification-store.mjs';import {CollectionSync} from './collection-sync.mjs';
import {OwnerDriveSource} from './drive-owner-source.mjs';import {DriveSource} from './drive-source.mjs';import {driveTokenProvider} from './drive-auth.mjs';import {latestSnapshot} from './drive-snapshot.mjs';
let store;
try{
 const [command,path,account,...collections]=process.argv.slice(2);
 if(!path||!['refresh','stats'].includes(command)||(command==='refresh'&&(!account||!collections.length)))throw Error('Usage: node ingestion/collection-sync-cli.mjs refresh DB USERNAME COLLECTION... | stats DB');
 mkdirSync(dirname(path),{recursive:true});store=new ClassificationStore(path);const sync=new CollectionSync(store);
 if(command==='stats')console.log(JSON.stringify(sync.stats(),null,2));
 else{
  const getToken=driveTokenProvider(),folderId=process.env.SIDEBLOOM_DRIVE_FOLDER_ID;
  const source=folderId?new DriveSource({folderId,getToken}):new OwnerDriveSource({account,getToken});
  const result=await latestSnapshot(source,account),raw=process.env.SIDEBLOOM_SYNC_MAX_NEW_JOBS;
  if(raw!==undefined&&!/^\d+$/.test(raw))throw Error('SIDEBLOOM_SYNC_MAX_NEW_JOBS must be a nonnegative integer');
  console.log(JSON.stringify(sync.apply(result,collections,{maxNewJobs:raw===undefined?0:Number(raw)}),null,2));
 }
}catch(e){console.error(e.message);process.exitCode=1}finally{store?.close()}
