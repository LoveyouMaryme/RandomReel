import {File,Directory,Paths} from 'expo-file-system';
import {retrieve,shortcode} from './thumbnail-core.mjs';
const pending=new Map(),failed=new Map(),queue=[];
const dir=new Directory(Paths.cache,'reel-thumbnails');
let running=0;
function drain(){while(running<2&&queue.length){running++;const job=queue.shift();job().finally(()=>{running--;setTimeout(drain,500);});}}
export async function thumbnail(r){if(r?.source==='sidebloom-intake'&&!r.thumbnail_url)return null;const key=shortcode(r.url);if(!key)return null;dir.create({idempotent:true,intermediates:true});for(const ext of ['jpg','png','webp','img']){const f=new File(dir,key+'.'+ext);if(f.exists&&f.size>0)return f.uri;}if(pending.has(key))return pending.get(key);if(Date.now()-(failed.get(key)||0)<3600000)return null;const work=new Promise(resolve=>{queue.push(async()=>{try{const result=await retrieve(r);if(result){const dest=new File(dir,key+'.'+result.extension);dest.create({overwrite:true});dest.write(result.data);resolve(dest.uri);}else{failed.set(key,Date.now());resolve(null);}}catch{failed.set(key,Date.now());resolve(null);}finally{pending.delete(key);}});});pending.set(key,work);drain();return work;}
