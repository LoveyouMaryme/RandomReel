import React,{useState,useRef} from 'react';
import {View,Text,TextInput,Pressable,ActivityIndicator} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {knownUrls} from './collection-sync-core.mjs';
const base='https://sidebloom-intake-twsh.onrender.com/v1/collection';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function request(token,path,options={}){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),90000);
 try{const res=await fetch(base+path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},signal:ctrl.signal});
 const data=await res.json();if(!res.ok)throw Error(data.error||'Refresh unavailable');return data;
 }finally{clearTimeout(timer);}
}
export default function CollectionRefresh({state,token,onToken,onApply,disabled,onBusy}){
 const [busy,B]=useState(false),[error,E]=useState(''),[message,M]=useState(''),[selected,S]=useState(state.collectionSync?.selected||[]);const lock=useRef(false);
 const info=state.collectionSync||{},collections=info.collections||[];
 async function run(refresh){
  if(lock.current||disabled||!token.trim())return;
  lock.current=true;B(true);onBusy(true);E('');M(refresh?'Checking Google Drive…':'Connecting to your private collection…');
  try{
   let payload;
   if(refresh){
    const {job}=await request(token.trim(),'/refresh',{method:'POST',body:JSON.stringify({collections:selected,knownUrls:knownUrls(state)})});
    M('Synchronizing your saved reels…');
    for(let i=0;i<120;i++){
     await sleep(2500);const current=(await request(token.trim(),'/job')).job;
     if(!current||current.id!==job.id)throw Error('Refresh status unavailable. Reconnect to check your saved inventory.');
     if(current.status==='running')continue;
     if(!current.result)throw Error(current.error||'Refresh failed');
     payload=current.result;
     if(current.status==='needs_attention')E('Some classifications need review.');
     break;
    }
    if(!payload)throw Error('Refresh is still running or was interrupted. Reconnect to check results; do not retry automatically.');
   }else payload=await request(token.trim(),'/status');
   const count=await onApply(payload);S(payload.selected||[]);
   M(refresh?count+' adventures added · '+(payload.summary?.queue?.queued??0)+' queued': 'Connected · '+count+' adventures added');
  }catch(e){E(e.message||'Unable to connect');M('');}
  finally{lock.current=false;B(false);onBusy(false);}
 }
 const ink='#315844',muted='#6C766C',button=(label,press,off=false)=> <Pressable accessibilityRole="button" disabled={off||busy||disabled} onPress={press} style={{backgroundColor:off||busy||disabled?'#E8EDE5':ink,borderRadius:12,padding:13,alignItems:'center'}}><Text style={{color:off||busy||disabled?muted:'#fff',fontWeight:'600'}}>{label}</Text></Pressable>;
 const date=info.lastSuccessfulSync?new Date(info.lastSuccessfulSync).toLocaleString():'Not yet synchronized';
 return <View style={{backgroundColor:'#F2F5EE',borderRadius:16,padding:14,gap:11,borderWidth:1,borderColor:'#DEE5D9'}}>
  <View style={{flexDirection:'row',alignItems:'center',gap:8}}><Ionicons name="cloud-download-outline" size={22} color={ink}/><Text style={{color:ink,fontSize:18,fontWeight:'600'}}>Instagram collections</Text></View>
  <Text style={{color:muted,fontSize:12}}>Nightly target: 10 PM Montréal · Automatic schedule not enabled yet</Text>
  <Text style={{color:muted,fontSize:12}}>Last sync: {date}</Text>
  <TextInput value={token} onChangeText={onToken} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Private beta token" editable={!busy} style={{backgroundColor:'#fff',borderRadius:10,padding:12,color:ink}}/>
  {button(collections.length?'Reconnect / check status':'Connect to Google Drive inventory',()=>run(false),!token.trim())}
  {collections.map(c=><Pressable key={c.name} accessibilityRole="checkbox" accessibilityState={{checked:selected.includes(c.name),disabled:busy||disabled}} disabled={busy||disabled} onPress={()=>S(v=>v.includes(c.name)?v.filter(n=>n!==c.name):[...v,c.name])} style={{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:5}}><Ionicons name={selected.includes(c.name)?'checkbox':'square-outline'} size={21} color={ink}/><Text style={{flex:1,color:ink}}>{c.name}</Text><Text style={{color:muted}}>{c.reels}</Text></Pressable>)}
  {button('Refresh selected collections',()=>run(true),!selected.length||!token.trim())}
  {busy&&<ActivityIndicator color={ink}/>}
  {!!message&&<Text style={{color:ink,fontSize:13}}>{message}</Text>}
  {!!error&&<Text style={{color:'#A34338',fontSize:13}}>{error}</Text>}
 </View>;
}
