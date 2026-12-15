import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DriveBackup} from './drive-backup.mjs';
import {ClassificationStore} from './classification-store.mjs';
import {CollectionSync} from './collection-sync.mjs';
const hash=b=>createHash('md5').update(b).digest('hex');
function fixture(){
 const folders=[],files=[],contents=new Map();let corrupt=false;
 const cloud=new DriveBackup({getToken:async()=> 'mock',fetcher:async(raw,opts)=>{
  assert.equal(opts.headers.Authorization,'Bearer mock');const u=new URL(raw);
  if(opts.method==='POST'&&u.pathname==='/drive/v3/files'){const f={id:'storage_folder',...JSON.parse(opts.body)};folders.push(f);return Response.json(f)}
  if(opts.method==='POST'&&u.pathname==='/upload/drive/v3/files'){
   const boundary=opts.headers['Content-Type'].split('boundary=')[1],b=opts.body,start=b.indexOf(Buffer.from('\r\n\r\n'))+4,end=b.indexOf(Buffer.from('\r\n--'+boundary),start);
   const meta=JSON.parse(b.subarray(start,end)),bodyStart=b.indexOf(Buffer.from('\r\n\r\n'),end)+4,bodyEnd=b.lastIndexOf(Buffer.from('\r\n--'+boundary+'--'));
   const bytes=b.subarray(bodyStart,bodyEnd),f={id:'snapshot_'+(files.length+1),...meta,size:String(bytes.length),md5Checksum:hash(bytes)};files.push(f);contents.set(f.id,bytes);return Response.json(f);
  }
  if(u.searchParams.get('alt')==='media'){const id=u.pathname.split('/').pop();return new Response(corrupt?Buffer.from('broken'):contents.get(id))}
  const q=u.searchParams.get('q');return Response.json({files:q.includes("'root' in parents")?folders:files});
 }});return {cloud,files,setCorrupt:()=>{corrupt=true}};
}
test('initializes app-owned folder, publishes verified database, restores after restart and rejects stale writers',async()=>{
 const {cloud,files}=fixture(),dir=mkdtempSync(join(tmpdir(),'sidebloom-test-'));let store,restored;
 try{
  const folder=await cloud.folder({initialize:true});store=new ClassificationStore(':memory:');new CollectionSync(store);const first=await cloud.save(folder,store.db,null);
  store.db.prepare('INSERT INTO reels VALUES (?,?)').run('https://www.instagram.com/reel/One/','{}');
  const second=await cloud.save(folder,store.db,first);assert.equal(second.generation,2);
  await assert.rejects(cloud.save(folder,store.db,first),/Stale/);assert.equal(files.length,2);
  await cloud.restore(folder,join(dir,'restore.db'));restored=new ClassificationStore(join(dir,'restore.db'));assert.equal(restored.db.prepare('SELECT count(*) n FROM reels').get().n,1);
 }finally{store?.close();restored?.close();rmSync(dir,{recursive:true,force:true})}
});
test('corruption and forks fail closed rather than selecting arbitrary backups',async()=>{
 const {cloud,files,setCorrupt}=fixture(),dir=mkdtempSync(join(tmpdir(),'sidebloom-test-'));const store=new ClassificationStore(':memory:');new CollectionSync(store);
 try{const folder=await cloud.folder({initialize:true});await cloud.save(folder,store.db,null);setCorrupt();await assert.rejects(cloud.restore(folder,join(dir,'bad.db')),/checksum/);
 files.push({...files[0],id:'duplicate_snapshot'});await assert.rejects(cloud.head(folder),/conflict/);
 }finally{store.close();rmSync(dir,{recursive:true,force:true})}
});
