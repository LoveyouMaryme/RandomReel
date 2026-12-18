import React, {useRef, useState} from 'react';
import {Animated, KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {HOBBIES} from './journal-index-core.mjs';
import {adventureDraft,safetySwipeDecision} from './adventure-review-core.mjs';

const C = {bg:'#FAF7F2', ink:'#383D35', sage:'#465744', soft:'#E8EDDF', sand:'#EAE2D8', muted:'#77796E', line:'#E2DBCE', red:'#A45356'};
const styles = StyleSheet.create({
  root:{flex:1,backgroundColor:C.bg},
  header:{paddingHorizontal:16,paddingVertical:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  icon:{width:44,height:44,alignItems:'center',justifyContent:'center'},
  body:{paddingHorizontal:16,paddingBottom:28,gap:14},
  title:{fontFamily:'serif',fontSize:27,color:C.ink},
  heading:{fontSize:18,fontWeight:'600',color:C.ink},
  muted:{color:C.muted,fontSize:14,lineHeight:20},
  disclaimer:{backgroundColor:C.soft,borderRadius:16,padding:15,gap:6},
  input:{borderWidth:1,borderColor:C.line,borderRadius:12,padding:12,color:C.ink,backgroundColor:'#FFFDF8',minHeight:48},
  chip:{padding:10,borderRadius:12,backgroundColor:C.sand},
  button:{padding:14,minHeight:48,borderRadius:12,backgroundColor:C.sage,alignItems:'center',justifyContent:'center'},
  card:{backgroundColor:'#FFFDF8',borderWidth:1,borderColor:C.line,borderRadius:18,padding:10,gap:8},
  row:{flexDirection:'row',alignItems:'center',gap:10},
});

function ReviewPage({title,onClose,onFavorite,favorite,children}) {
  return <SafeAreaProvider style={styles.root}>
    <SafeAreaView style={styles.root} edges={['top','bottom','left','right']}>
      <View style={styles.header}>
        <Pressable style={styles.icon} accessibilityRole="button" accessibilityLabel="Back to collection" onPress={onClose}><Ionicons name="arrow-back" size={26} color={C.sage}/></Pressable>
        <Text style={[styles.heading,{flex:1,textAlign:'center'}]}>{title}</Text>
        {onFavorite?<Pressable style={styles.icon} accessibilityRole="button" accessibilityLabel={favorite?'Remove favorite':'Add favorite'} accessibilityState={{selected:favorite}} onPress={onFavorite}><Ionicons name={favorite?'heart':'heart-outline'} color="#C77C90" size={26}/></Pressable>:<View style={styles.icon}/>}
      </View>
      {children}
    </SafeAreaView>
  </SafeAreaProvider>;
}

function Action({label,onPress,disabled=false,secondary=false,testID}) {
  return <Pressable testID={testID} accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button,secondary&&{backgroundColor:C.sand},disabled&&{opacity:.5}]}><Text style={{fontWeight:'600',color:secondary?C.ink:'white',textAlign:'center'}}>{label}</Text></Pressable>;
}

export default function AdventureReview({reel,reason,onClose,onFavorite,favorite,ReelPlay,onReview,reviewLabel,children}) {
  return <ReviewPage title="Your adventure" onClose={onClose} onFavorite={onFavorite} favorite={favorite}>
    <ScrollView contentContainerStyle={styles.body}>
      <ReelPlay r={reel} style={{height:250}}/>
      <Text style={styles.title}>{reel.mission?.identity?.name||reel.title||'Untitled adventure'}</Text>
      <Text style={styles.muted}>{reason}</Text>
      {!!reel.mission?.identity?.objective&&reel.mission.identity.objective!==reel.mission.identity.name&&<Text style={{color:C.ink,lineHeight:22}}>{reel.mission.identity.objective}</Text>}
      {onReview&&<Action label={reviewLabel} onPress={onReview}/>}
      {children}
    </ScrollView>
  </ReviewPage>;
}

function SafetyCard({reel,ReelPlay,onSave,onSkip,officialSafety}) {
  const {width}=useWindowDimensions();
  const x=useRef(new Animated.Value(0)).current;
  const working=useRef(false), commitRef=useRef(null);
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  async function commit(decision) {
    if(working.current)return;
    working.current=true;setSaving(true);setError('');
    if(decision==='suitable'||decision==='unsuitable') {
      await new Promise(resolve=>Animated.timing(x,{toValue:decision==='suitable'?width:-width,duration:180,useNativeDriver:true}).start(resolve));
    }
    const ok=await onSave(decision);
    if(!ok){x.setValue(0);working.current=false;setSaving(false);setError('Could not save your feedback. Please try again.');}
  }
  commitRef.current=commit;
  const pan=useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture:(_,g)=>!working.current&&Math.abs(g.dx)>12&&Math.abs(g.dx)>Math.abs(g.dy)*1.4,
    onPanResponderTerminationRequest:()=>false,
    onPanResponderMove:(_,g)=>x.setValue(g.dx),
    onPanResponderRelease:(_,g)=>{
      const decision=safetySwipeDecision(g.dx,g.dy);
      if(decision)commitRef.current(decision);
      else Animated.spring(x,{toValue:0,useNativeDriver:true}).start();
    },
    onPanResponderTerminate:()=>Animated.spring(x,{toValue:0,useNativeDriver:true}).start(),
  })).current;
  return <>
    <View testID="safety-review-disclaimer" style={styles.disclaimer}>
      <Text style={styles.heading}>Help us double-check</Text>
      <Text style={styles.muted}>These reels aren't necessarily dangerous. We just couldn't confidently assess their safety. Your feedback helps us improve SideBloom. Only review what you feel comfortable assessing.</Text>
    </View>
    <Animated.View testID="safety-swipe-card" {...pan.panHandlers} style={[styles.card,{transform:[{translateX:x},{rotate:x.interpolate({inputRange:[-width,0,width],outputRange:['-12deg','0deg','12deg'],extrapolate:'clamp'})}]}]}>
      <ReelPlay r={reel} disabled={saving} style={{height:250}}/>
      <Text style={styles.heading}>{reel.mission?.identity?.name||reel.title||'Adventure'}</Text>
      {!!reel.mission?.identity?.objective&&<Text style={styles.muted}>{reel.mission.identity.objective}</Text>}
    </Animated.View>
    {officialSafety==='review_required'&&<View style={[styles.disclaimer,{backgroundColor:'#F5E9CF'}]}><Text style={styles.muted}>A potential hazard was identified. Your feedback is welcome, but this reel stays out of the casino until a moderator clears it.</Text>{(reel.mission?.requirements?.safety_notes||[]).map((note,i)=><Text key={i} style={{color:C.ink,fontSize:13}}>{note}</Text>)}</View>}
    <Text style={[styles.heading,{textAlign:'center'}]}>Does this seem suitable to try?</Text>
    <View style={styles.row}>
      <Pressable accessibilityRole="button" testID="safety-not-suitable" accessibilityLabel="Not suitable" disabled={saving} onPress={()=>commit('unsuitable')} style={[styles.card,{flex:1,alignItems:'center',paddingVertical:14,backgroundColor:'#F5E3E1'}]}><Ionicons name="close" size={30} color={C.red}/><Text style={{color:C.red,fontWeight:'600'}}>Not suitable</Text></Pressable>
      <Pressable accessibilityRole="button" testID="safety-suitable" accessibilityLabel="Seems suitable" disabled={saving} onPress={()=>commit('suitable')} style={[styles.card,{flex:1,alignItems:'center',paddingVertical:14,backgroundColor:'#E0EBDD'}]}><Ionicons name="checkmark" size={30} color={C.sage}/><Text style={{color:C.sage,fontWeight:'600'}}>Seems suitable</Text></Pressable>
    </View>
    <Text style={[styles.muted,{textAlign:'center',fontSize:12}]}>Swipe left or right, or tap a choice.</Text>
    <Action testID="safety-skip" label="Not sure · skip" secondary disabled={saving} onPress={onSkip}/>
    {!!error&&<Text style={{color:C.red}}>{error}</Text>}
  </>;
}

function AdventureForm({reel,state,ReelPlay,onSave,onSkip}) {
  const [draft,setDraft]=useState(()=>adventureDraft(state,reel));
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  const set=(key,value)=>setDraft(previous=>({...previous,[key]:value}));
  return <>
    <View testID="adventure-review-disclaimer" style={styles.disclaimer}>
      <Text style={styles.heading}>Turn inspiration into action</Text>
      <Text style={styles.muted}>Not every reel is a ready-made adventure. If this inspires you to try something, tell us what. Your ideas help SideBloom understand more kinds of adventures and skills.</Text>
    </View>
    <ReelPlay r={reel} style={{height:220}}/>
    <Text style={styles.heading}>Your adventure idea</Text>
    <TextInput testID="adventure-idea" accessibilityLabel="Your adventure idea" value={draft.title} onChangeText={value=>set('title',value)} placeholder="e.g. Paint a small watercolor landscape" multiline maxLength={180} style={styles.input}/>
    <Text style={styles.heading}>Which hobby? (optional)</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>
      {HOBBIES.slice(1).map(([key,label])=><Pressable accessibilityRole="button" accessibilityState={{selected:draft.hobby===key}} key={key} onPress={()=>set('hobby',draft.hobby===key?'':key)} style={[styles.chip,draft.hobby===key&&{backgroundColor:'#DCEBD8'}]}><Text style={{color:C.ink}}>{label}</Text></Pressable>)}
    </View>
    <Text style={styles.heading}>What skills could this improve? (optional)</Text>
    <TextInput testID="adventure-skills" accessibilityLabel="Suggested skills" value={draft.skills} onChangeText={value=>set('skills',value)} placeholder="e.g. Color mixing, brush control" multiline maxLength={480} style={styles.input}/>
    <Text style={styles.muted}>Write your own suggestions, separated by commas. No need to choose a job.</Text>
    {!!error&&<Text style={{color:C.red}}>{error}</Text>}
    <Action testID="adventure-idea-save" label={saving?'Saving…':'Save adventure idea'} disabled={saving||!draft.title.trim()} onPress={async()=>{setSaving(true);setError('');if(!await onSave(draft)){setError('Could not save. Check your adventure and skill names.');setSaving(false);}}}/>
    <Action label="Skip for now" secondary disabled={saving} onPress={onSkip}/>
  </>;
}

export function ReviewQueue({kind,reel,state,index,total,onClose,onSkip,onSave,ReelPlay,officialSafety}) {
  const safety=kind==='safety';
  return <ReviewPage title={safety?'Safety review':'Make it an adventure'} onClose={onClose}>
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
      <ScrollView key={reel?.url||'finished'} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {reel?<><Text style={[styles.muted,{textAlign:'right'}]}>{index+1} of {total}</Text>
          {safety?<SafetyCard reel={reel} ReelPlay={ReelPlay} onSave={onSave} onSkip={onSkip} officialSafety={officialSafety}/>:<AdventureForm reel={reel} state={state} ReelPlay={ReelPlay} onSave={onSave} onSkip={onSkip}/>}
        </>:<View style={{gap:18,paddingTop:40,alignItems:'center'}}><Ionicons name="leaf-outline" size={48} color={C.sage}/><Text style={styles.title}>That's all for now</Text><Text style={[styles.muted,{textAlign:'center'}]}>Thanks for helping SideBloom grow.{!safety?' New adventure ideas may need a safety review before going into the casino.':''}</Text><Action testID="review-done" label="Back to collection" onPress={onClose}/></View>}
      </ScrollView>
    </KeyboardAvoidingView>
  </ReviewPage>;
}
