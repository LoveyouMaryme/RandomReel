import {readExport} from './io.mjs';
import {planRefresh,summarizeRefresh} from './collection-refresh.mjs';
try{
 const [command,...args]=process.argv.slice(2);
 if(command==='inspect'){
  const [file,...collections]=args;if(!file||!collections.length)throw Error('Specify export and collection name');
  console.log(JSON.stringify(summarizeRefresh(planRefresh({current:readExport(file),collections})),null,2));
 }else if(command==='compare'){
  const [oldFile,newFile,...collections]=args;if(!oldFile||!newFile||!collections.length)throw Error('Specify both exports and collection name');
  console.log(JSON.stringify(summarizeRefresh(planRefresh({previous:readExport(oldFile),current:readExport(newFile),collections})),null,2));
 }else throw Error('Usage: node ingestion/collection-refresh-cli.mjs inspect EXPORT COLLECTION... | compare OLD_EXPORT NEW_EXPORT COLLECTION...');
}catch(error){console.error(error.message);process.exitCode=1}
