import * as SecureStore from 'expo-secure-store';
import {NativeModules,Platform} from 'react-native';
import {Directory,File,Paths} from 'expo-file-system';
import {reelCode,reelUrl} from './intake-core.mjs';
const endpoint='https://sidebloom-intake-twsh.onrender.com';
const settingsKey='sidebloom.intake.beta.v2';
const results=new Directory(Paths.document,'sidebloom-intake-results');
const native=Platform.OS==='android'?NativeModules.SideBloomIntake:null;
export const nativeBackground=!!native;
export async function loadAIConfig(){const token=await SecureStore.getItemAsync(settingsKey);if(!token)return null;if(native)await native.setToken(token);return {endpoint,token}}
export async function scheduleNative(url){if(native)await native.enqueue(reelCode(url))}
export async function cancelNative(url){if(native)await native.cancel(reelCode(url))}
export async function enrollBeta(invite){
 const code=invite.trim().toLowerCase();if(!/^[a-f0-9]{48}$/.test(code))throw Error('Enter the invitation you received.');
 await ensureServiceReady({endpoint});
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const r=await fetch(endpoint+'/beta/enroll',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({invite:code}),signal:controller.signal});
  if(!r.ok)throw Error(r.status===403?'That invitation is not valid.':'Could not join the beta. Try again.');
  const {token}=await r.json();if(typeof token!=='string'||!(/^[a-f0-9]{64}\.[a-f0-9]{64}$/).test(token))throw Error('Invalid enrollment response');
  if(native)await native.setToken(token);await SecureStore.setItemAsync(settingsKey,token);return {endpoint,token};
 }finally{clearTimeout(timer)}
}
export async function clearAIConfig(){if(native)await native.clearToken();await SecureStore.deleteItemAsync(settingsKey)}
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
  if(!r.ok){const issue=await r.json().catch(()=>({}));throw Object.assign(Error(r.status===429&&issue.code==='limit'?'Daily adventure import limit reached. Try again later.':r.status===401?'Your beta invitation is no longer active. Rejoin the beta.':'Adventure processing is unavailable. Try again later.'),{status:r.status})}
  const result=await r.json();if(result.url!==reelUrl(item.url)||!['classified','needs_context'].includes(result.status))throw Error('Unexpected classification response');
  return result;
 }finally{clearTimeout(timer)}
}
