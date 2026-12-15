import {latestSnapshot} from './drive-snapshot.mjs';
import {DriveSource} from './drive-source.mjs';
import {driveTokenProvider} from './drive-auth.mjs';
import {readExportBytes} from './io.mjs';
import {planRefresh,summarizeRefresh} from './collection-refresh.mjs';
try{
 const [command,...args]=process.argv.slice(2);
 const source=new DriveSource({folderId:process.env.SIDEBLOOM_DRIVE_FOLDER_ID,getToken:driveTokenProvider()});
 if(command==='latest'){
  const [account,...collections]=args;if(!account||!collections.length)throw Error('Specify Instagram username and collection(s)');
  const result=await latestSnapshot(source,account);
  if(result.status!=='ready')console.log(JSON.stringify(result,null,2));
  else console.log(JSON.stringify({status:result.status,exportFolder:result.exportFolder,folderCreatedAt:result.folderCreatedAt,...summarizeRefresh(planRefresh({current:result.inventory,collections}))},null,2));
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
