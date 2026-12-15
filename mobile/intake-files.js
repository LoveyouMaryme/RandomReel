import {Directory,File,Paths} from 'expo-file-system';
import {reelUrl,reelCode} from './intake-core.mjs';
const dir=new Directory(Paths.document,'sidebloom-intake');
export async function readInbox(){
 dir.create({intermediates:true,idempotent:true});
 const items=[];
 for(const f of dir.list()){
  if(!(f instanceof File)||!/^[-A-Za-z0-9_]{1,64}\.json$/.test(f.name))continue;
  try{const item=JSON.parse(await f.text());const url=reelUrl(item.url);if(url&&f.name===reelCode(url)+'.json')items.push({url,text:typeof item.text==='string'?item.text.slice(0,2000):'',savedAt:item.savedAt||0});}catch{/* Ignore malformed entries. */}
 }
 return items.sort((a,b)=>Number(b.savedAt)-Number(a.savedAt));
}
export function discardImport(url){const key=reelCode(url);if(!key)return;const f=new File(dir,key+'.json');if(f.exists)f.delete();}

export function queueReel(url,text=''){
 const normalized=reelUrl(url);if(!normalized)throw Error('Enter a valid Instagram reel link.');
 dir.create({intermediates:true,idempotent:true});
 const f=new File(dir,reelCode(normalized)+'.json');if(f.exists)return;
 f.create();f.write(JSON.stringify({url:normalized,text:text.slice(0,2000),savedAt:Date.now()}));
}

export function updateInboxContext(url,text){const normalized=reelUrl(url);if(!normalized||typeof text!=='string'||!text.trim())throw Error('Add a short description of the reel.');dir.create({intermediates:true,idempotent:true});const f=new File(dir,reelCode(normalized)+'.json');f.create({overwrite:true});f.write(JSON.stringify({url:normalized,text:text.trim().slice(0,2000),savedAt:Date.now()}))}
