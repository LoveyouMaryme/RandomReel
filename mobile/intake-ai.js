import * as SecureStore from 'expo-secure-store';
import {Directory,File,Paths} from 'expo-file-system';
import {reelCode,reelUrl} from './intake-core.mjs';
const settingsKey='sidebloom.intake.service.v1';
const results=new Directory(Paths.document,'sidebloom-intake-results');
export function validConfig(endpoint,token){
 const url=new URL(endpoint.trim());
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||!token.trim()||token.trim().length<24)throw Error('Enter an HTTPS service URL and your private service token.');
 return {endpoint:url.href.replace(/\/$/,''),token:token.trim()};
}
export async function loadAIConfig(){const text=await SecureStore.getItemAsync(settingsKey);return text?JSON.parse(text):null}
export async function saveAIConfig(endpoint,token){const c=validConfig(endpoint,token);await SecureStore.setItemAsync(settingsKey,JSON.stringify(c));return c}
export async function clearAIConfig(){await SecureStore.deleteItemAsync(settingsKey)}
function cache(url){const code=reelCode(url);if(!code)throw Error('Invalid reel');results.create({intermediates:true,idempotent:true});return new File(results,code+'.json')}
export async function readAIResult(url){try{const f=cache(url);return f.exists?JSON.parse(await f.text()):null}catch{return null}}
export function writeAIResult(url,result){const f=cache(url);f.create({overwrite:true});f.write(JSON.stringify(result))}
export function clearAIResult(url){const f=cache(url);if(f.exists)f.delete()}
// Free beta hosting can sleep; wake it without spending inference tokens.
async function ensureServiceReady(config){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),100000);
 try{
  const r=await fetch(config.endpoint+'/health',{signal:controller.signal,headers:{Accept:'application/json'}});
  if(!r.ok)throw Error('Classifier service is unavailable. Retry later.');
  const status=await r.json();if(status.status!=='ok'||status.service!=='sidebloom-intake')throw Error('Classifier service is not ready. Retry later.');
 }finally{clearTimeout(timer)}
}
export async function classifyReel(config,item,taxonomy){
 await ensureServiceReady(config);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),130000);
 try{
  const labels=Object.entries(taxonomy||{}).flatMap(([kind,values])=>Object.values(values||{}).map(name=>({kind,name}))).slice(0,200);
  const r=await fetch(config.endpoint+'/classify',{method:'POST',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({url:reelUrl(item.url),text:item.text||'',taxonomy:labels})});
  if(!r.ok)throw Error('Classifier unavailable ('+r.status+'). Tap retry later.');
  const result=await r.json();if(result.url!==reelUrl(item.url)||!['classified','needs_context'].includes(result.status))throw Error('Unexpected classification response');
  return result;
 }finally{clearTimeout(timer)}
}
