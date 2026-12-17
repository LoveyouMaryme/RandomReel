import React,{useEffect,useRef,useState} from 'react';
import {View,Text,Pressable,Modal,Animated,Easing,useWindowDimensions,ScrollView,Alert,TextInput} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import Svg,{Rect,Circle} from 'react-native-svg';
import {validDuration} from './adventure-reward-core.mjs';
import GoldParticles from './gold-particles';
import {ASSESSMENT_SLIDE_MS,OUTCOME_HOLD_MS,assessmentReady} from './assessment-core.mjs';

const colors={ink:'#383D35',sage:'#465744',white:'#FFFDF8',gold:'#B49458',sand:'#EAE2D8',line:'#E2DBCE'};
const groups={
 outcome:{values:['success','partial','failed'],bg:['#E0EBDD','#F3EACF','#F5E0DF'],fg:['#46754A','#A18745','#B65B53']},
 difficulty:{values:[1,2,3,4,5],bg:['#E0EBDD','#E0E9EE','#F3EACF','#F4E1D1','#F5E0DF'],fg:['#46754A','#52788B','#A18745','#B47B4D','#B65B53']},
 independence:{values:['assisted','guided','independent','advanced'],bg:['#F1E0E5','#E0E9EE','#E0EBDD','#E9E1F1'],fg:['#A36C80','#52788B','#46754A','#8971A5']}
};
const icons={success:'checkmark-circle-outline',failed:'close-circle-outline',assisted:'people-outline',guided:'compass-outline',independent:'person-outline',advanced:'ribbon-outline'};
const label=v=>typeof v==='number'?['Very Easy','Easy','Medium','Hard','Very Hard'][v-1]:v[0].toUpperCase()+v.slice(1);
function ChoiceIcon({v,color,large}){
 const size=large?34:28;
 if(typeof v==='number')return <Svg width={size} height={size} viewBox="0 0 24 24">{Array.from({length:5},(_,j)=><Rect key={j} x={1+j*4.6} y={20-(j+1)*3.6} width={3.2} height={(j+1)*3.6} rx={1} fill={color} opacity={j<v?1:.15}/>)}</Svg>;
 if(v==='partial')return <Svg width={size} height={size} viewBox="0 0 24 24"><Circle cx={12} cy={12} r={9} fill="none" stroke={color} strokeWidth={1.8} strokeDasharray="4 3"/></Svg>;
 return <Ionicons name={icons[v]} size={size} color={color}/>;
}
function Choices({group,value,onSelect,disabled}){
 const g=groups[group],large=group==='outcome';
 return <View style={{flexDirection:'row',gap:5,marginTop:12,marginBottom:20}}>{g.values.map((v,i)=><Pressable key={v} testID={'assessment-'+group+'-'+v} accessibilityRole="button" accessibilityLabel={label(v)} accessibilityState={{selected:value===v,disabled}} disabled={disabled} onPress={()=>onSelect(v)} style={{flex:1,minWidth:0,minHeight:large?124:90,paddingVertical:10,paddingHorizontal:2,alignItems:'center',justifyContent:'center',gap:10,borderRadius:12,backgroundColor:g.bg[i],borderWidth:2,borderColor:value===v?g.fg[i]:'transparent'}}><ChoiceIcon v={v} color={g.fg[i]} large={large}/><Text numberOfLines={2} adjustsFontSizeToFit style={{color:g.fg[i],fontSize:large?12:10,textAlign:'center'}}>{label(v)}</Text></Pressable>)}</View>;
}
function Action({id,title,secondary,disabled,onPress}){return <Pressable testID={id} accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress} style={{minHeight:48,paddingVertical:14,borderRadius:12,backgroundColor:secondary?colors.sand:colors.sage,alignItems:'center',justifyContent:'center',marginTop:10,opacity:disabled?.45:1}}><Text style={{fontWeight:'600',color:secondary?colors.ink:colors.white}}>{title}</Text></Pressable>}
export default function Assessment({initial,onSave,onDone,onCancel,onSound,reduced,Crown,InfoHeading}){
 const [values,V]=useState(initial),[step,S]=useState(0),[moving,M]=useState(false),[submitting,SU]=useState(false),[celebrating,CE]=useState(false);
 const {width:screenWidth,height:screenHeight}=useWindowDimensions(),[width,W]=useState(Math.max(1,screenWidth-66)),[heights,H]=useState([0,0]);
 const position=useRef(new Animated.Value(0)).current,viewportHeight=useRef(new Animated.Value(0)).current,finishProgress=useRef(new Animated.Value(0)).current;
 const timer=useRef(null),animation=useRef(null),finishAnimation=useRef(null),heightAnimation=useRef(null),locked=useRef(false),live=useRef(true);
 useEffect(()=>{live.current=true;return()=>{live.current=false;clearTimeout(timer.current);animation.current?.stop();heightAnimation.current?.stop();finishAnimation.current?.stop()}},[]);
 const measured=heights.every(h=>h>0);
 const maxHeight=Math.max(170,screenHeight-250);
 const pageHeight=i=>Math.min(maxHeight,heights[i]);
 useEffect(()=>{if(measured&&!locked.current)viewportHeight.setValue(pageHeight(step))},[heights,step,maxHeight,measured]);
 const measure=(i,h)=>H(old=>Math.abs(old[i]-h)<1?old:old.map((v,j)=>j===i?h:v));
 const go=next=>{if(!live.current)return;clearTimeout(timer.current);locked.current=true;M(true);S(next);if(reduced){position.setValue(next);if(measured)viewportHeight.setValue(pageHeight(next));locked.current=false;M(false);return}
  if(measured){heightAnimation.current=Animated.timing(viewportHeight,{toValue:pageHeight(next),duration:ASSESSMENT_SLIDE_MS,easing:Easing.out(Easing.cubic),useNativeDriver:false});heightAnimation.current.start()}
  animation.current=Animated.timing(position,{toValue:next,duration:ASSESSMENT_SLIDE_MS,easing:Easing.out(Easing.cubic),useNativeDriver:true});animation.current.start(()=>{if(live.current){position.setValue(next);if(measured)viewportHeight.setValue(pageHeight(next));locked.current=false;M(false)}})
 };
 const select=(group,v)=>{if(locked.current)return;V(old=>({...old,[group]:v}));onSound?.({'outcome':'assess-outcome','difficulty':'assess-difficulty','independence':'assess-independence'}[group]);if(group==='outcome'){locked.current=true;M(true);timer.current=setTimeout(()=>go(1),reduced?0:OUTCOME_HOLD_MS)}};
 const cancelOrBack=()=>{if(locked.current)return;if(step===1)go(0);else onCancel()};
 const submit=async()=>{if(locked.current||!assessmentReady(values)||!validDuration(values.activeMinutes))return;locked.current=true;SU(true);let saved=false;try{saved=await onSave(values)}finally{if(live.current&&!saved){locked.current=false;SU(false)}}if(!live.current||!saved)return;onSound?.('assess-confirm');CE(true);finishProgress.setValue(0);if(reduced){onDone();return}finishAnimation.current=Animated.timing(finishProgress,{toValue:1,duration:1150,useNativeDriver:true});finishAnimation.current.start(()=>{if(live.current)onDone()})};
 const disabled=moving||submitting;
 const ready=assessmentReady(values)&&validDuration(values.activeMinutes);
 return <Modal visible transparent animationType="fade" onRequestClose={cancelOrBack}><Animated.View style={{flex:1,backgroundColor:'#193D2DBB',justifyContent:'center',padding:16,opacity:finishProgress.interpolate({inputRange:[0,.45,1],outputRange:[1,1,0]})}}><Animated.View style={{backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,borderRadius:20,padding:16,gap:8,transform:[{scale:finishProgress.interpolate({inputRange:[0,.18,.38,1],outputRange:[1,1.045,1,.98]})}]}}>{celebrating&&<GoldParticles count={22}/>}
 <View style={{alignItems:'center',gap:8,marginTop:4}}><View style={{width:66,height:66,borderRadius:33,backgroundColor:'#F3EACF',alignItems:'center',justifyContent:'center'}}><Crown size={36}/></View><Text style={{fontFamily:'serif',fontSize:28,color:colors.ink,marginVertical:8}}>Quest complete!</Text></View>
 <View accessibilityLabel={'Assessment step '+(step+1)+' of 2'} style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,marginTop:4,marginBottom:18}}>{[0,1].map(i=><View key={i} style={{width:step===i?22:7,height:7,borderRadius:8,backgroundColor:step===i?colors.gold:'#DDD8CD'}}/>)}</View>
 <Animated.View onLayout={e=>W(Math.max(1,e.nativeEvent.layout.width))} style={[{overflow:'hidden',maxHeight},measured&&{height:viewportHeight}]}><Animated.View style={{flexDirection:'row',alignItems:'flex-start',width:width*2,transform:[{translateX:position.interpolate({inputRange:[0,1],outputRange:[0,-width]})}]}}>
 <View style={{width}} importantForAccessibility={step===0?'auto':'no-hide-descendants'} accessibilityElementsHidden={step!==0} pointerEvents={step===0&&!disabled?'auto':'none'}><ScrollView style={{maxHeight}} keyboardShouldPersistTaps="handled"><View onLayout={e=>measure(0,e.nativeEvent.layout.height)} style={{paddingBottom:2}}><Text style={{fontSize:20,fontWeight:'600',textAlign:'center',color:colors.ink,marginVertical:12}}>How did it go?</Text><Choices group="outcome" value={values.outcome} onSelect={v=>select('outcome',v)} disabled={disabled}/><Action id="assessment-cancel" title="Cancel" secondary disabled={disabled} onPress={onCancel}/></View></ScrollView></View>
 <View style={{width}} importantForAccessibility={step===1?'auto':'no-hide-descendants'} accessibilityElementsHidden={step!==1} pointerEvents={step===1&&!disabled?'auto':'none'}><ScrollView style={{maxHeight}} keyboardShouldPersistTaps="handled"><View onLayout={e=>measure(1,e.nativeEvent.layout.height)} style={{paddingBottom:2}}><InfoHeading topic="Difficulty"/><Choices group="difficulty" value={values.difficulty} onSelect={v=>select('difficulty',v)} disabled={disabled}/><InfoHeading topic="Independence"/><Choices group="independence" value={values.independence} onSelect={v=>select('independence',v)} disabled={disabled}/><Text style={{fontWeight:'600',color:colors.ink}}>Active time (minutes)</Text><Text style={{fontSize:12,color:colors.ink,marginVertical:4}}>Exclude passive waiting. Adjust the estimate to your actual time.</Text><TextInput testID="assessment-active-minutes" accessibilityLabel="Active time in minutes" keyboardType="number-pad" value={values.activeMinutes==null?'':String(values.activeMinutes)} onChangeText={text=>V(old=>({...old,activeMinutes:text.trim()&&/^\d+$/.test(text)?Number(text):null}))} style={{borderWidth:1,borderColor:colors.line,borderRadius:10,padding:10,color:colors.ink}}/><Action id="assessment-continue" title="Continue" disabled={disabled||!ready} onPress={submit}/><Action id="assessment-back" title="Back" secondary disabled={disabled} onPress={()=>go(0)}/></View></ScrollView></View>
 </Animated.View></Animated.View>
 </Animated.View></Animated.View></Modal>
}

export function AssessmentBadge({group,value}){const g=groups[group],i=g?.values.indexOf(value)??-1;if(i<0)return null;return <Pressable accessibilityRole="button" accessibilityLabel={group+': '+label(value)} onPress={()=>Alert.alert(group[0].toUpperCase()+group.slice(1),label(value))} style={{width:56,height:56,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:g.bg[i]}}><ChoiceIcon v={value} color={g.fg[i]} large/></Pressable>}
