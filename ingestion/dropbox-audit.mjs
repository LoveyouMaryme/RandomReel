import {DropboxSource} from './dropbox-source.mjs';
import {readExportBytes} from './io.mjs';
import {planRefresh,summarizeRefresh} from './collection-refresh.mjs';
try{
 const [command,...args]=process.argv.slice(2);
 const source=new DropboxSource({token:process.env.DROPBOX_ACCESS_TOKEN,folder:process.env.DROPBOX_EXPORT_FOLDER});
 const files=await source.list();
 if(command==='list'){
  console.log(JSON.stringify(files.map(({path,rev,size,modified})=>({path,rev,size,modified})),null,2));
 }else if(command==='inspect'||command==='compare'){
  const count=command==='compare'?2:1,paths=args.slice(0,count),collections=args.slice(count);
  if(paths.length!==count||!collections.length)throw Error('Specify exact export path(s) and collection name');
  const snapshots=[];
  for(const path of paths){
   const f=files.find(f=>f.path===path.toLowerCase());if(!f)throw Error('Selected export not found; run list first');
   snapshots.push(readExportBytes(await source.download(f),f.name));
  }
  console.log(JSON.stringify(summarizeRefresh(planRefresh({previous:count===2?snapshots[0]:null,current:snapshots[count-1],collections})),null,2));
 }else throw Error('Usage: node ingestion/dropbox-audit.mjs list | inspect PATH COLLECTION... | compare OLD_PATH NEW_PATH COLLECTION...');
}catch(e){console.error(e.message);process.exitCode=1}
