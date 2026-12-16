import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DriveBackup} from './drive-backup.mjs';
import {driveTokenProvider} from './drive-auth.mjs';
import {ClassificationStore} from './classification-store.mjs';
import {OwnerDriveSource} from './drive-owner-source.mjs';
import {OpenAIProvider} from './provider.mjs';
import {scheduledSync,settings,syncStatus} from './scheduled-sync.mjs';
let store,dir;
try{
 const [command='run',account]=process.argv.slice(2);
 if(!['run','status'].includes(command))throw Error('Usage: scheduled-sync-cli.mjs run | status USERNAME');
 const config=command==='run'?settings():null;
 const username=config?.account||account;
 if(!/^[A-Za-z0-9._]{1,30}$/.test(username||''))throw Error('Specify the Instagram username');
 if(!process.env.SIDEBLOOM_DRIVE_OAUTH_JSON)throw Error('Configure owner Drive OAuth credential');
 const getToken=driveTokenProvider(),cloud=new DriveBackup({getToken}),folder=await cloud.folder();
 dir=mkdtempSync(join(tmpdir(),'sidebloom-scheduled-'));const path=join(dir,'sidebloom.db');
 const head=await cloud.restore(folder,path);store=new ClassificationStore(path);
 if(command==='status')console.log(JSON.stringify({generation:head.generation,...syncStatus(store.db,username)},null,2));
 else{
  const provider=config.dailyLimit?new OpenAIProvider(process.env.OPENAI_API_KEY,process.env.OPENAI_MODEL):null;
  const result=await scheduledSync({store,cloud,folder,head,source:new OwnerDriveSource({account:username,getToken,allExports:true}),config,provider});
  console.log(JSON.stringify(result,null,2));if(result.status!=='ready')process.exitCode=1;
 }
}catch(e){console.error(e.message);process.exitCode=1}finally{store?.close();if(dir)rmSync(dir,{recursive:true,force:true})}
