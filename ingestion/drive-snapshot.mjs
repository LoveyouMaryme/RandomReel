import {inventory} from './parser.mjs';
// Only fixed operation identifiers cross the diagnostics boundary; never log raw errors.
export async function exportOperation(operation,fn){
 try{return await fn()}catch(error){
  if(error?.exportOperation)throw error;
  const wrapped=new Error(typeof error?.message==='string'?error.message:'Export operation failed',{cause:error});
  wrapped.exportOperation=operation;throw wrapped;
 }
}
const names=['saved_posts.json','saved_collections.json'];
const metaPattern=/^meta-\d{4}-[A-Za-z]{3}-\d{2}-\d{2}-\d{2}-\d{2}$/;
const max=40*1024*1024;
const parent=(f,folders)=>f.parents?.length===1?folders.get(f.parents[0]):undefined;
const version=f=>JSON.stringify([f.id,f.name,f.version,f.size,f.md5Checksum]);
export function chooseSnapshots(files,folders,account){
 if(!/^[A-Za-z0-9._]{1,30}$/.test(account||''))throw Error('Specify the Instagram username');
 const prefix='instagram-'+account.toLowerCase()+'-';
 const candidates=[];
 for(const f of folders.values()){
  if(!f.name?.toLowerCase().startsWith(prefix))continue;
  const meta=parent(f,folders);
  if(!metaPattern.test(meta?.name||''))continue;
  const activities=[...folders.values()].filter(x=>x.name==='your_instagram_activity'&&parent(x,folders)?.id===f.id);
  const saved=activities.length===1?[...folders.values()].filter(x=>x.name==='saved'&&parent(x,folders)?.id===activities[0].id):[];
  const members=saved.length===1?files.filter(x=>x.parents?.[0]===saved[0].id&&names.includes(x.name)):[];
  candidates.push({accountFolder:f,meta,files:members,complete:names.every(n=>members.filter(x=>x.name===n).length===1)});
 }
 candidates.sort((a,b)=>String(b.meta.createdTime||b.accountFolder.createdTime||'').localeCompare(String(a.meta.createdTime||a.accountFolder.createdTime||''))||b.meta.name.localeCompare(a.meta.name)||b.meta.id.localeCompare(a.meta.id)||String(b.accountFolder.createdTime||'').localeCompare(String(a.accountFolder.createdTime||''))||b.accountFolder.id.localeCompare(a.accountFolder.id));
 return candidates;
}
export function chooseSnapshot(files,folders,account){return chooseSnapshots(files,folders,account)[0]||null;}
export function snapshotSignature(s){return JSON.stringify([s.meta.id,s.accountFolder.id,s.files.map(version).sort()]);}
export async function readSnapshot(source,snapshot){
 if(!snapshot.complete)throw Error('Incomplete Saved export');
 if(snapshot.files.reduce((n,f)=>n+Number(f.size),0)>max)throw Error('Saved files exceed combined size limit');
 const docs=[],filesInfo=[];
 for(const name of names){
  const file=snapshot.files.find(f=>f.name===name);
  const kind=name==='saved_posts.json'?'posts':'collections';
  const bytes=await exportOperation('download-'+kind,()=>source.download(file));
  const data=await exportOperation('parse-'+kind,()=>{
   let value;try{value=JSON.parse(bytes.toString('utf8'))}catch{throw Error('Invalid Saved JSON')}
   if(!Array.isArray(value))throw Error('Unexpected Saved JSON schema');
   return value;
  });
  docs.push(data);filesInfo.push({name,records:data.length});
 }
 return {files:filesInfo,inventory:await exportOperation('parse-inventory',()=>inventory(docs))};
}
export async function latestSnapshot(source,account){
 const files=await source.list(),snapshot=chooseSnapshot(files,source.folders,account);
 if(!snapshot)return {status:'not_found'};
 const info={exportFolder:snapshot.meta.name,folderCreatedAt:snapshot.meta.createdTime||null};
 if(!snapshot.complete)return {status:'pending',...info};
 const data=await readSnapshot(source,snapshot);
 // Re-list after reading both files so an incomplete or replaced snapshot is not accepted.
 const after=chooseSnapshot(await source.list(),source.folders,account);
 if(!after?.complete||after.meta.id!==snapshot.meta.id||after.accountFolder.id!==snapshot.accountFolder.id||snapshot.files.some(f=>!after.files.some(g=>version(f)===version(g))))return {status:'pending',...info};
 return {status:'ready',...info,...data};
}
