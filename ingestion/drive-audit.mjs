import {latestSnapshot} from './drive-snapshot.mjs';
import {OwnerDriveSource} from './drive-owner-source.mjs';
import {DriveSource} from './drive-source.mjs';
import {driveTokenProvider} from './drive-auth.mjs';
import {readExportBytes} from './io.mjs';
import {planRefresh,summarizeRefresh,summarizeInventory} from './collection-refresh.mjs';
try{
 const [command,...args]=process.argv.slice(2);
 const getToken=driveTokenProvider();
 const ownerMode=Boolean(process.env.SIDEBLOOM_DRIVE_OAUTH_JSON)&&!process.env.SIDEBLOOM_DRIVE_FOLDER_ID;
 if(ownerMode&&command!=='latest')throw Error('Owner Drive discovery supports latest USERNAME [COLLECTION...] only');
 const source=ownerMode?new OwnerDriveSource({account:args[0],getToken}):new DriveSource({folderId:process.env.SIDEBLOOM_DRIVE_FOLDER_ID,getToken});
 if(command==='latest'){
  const [account,...collections]=args;if(!account)throw Error('Specify Instagram username');
  const result=await latestSnapshot(source,account);
  if(result.status!=='ready')console.log(JSON.stringify(result,null,2));
  else{
   const summary={status:result.status,exportFolder:result.exportFolder,folderCreatedAt:result.folderCreatedAt,files:result.files};
   const unknown=collections.filter(c=>!result.inventory.collections.includes(c));
   if(!collections.length||unknown.length){
    console.log(JSON.stringify({...summary,...summarizeInventory(result.inventory),...(unknown.length?{unknownCollections:unknown}: {})},null,2));
    if(unknown.length)process.exitCode=1;
   }else console.log(JSON.stringify({...summary,...summarizeRefresh(planRefresh({current:result.inventory,collections}))},null,2));
  }
 }else{
 const files=await source.list();
 if(command==='list'){
  console.log(JSON.stringify(files.map(({id,name,version,size,modifiedTime,parents})=>({id,name,version,size,modifiedTime,parents})),null,2));
 }else if(command==='inspect'||command==='compare'){
  const n=command==='compare'?2:1,ids=args.slice(0,n),collections=args.slice(n);
  if(ids.length!==n||!collections.length)throw Error('Specify exact file ID(s) and collection name');
  const snapshots=[];
  for(const id of ids){const f=files.find(f=>f.id===id);if(!f)throw Error('Export not found; list first');snapshots.push(readExportBytes(await source.download(f),f.name))}
  console.log(JSON.stringify(summarizeRefresh(planRefresh({previous:n===2?snapshots[0]:null,current:snapshots[n-1],collections})),null,2));
 }else throw Error('Usage: node ingestion/drive-audit.mjs list | inspect FILE_ID COLLECTION... | compare OLD_ID NEW_ID COLLECTION... | latest USERNAME COLLECTION...');
 }
}catch(e){console.error(e.message);process.exitCode=1}
