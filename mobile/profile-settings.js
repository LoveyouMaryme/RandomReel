import React,{useEffect,useRef} from 'react';
import {View,Text,Pressable,ScrollView,Modal,Animated,Easing,StyleSheet,Image,KeyboardAvoidingView,Platform,AccessibilityInfo,useWindowDimensions,Switch} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {CollectionConnection,CollectionToken,CollectionPicker,CollectionAI,CollectionDiagnostics,SyncButton} from './collection-sync';
const ink='#405344',green='#315844',muted='#77796E',locked='#90948B',bg='#FAF7F2';
const titles={profile:'',settings:'Settings',imports:'Instagram & imports',connection:'Google Drive',token:'Beta access',lists:'Lists to sync',visible:'Visible collections',ai:'AI imports',diagnostics:'Sync report',feedback:'Sounds & haptics',advanced:'Advanced tools',sandbox:'Sandbox',photo:'Profile picture'};
export function ProfileAvatar({photo,onPress,disabled=false}){
 return <Pressable testID="open-profile-menu" accessibilityRole="button" accessibilityLabel="Open profile menu" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[styles.avatar,{width:38,height:38,borderRadius:19,opacity:disabled?.5:1}]}>
 {photo?<Image source={{uri:photo}} style={StyleSheet.absoluteFillObject} resizeMode="cover"/>:<Ionicons name="person-outline" color={green} size={21}/>}
 </Pressable>
}
function MenuItem({title,icon,subtitle,onPress,coming=false,disabled=false,testID}){
 const off=coming||disabled;
 return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={title+(coming?', coming soon':'')} accessibilityState={{disabled:off}} disabled={off} onPress={onPress} style={[styles.item,off&&styles.lockedItem]}>
  <Ionicons name={icon} size={21} color={off?locked:'#66816A'}/>
  <View style={{flex:1,gap:3}}><Text style={[styles.itemTitle,off&&{color:locked}]}>{title}</Text>{!!subtitle&&<Text style={[styles.small,off&&{color:locked}]}>{subtitle}</Text>}</View>
  {coming?<><Text style={styles.soon}>Soon</Text><Ionicons name="lock-closed-outline" size={13} color={locked}/></>:<Ionicons name="chevron-forward" size={16} color={off?locked:'#8B9B88'}/>}
 </Pressable>
}
function Group({title,children}){return <View style={{gap:8,marginBottom:18}}><Text style={styles.group}>{title}</Text><View style={styles.groupCard}>{children}</View></View>}
export default function ProfileDrawer({route,onNavigate,onBack,onClose,photo,onPhoto,onRemovePhoto,sync,mode,feedback,vibrate,onFeedback,onVibrate,onImport,onRestoreNames,onResetProgress,onSwitchMode,onDebug,onResetSandbox,gameBusy}){
 const page=route[route.length-1]||'profile',width=Math.min(useWindowDimensions().width*.90,430);
 const anim=useRef(new Animated.Value(0)).current,closing=useRef(false),reduceMotion=useRef(false),closeTimer=useRef(null);
 useEffect(()=>{
  let live=true;AccessibilityInfo.isReduceMotionEnabled().catch(()=>false).then(reduced=>{if(!live||closing.current)return;reduceMotion.current=reduced;if(reduced)anim.setValue(1);else Animated.timing(anim,{toValue:1,duration:300,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start()});
  return()=>{live=false;clearTimeout(closeTimer.current);anim.stopAnimation()};
 },[anim]);
 function close(){if(closing.current)return;closing.current=true;let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(closeTimer.current);onClose()};if(reduceMotion.current){finish();return;}closeTimer.current=setTimeout(finish,450);Animated.timing(anim,{toValue:0,duration:220,easing:Easing.in(Easing.cubic),useNativeDriver:true}).start(finish)}
 function back(){if(route.length>1)onBack();else close()}
 const picker=page==='lists'||page==='visible';
 const unavailable=mode!=='adventure';
 const item=(title,icon,target,subtitle,options={})=><MenuItem title={title} icon={icon} subtitle={subtitle} onPress={()=>onNavigate(target)} {...options}/>;
 let body;
 if(page==='profile')body=<>
  <View style={styles.identity}><Pressable testID="profile-edit-photo" accessibilityRole="button" accessibilityLabel="Change profile picture" accessibilityState={{disabled:gameBusy}} disabled={gameBusy} onPress={()=>onNavigate('photo')} style={{position:'relative',marginBottom:3}}><View style={[styles.avatar,{width:72,height:72,borderRadius:36}]}>{photo?<Image source={{uri:photo}} style={StyleSheet.absoluteFillObject}/>:<Ionicons name="person-outline" size={38} color="#6E8968"/>}</View><View style={styles.editPhoto}><Ionicons name="camera-outline" size={15} color="#FFFDF8"/></View></Pressable><Text style={styles.title}>Your profile</Text><Text style={styles.small}>SideBloom explorer</Text><Text style={styles.beta}>Private beta</Text></View>
  <Group title="Your space">{item('My profile','person-outline',null,'Personal information',{coming:true})}{item('My rewards','gift-outline',null,'Little gifts for your growth',{coming:true})}{item('Friends','people-outline',null,'Grow together',{coming:true,testID:'profile-friends-locked'})}{item('My activity','stats-chart-outline',null,'Your personal journey',{coming:true})}</Group>
  <Group title="Support">{item('Help & feedback','help-circle-outline',null,undefined,{coming:true})}</Group>
  <Text style={styles.small}>Locked features are coming in future updates.</Text>
 </>;
 else if(page==='photo')body=<>
  <View style={styles.identity}><View style={[styles.avatar,{width:108,height:108,borderRadius:54}]}>{photo?<Image source={{uri:photo}} style={StyleSheet.absoluteFillObject} resizeMode="cover"/>:<Ionicons name="person-outline" size={46} color="#6E8968"/>}</View><Text style={styles.small}>Your photo appears in the header and on your Character page.</Text></View>
  <Group title="Change picture">
   <MenuItem title="Take a photo" icon="camera-outline" disabled={gameBusy} onPress={()=>onPhoto(true)}/>
   <MenuItem title="Choose from gallery" icon="images-outline" disabled={gameBusy} onPress={()=>onPhoto(false)}/>
   <MenuItem title="Remove photo" icon="trash-outline" disabled={gameBusy||!photo} onPress={onRemovePhoto}/>
  </Group>
 </>;
 else if(page==='settings')body=<>
  <Group title="Account & connections">{item('Account','person-outline',null,'Manage your personal information',{coming:true})}{item('Instagram & imports','cloud-download-outline','imports',unavailable?'Available in Adventure mode':(sync.connected?'Connected':'Not connected')+' · '+sync.selected.length+' selected collections',{disabled:unavailable,testID:'settings-instagram-imports'})}</Group>
  <Group title="Make it yours">{item('Notifications','notifications-outline',null,undefined,{coming:true})}{item('Sounds & haptics','volume-medium-outline','feedback','Sound and vibration for this session')}{item('Appearance','color-palette-outline',null,undefined,{coming:true})}</Group>
  <Group title="More">{item('Privacy & data','shield-checkmark-outline',null,undefined,{coming:true})}{item('Subscription','sparkles-outline',null,undefined,{coming:true})}{item('Advanced diagnostics','pulse-outline','diagnostics','Synchronization report',{disabled:unavailable})}{item('Advanced tools','construct-outline','advanced','Inventory import and name recovery',{testID:'settings-advanced-tools'})}</Group>
  <Group title="Testing">{item('Sandbox','flask-outline','sandbox',mode==='sandbox'?'Active · Separate test save':'Experiment without affecting your progress',{testID:'settings-sandbox'})}</Group>
 </>;
 else if(page==='imports')body=<>
  <View style={styles.status}><View style={styles.row}><View style={{width:7,height:7,borderRadius:4,backgroundColor:sync.connected?'#679870':'#B9BDB1'}}/><Text style={styles.itemTitle}>{sync.connected?'Connected to Google Drive':'Connection not verified'}</Text></View><Text style={styles.small}>{sync.info.lastSuccessfulSync?'Last synced '+new Date(sync.info.lastSuccessfulSync).toLocaleString():'Not yet synchronized'}</Text></View>
  <View style={{flexDirection:'row',alignItems:'center',gap:8}}><View style={{flex:1}}><SyncButton title={sync.busy?'Synchronizing…':'Sync now'} testID="settings-sync-now" disabled={sync.disabled||!sync.token.trim()||!sync.selected.length} onPress={()=>sync.run('refresh')}/></View><SyncButton title="Check status" secondary disabled={sync.disabled||!sync.token.trim()} onPress={()=>sync.run('status')}/></View>
  <Group title="Connection">{item('Google Drive','cloud-outline','connection',sync.connected?'Connected':'Check connection')}{item('Beta access','key-outline','token',sync.token.trim()?'Private token entered':'Enter private token')}</Group>
  <Group title="Sync preferences">{item('Lists to sync','checkbox-outline','lists',sync.selected.length+' collections selected',{testID:'settings-lists-to-sync'})}{item('Visible collections','eye-outline','visible','Showing '+sync.visible.length+' of '+sync.collections.length,{testID:'settings-visible-collections'})}<MenuItem title="Update collection list" icon="refresh-outline" subtitle="Discover new Instagram lists" disabled={sync.disabled||!sync.token.trim()} onPress={()=>sync.run('discover')}/>{item('Nightly sync','time-outline',null,'10 PM · Montréal',{coming:true})}</Group>
  <Group title="Classification">{item('AI imports','sparkles-outline','ai',sync.summary.queued==null?'Classification allowance':sync.summary.queued+' queued')}{item('Sync report','pulse-outline','diagnostics','Latest synchronization details')}</Group>
 </>;
 else if(page==='connection')body=<><CollectionConnection sync={sync}/>{!sync.token.trim()&&<SyncButton title="Enter beta token" onPress={()=>onNavigate('token')}/>}</>;
 else if(page==='token')body=<CollectionToken sync={sync}/>;
 else if(page==='lists'||page==='visible')body=<CollectionPicker key={page} sync={sync} kind={page==='lists'?'selection':'visibility'} onSaved={onBack}/>;
 else if(page==='ai')body=<CollectionAI sync={sync}/>;
 else if(page==='diagnostics')body=<CollectionDiagnostics sync={sync}/>;
 else if(page==='feedback')body=<View style={styles.groupCard}>{[['Sounds',feedback,onFeedback],['Haptics',vibrate,onVibrate]].map(([label,value,change])=><View style={styles.item} key={label}><Text style={[styles.itemTitle,{flex:1}]}>{label}</Text><Switch accessibilityLabel={label} value={value} onValueChange={change} trackColor={{true:'#759376',false:'#D8DCD2'}}/></View>)}<Text style={[styles.small,{padding:12}]}>These are the existing session sound and vibration preferences.</Text></View>;
 else if(page==='sandbox')body=<>
  <View style={styles.status}><View style={styles.row}><Ionicons name="flask-outline" size={23} color={green}/><Text style={styles.itemTitle}>{mode==='sandbox'?'Sandbox is active':'Adventure mode is active'}</Text></View><Text style={styles.small}>Sandbox is a separate local test save. Experiment freely without affecting your real adventure progress.</Text></View>
  <SyncButton testID="sandbox-switch-mode" title={mode==='sandbox'?'Return to adventure':'Enter sandbox'} disabled={gameBusy} onPress={()=>onSwitchMode(mode==='sandbox'?'adventure':'sandbox')}/>
  {mode==='sandbox'&&<Group title="Test controls">
   <MenuItem title="Grant 1,000 XP" icon="sparkles-outline" disabled={gameBusy} onPress={()=>onDebug('xp')}/>
   <MenuItem title="Refill refusals" icon="diamond-outline" disabled={gameBusy} onPress={()=>onDebug('refill')}/>
   <MenuItem title="Clear cooldowns" icon="time-outline" disabled={gameBusy} onPress={()=>onDebug('cooldowns')}/>
   <MenuItem title="Simulate first active quest completion" icon="checkmark-circle-outline" disabled={gameBusy} onPress={()=>onDebug('complete')}/>
   <MenuItem title="Reset sandbox from adventure" icon="refresh-outline" subtitle="Replaces only the test save" disabled={gameBusy} onPress={onResetSandbox}/>
  </Group>}
 </>;
 else if(page==='advanced')body=<><Text style={styles.small}>Local inventory tools are for recovery and testing. Importing a SQLite database replaces the current {mode} save.</Text><SyncButton title="Import SQLite inventory" secondary disabled={gameBusy||sync.busy} onPress={onImport}/><Group title="Name recovery"><MenuItem title="Restore skill and job names" icon="refresh-outline" subtitle="Recover names from an inventory database without replacing your progress" testID="settings-restore-names" disabled={gameBusy||sync.busy} onPress={onRestoreNames}/></Group><Group title="Progress"><MenuItem title="Reset progress" icon="refresh-circle-outline" subtitle="Start over while keeping imported reels and your connection" testID="settings-reset-progress" disabled={gameBusy||sync.busy} onPress={onResetProgress}/></Group></>;
 return <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={back} supportedOrientations={['portrait','landscape']}>
  <SafeAreaProvider style={{flex:1}}>
  <View style={styles.overlay}>
   <Animated.View style={[StyleSheet.absoluteFillObject,{backgroundColor:'#25382B',opacity:anim.interpolate({inputRange:[0,1],outputRange:[0,.40]})}]}><Pressable accessibilityRole="button" accessibilityLabel="Close profile drawer" style={{flex:1}} onPress={close}/></Animated.View>
   <Animated.View accessibilityViewIsModal style={[styles.drawer,{width,transform:[{translateX:anim.interpolate({inputRange:[0,1],outputRange:[width+10,0]})}]}]}>
    <SafeAreaView style={{flex:1}} edges={['top','bottom','left','right']}><KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1}}>
     <View style={styles.header}>{route.length>1&&<Pressable testID="profile-back" accessibilityRole="button" accessibilityLabel="Back in settings" onPress={back} style={styles.iconButton}><Ionicons name="arrow-back" size={23} color={green}/></Pressable>}<Text style={[styles.title,{flex:1}]}>{titles[page]}</Text><Pressable testID="profile-close" accessibilityRole="button" accessibilityLabel="Close profile menu" onPress={close} style={styles.iconButton}><Ionicons name="close" size={24} color={green}/></Pressable></View>
     {picker?<View style={{flex:1,padding:15}}>{body}</View>:<ScrollView key={page} style={{flex:1}} contentContainerStyle={{paddingHorizontal:16,paddingTop:8,paddingBottom:18,gap:8}} keyboardShouldPersistTaps="handled">{body}</ScrollView>}
     {['imports','connection','token','lists','visible','ai','diagnostics'].includes(page)&&!!(sync.error||sync.message)&&<Text accessibilityLiveRegion="polite" style={[styles.small,{paddingHorizontal:16,paddingBottom:8,color:sync.error?'#A34338':muted}]}>{sync.error||sync.message}</Text>}
     {!picker&&<View style={styles.footer}>{page==='profile'?<><MenuItem title="Settings" icon="settings-outline" testID="profile-settings" onPress={()=>onNavigate('settings')}/><Text style={[styles.small,{textAlign:'center',fontSize:10}]}>SideBloom · Private beta</Text></>:<SyncButton title="Done" onPress={close}/>}</View>}
    </KeyboardAvoidingView></SafeAreaView>
   </Animated.View>
  </View>
  </SafeAreaProvider>
 </Modal>
}
const styles=StyleSheet.create({overlay:{flex:1,alignItems:'flex-end'},drawer:{height:'100%',backgroundColor:bg,borderTopLeftRadius:22,borderBottomLeftRadius:22,overflow:'hidden',elevation:10,shadowColor:'#25382B',shadowOpacity:.2,shadowRadius:15},row:{flexDirection:'row',alignItems:'center',gap:8},avatar:{backgroundColor:'#E8EDDF',borderColor:'#D5DECE',borderWidth:1,alignItems:'center',justifyContent:'center',overflow:'hidden'},header:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:15,paddingTop:12,paddingBottom:10},title:{fontSize:21,fontWeight:'600',color:ink},iconButton:{width:40,height:40,alignItems:'center',justifyContent:'center'},editPhoto:{position:'absolute',right:-3,bottom:-2,width:26,height:26,borderRadius:13,backgroundColor:green,borderColor:bg,borderWidth:2,alignItems:'center',justifyContent:'center'},identity:{alignItems:'center',gap:7,paddingTop:5,paddingBottom:18},beta:{fontSize:11,color:'#6F846D',backgroundColor:'#E8EDDF',borderRadius:15,paddingHorizontal:10,paddingVertical:5},group:{fontSize:11,letterSpacing:1.1,textTransform:'uppercase',color:'#7E897B',fontWeight:'600'},groupCard:{borderRadius:13,borderWidth:1,borderColor:'#E2E5DC',backgroundColor:'#FFFDF8',overflow:'hidden'},item:{minHeight:55,paddingHorizontal:12,paddingVertical:12,flexDirection:'row',alignItems:'center',gap:10,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:'#E5E8DE'},lockedItem:{backgroundColor:'#F2F2ED'},itemTitle:{fontSize:14,fontWeight:'600',color:ink},small:{fontSize:12,lineHeight:18,color:muted},soon:{fontSize:10,color:'#81877C',backgroundColor:'#E9EBE5',paddingHorizontal:5,paddingVertical:3,borderRadius:4},footer:{backgroundColor:'#F1F2E9',borderTopWidth:1,borderTopColor:'#E0E5D8',paddingHorizontal:15,paddingTop:9,paddingBottom:14,gap:6},status:{backgroundColor:'#EEF2E9',borderColor:'#DCE4D8',borderWidth:1,borderRadius:13,padding:13,gap:7}});
