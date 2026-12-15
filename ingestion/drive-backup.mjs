import {createHash,randomUUID} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {DatabaseSync,backup} from 'node:sqlite';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const FOLDER='application/vnd.google-apps.folder',MAX=5*1024*1024,RAW_MAX=64*1024*1024;
const fields='id,name,mimeType,parents,trashed,size,md5Checksum,appProperties';
const tag="appProperties has { key='sidebloom' and value='sqlite-v1' }";
const hash=(b,algorithm='sha256')=>createHash(algorithm).update(b).digest('hex');
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{8,200}$/.test(id);
function verifyDb(path){
 const db=new DatabaseSync(path,{readOnly:true});try{
  if(db.prepare('PRAGMA quick_check').get()?.quick_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('SQLite integrity check failed');
  for(const name of ['reels','mission_predictions','collection_sync_ledger'])if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name))throw Error('Unexpected SideBloom database schema');
 }finally{db.close()}
}
export class DriveBackup{
 constructor({getToken,fetcher=fetch}){if(typeof getToken!=='function')throw Error('Drive authorization required');Object.assign(this,{getToken,fetcher});}
 async request(path,{query={},method='GET',body,contentType}={}){
  const token=await this.getToken();if(!token)throw Error('Drive authorization unavailable');
  const response=await this.fetcher('https://www.googleapis.com/'+path+'?'+new URLSearchParams(query),{method,headers:{Authorization:'Bearer '+token,...(contentType?{'Content-Type':contentType}:{})},body,redirect:'error',signal:AbortSignal.timeout(90000)});
  if(!response.ok)throw Error('Drive backup request failed (HTTP '+response.status+'); check read/write authorization');
  return response;
 }
 async list(q){
  const files=[];let pageToken;
  for(let i=0;i<100;i++){
   const data=await(await this.request('drive/v3/files',{query:{q:'trashed = false and '+q,fields:'nextPageToken,incompleteSearch,files('+fields+')',pageSize:'100',...(pageToken?{pageToken}:{})}})).json();
   if(data.incompleteSearch||!Array.isArray(data.files))throw Error('Incomplete backup listing');
   files.push(...data.files);pageToken=data.nextPageToken;if(!pageToken)return files;
  }throw Error('Backup listing exceeds page limit');
 }
 async folder({initialize=false}={}){
  let folders=(await this.list("'root' in parents and mimeType = '"+FOLDER+"' and "+tag)).filter(f=>f.mimeType===FOLDER&&f.appProperties?.sidebloom==='sqlite-v1'&&f.appProperties?.kind==='folder');
  if(!folders.length&&initialize){
   await this.request('drive/v3/files',{method:'POST',query:{fields},contentType:'application/json',body:JSON.stringify({name:'SideBloom Storage',mimeType:FOLDER,appProperties:{sidebloom:'sqlite-v1',kind:'folder'}})});
   folders=(await this.list("'root' in parents and mimeType = '"+FOLDER+"' and "+tag)).filter(f=>f.mimeType===FOLDER&&f.appProperties?.sidebloom==='sqlite-v1'&&f.appProperties?.kind==='folder');
  }
  if(folders.length!==1||!validId(folders[0].id))throw Error('Expected exactly one initialized SideBloom Storage folder');
  return folders[0];
 }
 async head(folder){
  if(!validId(folder.id))throw Error('Invalid backup folder');
  const files=(await this.list("'"+folder.id+"' in parents and "+tag)).filter(f=>f.appProperties?.sidebloom==='sqlite-v1'&&f.appProperties?.kind==='snapshot');
  if(!files.length)return null;
  const chain=files.map(f=>{
   const p=f.appProperties,n=Number(p.generation);
   if(!validId(f.id)||f.parents?.length!==1||f.parents[0]!==folder.id||f.mimeType!=='application/gzip'||!Number.isSafeInteger(n)||n<1||!/^[a-f0-9]{64}$/.test(p.sha256||'')||!/^\d+$/.test(f.size||'')||Number(f.size)>MAX||!/^[a-f0-9]{32}$/.test(f.md5Checksum||''))throw Error('Invalid backup metadata');
   return {...f,generation:n,sha256:p.sha256,previous:p.previous};
  }).sort((a,b)=>a.generation-b.generation);
  for(let i=0;i<chain.length;i++)if(chain[i].generation!==i+1||chain[i].previous!==(i?chain[i-1].sha256:'initial'))throw Error('Backup history conflict or missing generation; stop and recover manually');
  return chain.at(-1);
 }
 async download(head){
  const response=await this.request('drive/v3/files/'+head.id,{query:{alt:'media'}});
  const chunks=[];let size=0;
  if(!response.body)throw Error('Empty backup');
  for await(const chunk of response.body){size+=chunk.byteLength;if(size>MAX)throw Error('Backup exceeds size limit');chunks.push(Buffer.from(chunk))}
  const bytes=Buffer.concat(chunks);
  if(size!==Number(head.size)||hash(bytes,'md5')!==head.md5Checksum||hash(bytes)!==head.sha256)throw Error('Backup checksum mismatch');
  return gunzipSync(bytes,{maxOutputLength:RAW_MAX});
 }
 async restore(folder,path){
  if(existsSync(path))throw Error('Restore destination already exists');
  const head=await this.head(folder);if(!head)throw Error('No saved database; initialize explicitly');
  const bytes=await this.download(head);
  try{writeFileSync(path,bytes,{flag:'wx',mode:0o600});verifyDb(path);}catch(e){rmSync(path,{force:true});throw e}
  return head;
 }
 async save(folder,db,expected){
  const dir=mkdtempSync(join(tmpdir(),'sidebloom-backup-')),path=join(dir,'snapshot.db');
  try{
   await backup(db,path);verifyDb(path);
   const raw=readFileSync(path);if(raw.length>RAW_MAX)throw Error('Database exceeds 64 MiB raw limit');
   const bytes=gzipSync(raw);if(bytes.length>MAX)throw Error('Database exceeds 5 MiB compressed limit; migrate storage before continuing');
   const current=await this.head(folder);
   if((current?.id||null)!==(expected?.id||null)||(current?.sha256||null)!==(expected?.sha256||null))throw Error('Stale database snapshot; refuse to overwrite newer state');
   const generation=(current?.generation||0)+1,digest=hash(bytes),boundary='sidebloom_'+randomUUID();
   const meta={name:'sidebloom-'+String(generation).padStart(8,'0')+'.db.gz',mimeType:'application/gzip',parents:[folder.id],appProperties:{sidebloom:'sqlite-v1',kind:'snapshot',generation:String(generation),sha256:digest,previous:current?.sha256||'initial'}};
   const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: application/gzip\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);
   // Immutable upload: no update or delete calls. Ambiguous response is a
   // failure, not an automatic retry; restore/reconcile before next run.
   const created=await(await this.request('upload/drive/v3/files',{query:{uploadType:'multipart',fields},method:'POST',contentType:'multipart/related; boundary='+boundary,body})).json();
   const saved=await this.head(folder);
   if(!saved||saved.id!==created.id||saved.generation!==generation||saved.sha256!==digest||saved.md5Checksum!==hash(bytes,'md5')||Number(saved.size)!==bytes.length)throw Error('Backup publication could not be verified; stop before more work');
   const check=await this.download(saved);if(!check.equals(raw))throw Error('Backup readback differs');
   return saved;
  }finally{rmSync(dir,{recursive:true,force:true})}
 }
}
