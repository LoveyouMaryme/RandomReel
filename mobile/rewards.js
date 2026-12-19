import {treasureTransition,treasureStatus} from './treasure-core.mjs';
import {TreasureProgress} from './treasure-page';
import React,{useEffect,useRef,useState} from 'react';
import {Animated,View,Text,Pressable,Modal,Easing,AccessibilityInfo,ScrollView,useWindowDimensions,SafeAreaView,Platform,StatusBar} from 'react-native';
import Svg,{Defs,LinearGradient,Stop,Path,Circle,Rect} from 'react-native-svg';
import {Ionicons} from '@expo/vector-icons';
import {labelIcon} from './taxonomy-labels.mjs';
import GoldParticles from './gold-particles';
import {level} from './engine';
import {hobbyLevel, characterXP, adventureCapacity} from './progression-core.mjs';
import {xpSoundPlan,XP_SOUND_TIMING} from './reward-sound-core.mjs';
import {iconPalette,rewardProgress,xpSegments,attributeRows,rewardPresentation,recordedExplorationBonus,refusalWallet,REFUSAL_ANIMATION} from './reward-core.mjs';
const gold='#DCC180',cream='#F6EBD3',ink='#193D2D',accent='#B49458',earnedGold='#EBD18B';
function Emblem({job,title}){if(job&&!/bak|cook|chef|pastry|food/i.test(title||''))return <View style={{width:115,height:115,alignItems:'center',justifyContent:'center',borderRadius:58,backgroundColor:'#DCC18022',borderWidth:2,borderColor:'#DCC180'}}><Ionicons name={labelIcon(title||'','job')} size={72} color='#DCC180'/></View>;return <Svg width={115} height={115} viewBox="0 0 120 120"><Defs><LinearGradient id="gold" x1="0" y1="0" x2=".7" y2="1"><Stop offset="0" stopColor="#FFF0B5"/><Stop offset="1" stopColor="#C2A15C"/></LinearGradient></Defs>{job?<><Path d="M29 65C3 65 7 27 30 30C32 5 87 5 90 30C113 27 117 65 91 65L88 96H32Z" fill="url(#gold)" stroke="#F5DEA0" strokeWidth={2}/><Path d="M32 84H88M44 61L47 76M60 59V76M76 61L73 76" stroke="#FFF0B5" strokeWidth={3}/></>:<><Path d="M17 34L40 56 60 20 80 56 103 34 91 91H29Z" fill="url(#gold)" stroke="#F5DEA0" strokeWidth={2}/>{[[17,34],[60,20],[103,34]].map(([x,y])=><Circle key={x} cx={x} cy={y} r={4.5} fill="#F6E1A4"/>)}<Rect x={29} y={96} width={62} height={7} rx={3.5} fill="#F6E1A4"/><Path d="M60 54L70 67 60 80 50 67Z" fill="#FFF0B5"/></>}</Svg>}

function Bar({progress,height,moving}){return <View style={{height,backgroundColor:'#E2DBCE',borderRadius:8,overflow:'hidden',flexDirection:'row'}}><View style={{height,backgroundColor:accent,width:(progress.existing*100)+'%'}}/><View style={{height,backgroundColor:earnedGold,width:(progress.earned*100)+'%'}}>{moving&&progress.earned>0&&<View style={{position:'absolute',right:0,top:0,bottom:0,width:Math.min(6,height),backgroundColor:'#FFF6D2',borderRadius:3}}/>}</View></View>}
function Counter({row,active,overall,onSound,onDone}){
 const [display,D]=useState({value:row.from,l:(overall?level:hobbyLevel)(row.from)}),[moving,M]=useState(false);
 useEffect(()=>{
  if(!active)return;
  let live=true,animation,listener,timer,release;
  const driver=new Animated.Value(0);
  async function run(){
   const reduced=await AccessibilityInfo.isReduceMotionEnabled().catch(()=>false);
   if(!live)return;
   const segments=xpSegments(row.from,row.to,overall?'character':'hobby'),plan=xpSoundPlan(overall,segments.length);
   if(!reduced){await onSound?.(plan.fill);if(!live)return;M(true)}
   for(let i=0;i<segments.length;i++){
    if(!live)return;
    const segment=segments[i];
    D({value:segment.from,l:segment.l});driver.setValue(0);
    listener=driver.addListener(({value})=>{if(live)D({value:Math.round(segment.from+(segment.to-segment.from)*value),l:segment.l})});
    animation=Animated.timing(driver,{toValue:1,duration:reduced?0:plan.segments[i],easing:Easing.out(Easing.quad),useNativeDriver:false});
    await new Promise(resolve=>animation.start(resolve));
    if(listener!=null){driver.removeListener(listener);listener=null}
   }
   if(!live)return;
   D({value:row.to,l:(overall?level:hobbyLevel)(row.to)});M(false);
   // Let the final visual state paint, then play just one resolution.
   await new Promise(resolve=>{release=resolve;timer=setTimeout(resolve,0)});
   if(!live)return;
   await onSound?.(plan.finish);
   if(!live)return;
   await new Promise(resolve=>{release=resolve;timer=setTimeout(resolve,XP_SOUND_TIMING.finishMs)});
   if(live)onDone();
  }
  run();
  return()=>{live=false;animation?.stop();clearTimeout(timer);release?.();if(listener!=null){driver.removeListener(listener);listener=null}};
 },[active]);
 const p=iconPalette(row.key),progress=rewardProgress(row.from,display.value,display.l,overall?'character':'hobby'),counterStyle={color:moving?ink:'#77796E',fontWeight:moving?'600':'400',fontSize:11,fontVariant:['tabular-nums']};
 return overall?<View testID="reward-overall-progress" style={{gap:4,width:'100%'}}><View style={{flexDirection:'row',gap:12,alignItems:'center'}}><Text style={{color:ink,fontWeight:'500'}}>Lv. {display.l}</Text><View style={{flex:1}}><Bar progress={progress} height={12} moving={moving}/></View></View><Text style={{...counterStyle,textAlign:'right'}}>{progress.current} / {progress.required} XP</Text></View>:<View style={{flexDirection:'row',gap:11,alignItems:'center',paddingVertical:8}}><View style={{width:36,height:36,borderRadius:18,backgroundColor:p[0],alignItems:'center',justifyContent:'center'}}><Ionicons name={p[3]} size={21} color={p[1]}/></View><View style={{flex:1,gap:5}}><Text style={{fontSize:13,color:'#465744'}}>{p[2]} · Lv. {display.l}</Text><Bar progress={progress} height={4} moving={moving}/><Text style={counterStyle}>{progress.current} / {progress.required} XP</Text></View><Text style={{fontSize:13,color:accent}}>+{row.to-row.from}</Text></View>
}
function RefusalWallet({wallet}){
 const scale=useRef(new Animated.Value(1)).current,fill=useRef(new Animated.Value(0)).current,stars=useRef([new Animated.Value(0),new Animated.Value(0),new Animated.Value(0)]).current;
 const [lit,L]=useState(false),recovered=wallet.recovered;
 useEffect(()=>{
  if(recovered==null)return;
  let live=true,arrival,loops=[];
  const cfg=REFUSAL_ANIMATION;
  const timing=(value,toValue,duration)=>Animated.timing(value,{toValue,duration,easing:Easing.inOut(Easing.quad),useNativeDriver:true,isInteraction:false});
  AccessibilityInfo.isReduceMotionEnabled().catch(()=>false).then(reduced=>{
   if(!live)return;
   if(reduced){fill.setValue(1);L(true);return}
   const filling=timing(fill,1,cfg.fillMs);
   arrival=Animated.parallel([filling,Animated.sequence([timing(scale,1.6,cfg.bounceUpMs),timing(scale,1,cfg.bounceDownMs)])]);
   arrival.start(({finished})=>{if(live&&finished)L(true)});
   loops=stars.map((star,i)=>{
    const shimmer=Animated.loop(timing(star,1,cfg.shimmerMs),{resetBeforeIteration:true});
    const staggered=Animated.sequence([Animated.delay(cfg.starDelays[i]),shimmer]);
    staggered.start();return {stop:()=>{staggered.stop();shimmer.stop()}};
   });
  });
  return()=>{live=false;arrival?.stop();loops.forEach(loop=>loop.stop());};
 },[recovered]);
 const starPositions=[{left:-7,top:-7,size:10},{right:-7,top:9,size:8},{right:-4,top:-9,size:8}];
 return <View accessible accessibilityLabel={(lit?'One refusal point recovered. ':'')+(recovered!=null&&!lit?wallet.filled-1:wallet.filled)+' of '+wallet.capacity+' refusal points available'} accessibilityLiveRegion="polite" testID={recovered==null?'reward-refusal-wallet-before':lit?'reward-refusal-wallet-restored':'reward-refusal-wallet-restoring'} style={{position:'absolute',top:12,right:14,flexDirection:'row',alignItems:'center',gap:5}}>
 {Array.from({length:wallet.capacity},(_,i)=>{const isNew=i===recovered;return <View key={i} style={{width:13,height:17,alignItems:'center',justifyContent:'center'}}>
 <Animated.View style={{width:13,height:17,transform:[{scale:isNew?scale:1}]}}>
 {isNew&&<Animated.View pointerEvents="none" style={{position:'absolute',top:0,left:0,width:13,height:17,transform:[{translateY:fill.interpolate({inputRange:[0,1],outputRange:[8.5,0]})},{scaleY:fill}]}}><Svg width={13} height={17} viewBox="0 0 16 20"><Path d="M8 1L15 10 8 19 1 10Z" fill={earnedGold}/></Svg></Animated.View>}
 <Svg width={13} height={17} viewBox="0 0 16 20"><Path d="M8 1L15 10 8 19 1 10Z" stroke={accent} strokeWidth={1.5} fill={!isNew&&i<wallet.filled?accent:'none'}/></Svg>
 </Animated.View>
 {isNew&&starPositions.map(({size,...position},j)=><Animated.View key={j} pointerEvents="none" style={{position:'absolute',...position,opacity:stars[j].interpolate({inputRange:[0,.2,.4,.6,1],outputRange:[0,1,.5,0,0]}),transform:[{scale:stars[j].interpolate({inputRange:[0,.2,.4,.6,1],outputRange:[.35,1.15,.75,.35,.35]})}]}}><Svg width={size} height={size} viewBox="0 0 12 12"><Path d="M6 0L7.5 4.5 12 6 7.5 7.5 6 12 4.5 7.5 0 6 4.5 4.5Z" fill={accent}/></Svg></Animated.View>)}
 </View>})}
 </View>
}
function Toast({item,onSound,onDone}){const motion=useRef(new Animated.Value(0)).current;useEffect(()=>{let live=true,anim,timer;AccessibilityInfo.isReduceMotionEnabled().catch(()=>false).then(reduced=>{if(!live)return;onSound?.(item.event==='level'||item.event==='mastery'?'reward-job-level':'reward-discovery');anim=Animated.timing(motion,{toValue:1,duration:reduced?0:350,useNativeDriver:true});anim.start(()=>{if(!live)return;timer=setTimeout(()=>{anim=Animated.timing(motion,{toValue:0,duration:reduced?0:350,useNativeDriver:true});anim.start(()=>{if(live)onDone()})},2200)})});return()=>{live=false;clearTimeout(timer);anim?.stop()}},[]);const p=iconPalette(item.attribute),title=item.kind==='job'?(item.event==='level'?'JOB LEVEL UP':'NEW JOB UNLOCKED'):(item.event==='mastery'?'SKILL MASTERY ACHIEVED':item.event==='level'?'SKILL LEVEL UP':'NEW SKILL DISCOVERED');return <SafeAreaView pointerEvents="box-none" style={{position:'absolute',top:0,left:14,right:14,zIndex:10}}><Animated.View testID="reward-notification" accessibilityLiveRegion="polite" style={{marginTop:Platform.OS==='android'?Math.max(22,(StatusBar.currentHeight||0)+12):12,elevation:12,backgroundColor:'#FAF7F2',borderColor:'#DBC99D',borderWidth:1,borderRadius:14,padding:12,flexDirection:'row',alignItems:'center',gap:12,opacity:motion,transform:[{translateY:motion.interpolate({inputRange:[0,1],outputRange:[-100,0]})}]}}><View style={{width:40,height:40,borderRadius:20,backgroundColor:p[0],alignItems:'center',justifyContent:'center'}}><Ionicons name={item.icon} size={24} color={p[1]}/></View><View style={{flex:1,gap:4}}><Text style={{fontSize:10,color:accent,letterSpacing:1}}>{title}</Text><Text style={{color:ink,fontWeight:'600'}}>{item.title}{item.event==='level'?' · Level '+item.level:''}</Text></View><Ionicons name="sparkles-outline" size={22} color={accent}/></Animated.View></SafeAreaView>}
export default function Rewards({reward,onClose,onSound}){const {before,after}=reward,quest=after.history[after.history.length-1],rows=attributeRows(before,after),exploration=recordedExplorationBonus(quest),{hobbies,notifications:milestones}=rewardPresentation(before,after,quest);const treasure=treasureTransition(before,after);const [current,C]=useState(0),[notice,N]=useState(0),[index,I]=useState(0),[ready,R]=useState(false);const motion=useRef(new Animated.Value(0)).current,fade=useRef(new Animated.Value(1)).current,advancing=useRef(false),nextTimer=useRef(null);const [transitioning,TR]=useState(false);useEffect(()=>()=>clearTimeout(nextTimer.current),[]);const steps=[{kind:'summary'}];for(let l=level(before.xp)+1;l<=level(after.xp);l++){steps.push({kind:'level',title:'Level '+l});const boundary=characterXP(l);if(adventureCapacity({...after,xp:boundary})>adventureCapacity({...after,xp:boundary-1}))steps.push({kind:'slot',title:adventureCapacity({...after,xp:boundary})+' quest slots'})}steps.push(...hobbies);if(treasure.coupons)steps.push({kind:'treasure'});const step=steps[index],major=step.kind==='level'||step.kind==='hobby',done=current>rows.length&&notice>=milestones.length;const {height}=useWindowDimensions();const wallet=refusalWallet(before,after,current>rows.length),hasRecovery=!!wallet;
useEffect(()=>{if(index===0)return;let live=true,animation;R(false);motion.setValue(0);AccessibilityInfo.isReduceMotionEnabled().catch(()=>false).then(async reduced=>{if(!live)return;await onSound?.(step.kind==='hobby'?'reward-hobby-level':step.kind==='level'?'reward-player-level':step.kind==='treasure'?'reward-discovery':'reward-slot');if(!live)return;animation=Animated.timing(motion,{toValue:1,duration:reduced?0:step.kind==='level'?1950:step.kind==='hobby'?1250:step.kind==='treasure'?1800:450,easing:Easing.out(Easing.cubic),useNativeDriver:true});animation.start(()=>{if(live)R(true)})});return()=>{live=false;animation?.stop()}},[index]);
useEffect(()=>{if(current===rows.length+1){if(hasRecovery)onSound?.('reward-refill');else if(treasure.milestones.some(m=>m===25||m===75))onSound?.('reward-discovery')}},[current]);
const enabled=!transitioning&&(index===0?done:ready);const next=()=>{if(!enabled||advancing.current)return;advancing.current=true;TR(true);onSound?.('reward-check');nextTimer.current=setTimeout(()=>{if(index===steps.length-1){Animated.timing(fade,{toValue:0,duration:350,useNativeDriver:true}).start(()=>onClose());}else{R(false);I(i=>i+1);advancing.current=false;TR(false)}},150)};const button=<Pressable testID="reward-continue" disabled={!enabled} accessibilityLabel="Continue rewards" onPress={next} style={{width:48,height:48,borderRadius:24,backgroundColor:gold,alignItems:'center',justifyContent:'center',marginTop:22,opacity:enabled?1:.4}}><Ionicons name="checkmark" size={28} color={ink}/></Pressable>;
return <Modal visible transparent animationType="none" onRequestClose={()=>{}}><Animated.View style={{flex:1,backgroundColor:'rgba(13,27,20,.89)',justifyContent:'center',padding:24,opacity:fade}}>{major?<View testID={step.kind==='hobby'?'reward-hobby-celebration':'reward-player-celebration'} style={{alignItems:'center'}}><GoldParticles key={index}/><Animated.View style={{marginBottom:38,shadowColor:'#DCC180',shadowOpacity:.8,shadowRadius:18,elevation:5,transform:[{perspective:500},{rotateY:motion.interpolate({inputRange:[0,.55,1],outputRange:['0deg','360deg','360deg']})},{scale:motion.interpolate({inputRange:[0,.55,.72,1],outputRange:[.4,1,1.65,1]})}]}}>{step.kind==='hobby'?<View style={{width:115,height:115,borderRadius:58,backgroundColor:iconPalette(step.attribute)[0],borderWidth:2,borderColor:gold,alignItems:'center',justifyContent:'center'}}><Ionicons name={step.icon} size={72} color={iconPalette(step.attribute)[1]}/></View>:<Emblem/>}</Animated.View><Text style={{color:gold,letterSpacing:5,fontSize:12}}>{step.kind==='hobby'?'HOBBY LEVEL UP':'LEVEL UP'}</Text><Text style={{fontFamily:'serif',fontSize:48,color:cream,textAlign:'center',marginVertical:26}}>{step.title}</Text>{step.kind==='hobby'&&<Text style={{fontFamily:'serif',fontSize:32,color:gold,marginBottom:24}}>Level {step.level}</Text>}<View style={{height:1,backgroundColor:gold,width:'85%',opacity:.6}}/><Text style={{fontFamily:'serif',fontSize:31,color:gold,marginTop:26}}>Good job!</Text><Text style={{color:'#C8CEBD',marginTop:12}}>{step.kind==='hobby'?"Look how your hobby has grown.":"Look how far you've come."}</Text>{button}</View>:step.kind==='treasure'?<View testID="reward-treasure-unlocked" style={{alignItems:'center',gap:20}}><GoldParticles key={index}/><Animated.View style={{transform:[{scale:motion.interpolate({inputRange:[0,.4,.7,1],outputRange:[.4,1.25,.9,1]})}]}}><Ionicons name="gift" size={110} color={gold}/></Animated.View><Animated.View style={{position:'absolute',top:15,right:30,opacity:motion.interpolate({inputRange:[0,.45,.8,1],outputRange:[0,0,1,0]}),transform:[{translateY:motion.interpolate({inputRange:[0,1],outputRange:[55,-50]})},{translateX:motion.interpolate({inputRange:[0,1],outputRange:[-90,25]})}]}}><Ionicons name="ticket" size={42} color={gold}/></Animated.View><Text style={{fontFamily:'serif',fontSize:34,color:cream,textAlign:'center'}}>Treasure unlocked!</Text><Text style={{fontSize:22,color:gold}}>+{treasure.coupons} {treasure.coupons===1?'coupon':'coupons'}</Text><Text style={{color:'#C8CEBD'}}>Ready whenever you choose your reward.</Text>{button}</View>:step.kind==='slot'?<View style={{backgroundColor:'#FAF7F2',borderRadius:20,padding:22,alignItems:'center',gap:12}}><Ionicons name="lock-open-outline" size={42} color={accent}/><Text style={{fontFamily:'serif',fontSize:27,color:ink}}>New quest slot!</Text><Text>{step.title}</Text>{button}</View>:<View testID="reward-summary" style={{backgroundColor:'#FAF7F2',padding:22,borderRadius:20,alignItems:'center',gap:16,paddingTop:hasRecovery?42:22}}>{wallet&&<RefusalWallet wallet={wallet}/>}<Ionicons name="sparkles-outline" size={42} color={accent}/><Text style={{fontFamily:'serif',fontSize:27,color:ink,textAlign:'center'}}>Adventure complete!</Text><View style={{alignItems:'center',gap:4}}><Text style={{fontSize:34,color:accent}}>+{after.xp-before.xp} XP</Text>{exploration>0&&<View testID="reward-exploration-bonus" style={{flexDirection:'row',alignItems:'center',gap:5}}><Ionicons name="leaf-outline" size={16} color="#66816A"/><Text style={{fontSize:13,color:'#465744',fontWeight:'600'}}>+{exploration} XP · Exploration bonus</Text></View>}</View><Counter row={{key:'overall',from:before.xp,to:after.xp}} overall active={current===0} onSound={onSound} onDone={()=>C(1)}/><View style={{height:1,width:'100%',backgroundColor:'#E2DBCE'}}/><ScrollView style={{width:'100%',maxHeight:Math.max(90,height-390-(exploration>0?24:0))}}>{rows.map((row,i)=><Counter key={row.key} row={row} active={current===i+1} onSound={onSound} onDone={()=>C(n=>n+1)}/>)}<View testID="reward-treasure-progress" style={{gap:5,borderTopWidth:1,borderTopColor:'#E2DBCE',paddingTop:12,marginTop:6}}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><Ionicons name="gift-outline" color={accent} size={19}/><Text style={{color:ink,fontWeight:'600'}}>Treasure progress</Text>{current>rows.length&&treasure.milestones.length>0&&<Text style={{color:accent,marginLeft:'auto'}}>{treasure.milestones.at(-1)}% reached</Text>}</View><TreasureProgress status={current>rows.length?treasure.status:treasureStatus(before)}/></View></ScrollView>{button}</View>}{index===0&&current>rows.length&&notice<milestones.length&&<Toast key={notice} item={milestones[notice]} onSound={onSound} onDone={()=>N(n=>n+1)}/>}</Animated.View></Modal>
}
