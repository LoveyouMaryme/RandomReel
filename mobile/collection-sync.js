import React,{useState,useRef} from 'react';
import {View,Text,TextInput,Pressable,ActivityIndicator,FlatList,StyleSheet} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {knownUrls,selectedCollectionNames,visibleCollectionNames,collectionPickerRows,collectionReport} from './collection-sync-core.mjs';
const base='https://sidebloom-intake-twsh.onrender.com/v1/collection';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const ink='#315844',muted='#77796E',red='#A34338';
async function request(token,path,options={}){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),90000);
 try{
  const res=await fetch(base+path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},signal:ctrl.signal});
  const data=await res.json();if(!res.ok){const e=Error(data.error||'Refresh unavailable');e.status=res.status;throw e;}return data;
 }finally{clearTimeout(timer)}
}
const toggle=(items,name)=>items.includes(name)?items.filter(x=>x!==name):[...items,name];
export function useCollectionSync({state,token,onToken,onApply,onCatalog,onPreference,disabled,onBusy,canStart}){
 const [busy,B]=useState(false),[error,E]=useState(''),[message,M]=useState(''),[verified,V]=useState(null);
 const [diagnostics,SD]=useState(null),[report,SR]=useState(null);
 const lock=useRef(false);
 const info=state?.collectionSync||{},collections=info.collections||[],selected=selectedCollectionNames(info);
 const visible=visibleCollectionNames(collections,info.visibleCollections,selected);
 const summary=collectionReport(info,report);
 function begin(){if(lock.current||disabled||!canStart())return false;lock.current=true;B(true);onBusy(true);E('');return true}
 function end(){lock.current=false;B(false);onBusy(false)}
 function editToken(value){V(false);E('');M('');onToken(value)}
 async function run(action){
  if(!token.trim()||!begin())return;
  SD(null);SR(null);M(action==='status'?'Checking your connection…':'Checking Google Drive…');
  try{
   let payload;
   if(action==='status'){
    try{payload=await request(token.trim(),'/status')}
    catch(e){
     if(e.status!==409)throw e;
     const current=(await request(token.trim(),'/job')).job;
     if(current?.status==='running'){
      SD(current.diagnostics||null);V(true);M('Synchronization is still running on the server. Check status again later.');return;
     }
     payload=await request(token.trim(),'/status');
    }
   }else{
    const options=action==='discover'?{method:'POST'}:{method:'POST',body:JSON.stringify({collections:selected,knownUrls:knownUrls(state)})};
    const {job}=await request(token.trim(),action==='discover'?'/discover':'/refresh',options);
    SD(job.diagnostics||null);
    for(let i=0;i<120;i++){
     await sleep(2500);const current=(await request(token.trim(),'/job')).job;
     if(!current||current.id!==job.id)throw Error('Refresh status unavailable. Check status to recover your saved inventory.');
     SD(current.diagnostics||null);
     if(current.status==='running')continue;
     if(!current.result)throw Error(current.error||'Refresh failed');
     payload=current.result;
     if(current.status==='needs_attention'&&action==='refresh')E('Some classifications need review.');
     break;
    }
    if(!payload){M('The server may still be processing. Check status instead of starting another sync.');return}
   }
   V(true);
   if(action==='discover'){
    await onCatalog(payload);
    SR({kind:'discover',...payload.summary});
    const incomplete=payload.summary?.exports?.incomplete||0;
    M(payload.collections.length+' collections found · no AI used'+(incomplete?' · '+incomplete+' incomplete':''));
   }else{
    const count=await onApply(payload);
    if(action==='refresh')SR({kind:'refresh',...payload.summary,added:count,delivered:payload.reels?.length||0,reserved:payload.aiAttemptsReservedToday});
    M(count+' adventure'+(count===1?'':'s')+' added'+(action==='refresh'?' · '+(payload.summary?.selectedQueue?.queued??payload.summary?.queue?.queued??0)+' queued':''));
   }
  }catch(e){if(e.status===401)V(false);E(e.message||'Unable to connect');M('')}
  finally{end()}
 }
 async function savePreference(kind,names){
  if(!begin())return false;
  try{await onPreference(kind,names);return true}
  catch(e){E(e.message||'Could not save preferences');return false}
  finally{end()}
 }
 return {info,collections,selected,visible,summary,token,editToken,run,savePreference,busy,disabled:disabled||busy,error,message,diagnostics,report,connected:!!token.trim()&&(verified??!!info.lastSuccessfulSync)};
}
export function SyncButton({title,onPress,disabled=false,secondary=false,testID}){
 return <Pressable testID={testID} accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[styles.button,secondary&&styles.secondary,disabled&&{opacity:.45}]}><Text style={[styles.buttonText,secondary&&{color:ink}]}>{title}</Text></Pressable>
}
export function CollectionSyncCard({sync,onOpen}){
 const {connected,info,summary,selected,token,busy,disabled,error,message,diagnostics}=sync;
 const progress=diagnostics?.progress;
 return <View style={styles.card}>
  <View style={styles.row}><Ionicons name="cloud-download-outline" size={22} color={ink}/><Text style={styles.heading}>Instagram collections</Text></View>
  <View style={styles.row}><View style={{width:7,height:7,borderRadius:4,backgroundColor:connected?'#679870':'#B9BDB1'}}/><Text style={styles.muted}>{connected?'Connected':token.trim()?'Connection not verified':'Not connected'}</Text></View>
  {!!info.lastSuccessfulSync&&<Text style={styles.muted}>Last synced {new Date(info.lastSuccessfulSync).toLocaleString()}</Text>}
  {summary.queued!=null&&<View><Text style={styles.big}>{summary.queued}</Text><Text style={styles.muted}>Reels awaiting classification</Text></View>}
  {!!selected.length&&<Text numberOfLines={2} style={styles.muted}>{selected.length} selected {selected.length===1?'list':'lists'} · {selected.join(', ')}</Text>}
  <SyncButton title={busy?'Synchronizing…':!token.trim()?'Connect Instagram':!selected.length?'Choose lists to sync':'Sync now'} disabled={disabled} onPress={()=>!token.trim()?onOpen('connection'):!selected.length?onOpen('lists'):sync.run('refresh')} testID="collection-sync-now"/>
  {!!token.trim()&&<SyncButton title="Check sync status" secondary disabled={disabled} onPress={()=>sync.run('status')}/>}
  {busy&&<ActivityIndicator color={ink}/>}
  {!!message&&<Text accessibilityLiveRegion="polite" style={styles.muted}>{message}</Text>}
  {!!progress&&<Text style={styles.muted}>{progress.completed} classified · {progress.attempted} attempts</Text>}
  {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
  <Pressable accessibilityRole="button" onPress={()=>onOpen('diagnostics')} style={{paddingVertical:7,alignItems:'center'}}><Text style={{color:ink,fontWeight:'600'}}>View sync details ›</Text></Pressable>
 </View>
}
export function CollectionConnection({sync}){
 return <View style={{gap:12}}>
  <View style={styles.detail}><View style={styles.row}><Ionicons name="cloud-outline" color={ink} size={22}/><Text style={styles.heading}>{sync.connected?'Google Drive connected':'Connect Google Drive inventory'}</Text></View><Text style={styles.muted}>SideBloom reads the Instagram exports available to your authorized backend.</Text></View>
  <SyncButton title="Check connection" onPress={()=>sync.run('status')} disabled={sync.disabled||!sync.token.trim()}/>
  <SyncButton title="Update collection list" secondary onPress={()=>sync.run('discover')} disabled={sync.disabled||!sync.token.trim()}/>
  {!sync.token.trim()&&<Text style={styles.muted}>Enter your private beta token in Beta access first.</Text>}
 </View>
}
export function CollectionToken({sync}){
 return <View style={{gap:12}}><Text style={styles.muted}>Your private beta token authorizes SideBloom to access your saved inventory. It is saved securely after a successful connection.</Text>
 <View style={styles.detail}><Text style={styles.heading}>Private beta token</Text><TextInput testID="private-beta-token" value={sync.token} onChangeText={sync.editToken} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Enter beta token" editable={!sync.disabled} style={styles.input}/></View>
 <SyncButton title="Save and check connection" disabled={sync.disabled||!sync.token.trim()} onPress={()=>sync.run('status')}/></View>
}
export function CollectionPicker({sync,kind,onSaved}){
 const isVisibility=kind==='visibility';
 const [draft,D]=useState(()=>isVisibility?sync.visible:sync.selected),[query,Q]=useState(''),[all,A]=useState(false);
 const data=collectionPickerRows(sync.collections,{visible:sync.visible,selected:[...sync.selected,...draft],query,showAll:all,kind});
 return <View style={{flex:1,gap:10}}>
  <Text style={styles.muted}>{isVisibility?'Choose which lists appear in the list picker. Hiding a list does not change what syncs or delete adventures.':'Choose which collections SideBloom will import. Preferences take effect on your next sync.'}</Text>
  <TextInput value={query} onChangeText={Q} placeholder="Search collections" accessibilityLabel="Search collection names" autoCorrect={false} style={styles.input}/>
  {!isVisibility&&<Pressable accessibilityRole="button" onPress={()=>A(v=>!v)}><Text style={{color:ink,fontWeight:'600',paddingVertical:6}}>{all?'Show preferred lists':'Show all collections'}</Text></Pressable>}
  <Text style={styles.muted}>{draft.length} {isVisibility?'visible':'selected'} · {sync.collections.length} available</Text>
  <FlatList style={{flex:1}} data={data} keyExtractor={c=>c.name} extraData={draft} keyboardShouldPersistTaps="handled" renderItem={({item:c})=><Pressable accessibilityRole="checkbox" accessibilityState={{checked:draft.includes(c.name),disabled:sync.disabled}} disabled={sync.disabled} onPress={()=>D(v=>toggle(v,c.name))} style={[styles.row,{paddingVertical:12,borderBottomWidth:1,borderBottomColor:'#E2DBCE'}]}><Ionicons name={draft.includes(c.name)?'checkbox':'square-outline'} size={22} color={ink}/><Text style={{flex:1,color:ink}}>{c.name}</Text><Text style={styles.muted}>{c.reels}</Text></Pressable>} ListEmptyComponent={<Text style={styles.muted}>No matching collections. Update the collection list if needed.</Text>}/>
  <SyncButton testID="collection-save-preferences" title="Save preferences" disabled={sync.disabled||(!isVisibility&&!draft.length)} onPress={async()=>{if(await sync.savePreference(kind,draft))onSaved()}}/>
 </View>
}
export function CollectionAI({sync}){
 const {summary}=sync;return <View style={styles.detail}>
  <Text style={styles.muted}>Last reported daily allowance</Text><Text style={styles.big}>{summary.dailyLimit==null?'Not reported':summary.dailyLimit+' reels / day'}</Text>
  <Text style={styles.muted}>The server manages your allowance. A temporary bulk allowance may differ from the regular daily limit.</Text>
  {[['Queued in selected lists',summary.queued],['Needs more evidence',summary.needsReview],['Attempts reserved at last check',summary.reserved]].map(([label,value])=><View key={label} style={styles.row}><Text style={[styles.muted,{flex:1}]}>{label}</Text><Text style={styles.heading}>{value??'—'}</Text></View>)}
 </View>
}
export function CollectionDiagnostics({sync}){
 const {diagnostics,report,summary,info}=sync;
 const value=report||summary.summary;
 return <View style={{gap:12}}>
  <View style={styles.detail}><Text style={styles.heading}>Synchronization report</Text>
   {!!info.lastSuccessfulSync&&<Text style={styles.muted}>Last successful sync: {new Date(info.lastSuccessfulSync).toLocaleString()}</Text>}
   {diagnostics?Object.entries({authentication:'Beta authentication',storage:'Database storage',configuration:'Sync configuration',export:'Instagram export Drive',selection:'Collection selection',checkpoint:'Cloud backup',classification:'AI classification',delivery:'Inventory delivery'}).map(([key,label])=>{
    const failed=diagnostics.issue?.stage===key,done=diagnostics.completed?.includes(key),active=diagnostics.stage===key&&!failed&&!done;
    return <View key={key} style={styles.row}><Ionicons name={failed?'close-circle':done?'checkmark-circle':active?'time-outline':'ellipse-outline'} size={18} color={failed?red:done?ink:muted}/><Text style={[styles.muted,{flex:1}]}>{label}</Text><Text style={styles.muted}>{failed?'Failed':done?'Finished':active?'Running':'Not run'}</Text></View>
   }):<Text style={styles.muted}>Detailed stage information appears after a sync or status check.</Text>}
   {!!diagnostics?.issue&&<Text style={styles.error}>{diagnostics.issue.message} ({diagnostics.issue.code})</Text>}
   {!!diagnostics?.progress&&<Text style={styles.muted}>{diagnostics.progress.completed} classified · {diagnostics.progress.attempted} attempts</Text>}
  </View>
  {!!value&&<View style={styles.detail}><Text style={styles.heading}>Refresh details</Text>
   <Text style={styles.muted}>Exports discovered: {value.exports?.discovered??0} · New: {value.exports?.newlyProcessed??0} · Incomplete: {value.exports?.incomplete??0}</Text>
   {value.kind!=='discover'?<>
    <Text style={styles.muted}>Selected reels: {value.refresh?.selected??0} · Already classified: {value.refresh?.alreadyClassified??0}</Text>
    {value.added!=null&&<Text style={styles.heading}>Adventures added: {value.added}</Text>}
    <Text style={styles.muted}>Newly queued: {value.refresh?.newJobs??0} · Queued in selected lists: {value.selectedQueue?.queued??value.queue?.queued??0} · Needs evidence: {value.refresh?.needsReview??0}</Text>
    <Text style={styles.muted}>AI attempts: {value.ai?.attempted??0} · Completed: {value.ai?.completed??0} · Failed: {value.ai?.failed??0}</Text>
    {!!value.usage&&<Text style={styles.muted}>Recorded AI usage: {value.usage.inputTokens} input / {value.usage.outputTokens} output tokens · {value.usage.estimatedUsd==null?'USD cost not available':'Estimated '+value.usage.estimatedUsd.toFixed(4)+' USD'}</Text>}
    <Text style={styles.muted}>Daily AI allowance: {summary.reserved??'—'} / {value.dailyLimit??'—'}</Text>
   </>:<Text style={styles.muted}>Catalog only · No AI used</Text>}
  </View>}
 </View>
}
const styles=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',gap:8},card:{backgroundColor:'#F2F5EE',borderRadius:16,padding:14,gap:9,borderWidth:1,borderColor:'#DEE5D9'},detail:{backgroundColor:'#FFFDF8',borderRadius:13,borderColor:'#E2DBCE',borderWidth:1,padding:13,gap:10},heading:{fontSize:15,fontWeight:'600',color:ink},big:{fontSize:26,fontWeight:'500',color:ink},muted:{fontSize:12,color:muted,lineHeight:18},error:{color:red,fontSize:12,lineHeight:18},button:{backgroundColor:ink,minHeight:46,padding:12,borderRadius:10,alignItems:'center',justifyContent:'center'},buttonText:{color:'white',fontWeight:'600',fontSize:13},secondary:{backgroundColor:'transparent',borderWidth:1,borderColor:'#D5DFD0'},input:{backgroundColor:'#FFFDF8',borderRadius:10,padding:12,minHeight:46,borderWidth:1,borderColor:'#E2DBCE',color:ink}});
