import React,{useState,useRef} from 'react';
import {View,Text,TextInput,Pressable,ActivityIndicator,Modal,FlatList} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {knownUrls,matchesCollectionName,visibleCollectionNames} from './collection-sync-core.mjs';
const base='https://sidebloom-intake-twsh.onrender.com/v1/collection';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function request(token,path,options={}){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),90000);
 try{const res=await fetch(base+path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},signal:ctrl.signal});
 const data=await res.json();if(!res.ok)throw Error(data.error||'Refresh unavailable');return data;
 }finally{clearTimeout(timer);}
}
const toggle=(items,name)=>items.includes(name)?items.filter(x=>x!==name):[...items,name];
export default function CollectionRefresh({state,token,onToken,onApply,onCatalog,onVisibility,disabled,onBusy}){
 const [busy,B]=useState(false),[error,E]=useState(''),[message,M]=useState(''),[selected,S]=useState(state.collectionSync?.selected||[]);
 const [manage,U]=useState(false),[query,Q]=useState(''),[draft,D]=useState([]),[saving,V]=useState(false);
 const [diagnostics,SD]=useState(null),[report,SR]=useState(null);
 const lock=useRef(false),visibilityLock=useRef(false);
 const info=state.collectionSync||{},collections=info.collections||[];
 const visible=visibleCollectionNames(collections,info.visibleCollections,selected);
 const hiddenSelected=selected.filter(name=>!visible.includes(name)).length;
 async function run(action){
  if(lock.current||visibilityLock.current||disabled||!token.trim())return;
  lock.current=true;B(true);onBusy(true);E('');SD(null);SR(null);
  M(action==='status'?'Connecting to your private collection…':'Checking Google Drive…');
  try{
   let payload;
   if(action==='status')payload=await request(token.trim(),'/status');
   else{
    const options=action==='discover'?{method:'POST'}:{method:'POST',body:JSON.stringify({collections:selected,knownUrls:knownUrls(state)})};
    const {job}=await request(token.trim(),action==='discover'?'/discover':'/refresh',options);
    SD(job.diagnostics||null);
    for(let i=0;i<120;i++){
     await sleep(2500);const current=(await request(token.trim(),'/job')).job;
     if(!current||current.id!==job.id)throw Error('Refresh status unavailable. Reconnect to check your saved inventory.');
     SD(current.diagnostics||null);
     if(current.status==='running')continue;
     if(!current.result)throw Error(current.error||'Refresh failed');
     payload=current.result;
     if(current.status==='needs_attention'&&action==='refresh')E('Some classifications need review.');
     break;
    }
    if(!payload)throw Error('Refresh is still running or was interrupted. Reconnect to check results; do not retry automatically.');
   }
   if(action==='discover'){
    await onCatalog(payload);
    const total=payload.collections.length;
    const incomplete=payload.summary?.exports?.incomplete||0;
    SR({kind:'discover',...payload.summary});
    M(total+' collections found · no AI used'+(incomplete?' · '+incomplete+' export(s) still incomplete':''));
   }else{
    const count=await onApply(payload);S(payload.selected||[]);
    if(action==='refresh')SR({kind:'refresh',...payload.summary,added:count,delivered:payload.reels?.length||0,reserved:payload.aiAttemptsReservedToday});
    M(action==='refresh'?count+' adventures added · '+(payload.summary?.queue?.queued??0)+' queued':'Connected · '+count+' adventures added');
   }
  }catch(e){E(e.message||'Unable to connect');M('');}
  finally{lock.current=false;B(false);onBusy(false);}
 }
 async function saveVisibility(){
  if(visibilityLock.current)return;
  visibilityLock.current=true;V(true);onBusy(true);E('');
  try{await onVisibility(draft);U(false);}
  catch{E('Could not save which lists are visible.');U(false);}
  finally{visibilityLock.current=false;V(false);onBusy(false);}
 }
 const ink='#315844',muted='#6C766C',button=(label,press,off=false)=> <Pressable accessibilityRole="button" disabled={off||busy||disabled||saving} onPress={press} style={{backgroundColor:off||busy||disabled||saving?'#E8EDE5':ink,borderRadius:12,padding:13,alignItems:'center'}}><Text style={{color:off||busy||disabled||saving?muted:'#fff',fontWeight:'600'}}>{label}</Text></Pressable>;
 const row=(c,checked,onPress,off=false)=> <Pressable key={c.name} accessibilityRole="checkbox" accessibilityState={{checked,disabled:off}} disabled={off} onPress={onPress} style={{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:9}}><Ionicons name={checked?'checkbox':'square-outline'} size={21} color={ink}/><Text style={{flex:1,color:ink}}>{c.name}</Text><Text style={{color:muted}}>{c.reels}</Text></Pressable>;
 const date=info.lastSuccessfulSync?new Date(info.lastSuccessfulSync).toLocaleString():'Not yet synchronized';
 return <View style={{backgroundColor:'#F2F5EE',borderRadius:16,padding:14,gap:11,borderWidth:1,borderColor:'#DEE5D9'}}>
  <View style={{flexDirection:'row',alignItems:'center',gap:8}}><Ionicons name="cloud-download-outline" size={22} color={ink}/><Text style={{color:ink,fontSize:18,fontWeight:'600'}}>Instagram collections</Text></View>
  <Text style={{color:muted,fontSize:12}}>Nightly target: 10 PM Montréal · Automatic schedule not enabled yet</Text>
  <Text style={{color:muted,fontSize:12}}>Last sync: {date}</Text>
  <TextInput value={token} onChangeText={onToken} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Private beta token" editable={!busy} style={{backgroundColor:'#fff',borderRadius:10,padding:12,color:ink}}/>
  {button(collections.length?'Reconnect / check status':'Connect to Google Drive inventory',()=>run('status'),!token.trim())}
  {button('Refresh collection list',()=>run('discover'),!token.trim())}
  {!!collections.length&&<>
   <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}}>
    <Text style={{color:muted,flex:1}}>{visible.length} of {collections.length} shown</Text>
    <Pressable accessibilityRole="button" disabled={busy||disabled} onPress={()=>{D(visible);Q('');U(true);}}><Text style={{color:ink,fontWeight:'700',paddingVertical:8}}>Manage visible lists</Text></Pressable>
   </View>
   {collections.filter(c=>visible.includes(c.name)).map(c=>row(c,selected.includes(c.name),()=>S(v=>toggle(v,c.name)),busy||disabled))}
   {!!hiddenSelected&&<Text style={{color:muted,fontSize:12}}>{hiddenSelected} hidden list{hiddenSelected===1?' is':'s are'} still selected for sync.</Text>}
  </>}
  {button('Refresh selected collections'+(selected.length?' ('+selected.length+')':''),()=>run('refresh'),!selected.length||!token.trim())}
  {busy&&<ActivityIndicator color={ink}/>}
  {!!message&&<Text accessibilityLiveRegion="polite" style={{color:ink,fontSize:13}}>{message}</Text>}
  {!!diagnostics&&<View style={{backgroundColor:'#fff',borderRadius:10,padding:12,gap:6}}>
   <Text style={{color:ink,fontWeight:'700'}}>Synchronization report</Text>
   {Object.entries({authentication:'Beta authentication',storage:'Database storage',configuration:'Sync configuration',export:'Instagram export Drive',selection:'Collection selection',checkpoint:'Cloud backup',classification:'AI classification',delivery:'Inventory delivery'}).map(([key,label])=>{
    const failed=diagnostics.issue?.stage===key,done=diagnostics.completed?.includes(key),active=diagnostics.stage===key&&!failed&&!done;
    return <View key={key} style={{flexDirection:'row',alignItems:'center',gap:7}}><Ionicons name={failed?'close-circle':done?'checkmark-circle':active?'time-outline':'ellipse-outline'} size={17} color={failed?'#A34338':done?ink:muted}/><Text style={{color:muted,flex:1,fontSize:12}}>{label}</Text><Text style={{color:failed?'#A34338':muted,fontSize:11}}>{failed?'Failed':done?'Finished':active?'Running':'Not run'}</Text></View>;
   })}
   {!!diagnostics.issue&&<Text style={{color:'#A34338',fontSize:12}}>{diagnostics.issue.message} ({diagnostics.issue.code})</Text>}
  </View>}
  {!!report&&<View style={{backgroundColor:'#fff',borderRadius:10,padding:12,gap:5}}>
   <Text style={{color:ink,fontWeight:'700'}}>Refresh details</Text>
   <Text style={{color:muted}}>Exports discovered: {report.exports?.discovered??0} · New: {report.exports?.newlyProcessed??0} · Incomplete: {report.exports?.incomplete??0}</Text>
   {report.kind==='refresh'?<>
    <Text style={{color:muted}}>Selected reels: {report.refresh?.selected??0} · Already classified: {report.refresh?.alreadyClassified??0}</Text>
    <Text style={{color:ink,fontWeight:'600'}}>Adventures added on this device: {report.added}</Text>
    <Text style={{color:muted}}>Newly queued: {report.refresh?.newJobs??0} · Queued in selected lists: {report.selectedQueue?.queued??report.queue?.queued??0} · Needs evidence: {report.refresh?.needsReview??0}</Text>
    <Text style={{color:muted}}>AI attempts: {report.ai?.attempted??0} · Completed: {report.ai?.completed??0} · Failed: {report.ai?.failed??0}</Text>
    {!!report.usage&&<Text style={{color:muted}}>Recorded AI usage: {report.usage.inputTokens} input / {report.usage.outputTokens} output tokens · {report.usage.estimatedUsd==null?'USD cost not configured or unavailable':'Estimated '+report.usage.estimatedUsd.toFixed(4)+' USD'}</Text>}
    <Text style={{color:muted}}>Daily AI allowance: {report.reserved??0} / {report.dailyLimit??0}</Text>
    {(report.dailyLimit===0||report.reserved>=report.dailyLimit)&&!!(report.selectedQueue?.queued??report.queue?.queued)&&<Text style={{color:'#A06D35'}}>AI allowance unavailable. Queued reels remain saved for a future authorized run.</Text>}
   </>:<Text style={{color:muted}}>Catalog only · No AI used · No adventures imported</Text>}
  </View>}
  {!!error&&<Text accessibilityLiveRegion="polite" style={{color:'#A34338',fontSize:13}}>{error}</Text>}
  <Modal visible={manage} transparent animationType="slide" onRequestClose={()=>{if(!saving)U(false)}}>
   <View style={{flex:1,justifyContent:'center',padding:20,backgroundColor:'#26362888'}}>
    <View accessibilityViewIsModal style={{backgroundColor:'#F2F5EE',borderRadius:18,padding:16,gap:10,maxHeight:'82%'}}>
     <Text style={{fontSize:20,fontWeight:'700',color:ink}}>Manage visible lists</Text>
     <Text style={{color:muted}}>Choose what shows here. Hiding a list won’t change what syncs or remove any adventures.</Text>
     <TextInput value={query} onChangeText={Q} placeholder="Search collection names" accessibilityLabel="Search collection names" autoCorrect={false} style={{backgroundColor:'#fff',borderRadius:10,padding:12,color:ink}}/>
     <FlatList style={{flexGrow:0}} data={collections.filter(c=>matchesCollectionName(c.name,query))} keyExtractor={c=>c.name} keyboardShouldPersistTaps="handled" extraData={draft} renderItem={({item:c})=>row(c,draft.includes(c.name),()=>D(v=>toggle(v,c.name)),saving)} ListEmptyComponent={<Text style={{color:muted,paddingVertical:10}}>No matching collections</Text>}/>
     {button('Save visible lists',saveVisibility)}
     <Pressable accessibilityRole="button" disabled={saving} onPress={()=>U(false)}><Text style={{color:ink,textAlign:'center',padding:8}}>Cancel</Text></Pressable>
    </View>
   </View>
  </Modal>
 </View>;
}
+report.usage.estimatedUsd.toFixed(4)+' USD'}</Text>}
    <Text style={{color:muted}}>Daily AI allowance: {report.reserved??0} / {report.dailyLimit??0}</Text>
    {(report.dailyLimit===0||report.reserved>=report.dailyLimit)&&!!(report.selectedQueue?.queued??report.queue?.queued)&&<Text style={{color:'#A06D35'}}>AI allowance unavailable. Queued reels remain saved for a future authorized run.</Text>}
   </>:<Text style={{color:muted}}>Catalog only · No AI used · No adventures imported</Text>}
  </View>}
  {!!error&&<Text accessibilityLiveRegion="polite" style={{color:'#A34338',fontSize:13}}>{error}</Text>}
  <Modal visible={manage} transparent animationType="slide" onRequestClose={()=>{if(!saving)U(false)}}>
   <View style={{flex:1,justifyContent:'center',padding:20,backgroundColor:'#26362888'}}>
    <View accessibilityViewIsModal style={{backgroundColor:'#F2F5EE',borderRadius:18,padding:16,gap:10,maxHeight:'82%'}}>
     <Text style={{fontSize:20,fontWeight:'700',color:ink}}>Manage visible lists</Text>
     <Text style={{color:muted}}>Choose what shows here. Hiding a list won’t change what syncs or remove any adventures.</Text>
     <TextInput value={query} onChangeText={Q} placeholder="Search collection names" accessibilityLabel="Search collection names" autoCorrect={false} style={{backgroundColor:'#fff',borderRadius:10,padding:12,color:ink}}/>
     <FlatList style={{flexGrow:0}} data={collections.filter(c=>matchesCollectionName(c.name,query))} keyExtractor={c=>c.name} keyboardShouldPersistTaps="handled" extraData={draft} renderItem={({item:c})=>row(c,draft.includes(c.name),()=>D(v=>toggle(v,c.name)),saving)} ListEmptyComponent={<Text style={{color:muted,paddingVertical:10}}>No matching collections</Text>}/>
     {button('Save visible lists',saveVisibility)}
     <Pressable accessibilityRole="button" disabled={saving} onPress={()=>U(false)}><Text style={{color:ink,textAlign:'center',padding:8}}>Cancel</Text></Pressable>
    </View>
   </View>
  </Modal>
 </View>;
}
