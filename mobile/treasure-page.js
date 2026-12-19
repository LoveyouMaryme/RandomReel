import React,{useEffect,useState} from 'react';
import {View,Text,Pressable,ScrollView,TextInput,Image,StyleSheet,Alert,Linking} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {treasureStatus,addGift,selectGift,removeGift,redeemGift} from './treasure-core.mjs';
import {thumbnail} from './thumbnail';
import {pickMemories} from './memory-gallery';
const C={sage:'#465744',ink:'#193D2D',gold:'#B49458',soft:'#E8EDDF',paper:'#FFFDF8',line:'#E2DBCE',muted:'#77796E'};

export function GiftArt({gift,size=54}){
 const [uri,U]=useState(gift?.imageUri||null);
 useEffect(()=>{let live=true;U(gift?.imageUri||null);if(!gift?.imageUri&&gift?.url)thumbnail({url:gift.url}).then(value=>{if(live)U(value)}).catch(()=>{});return()=>{live=false}},[gift?.imageUri,gift?.url]);
 return <View style={{width:size==='wide'?'100%':size,height:size==='wide'?150:size,borderRadius:12,backgroundColor:'#F4EBD4',alignItems:'center',justifyContent:'center',overflow:'hidden'}}>{uri?<Image source={{uri}} onError={()=>U(null)} style={StyleSheet.absoluteFillObject} resizeMode="cover"/>:<Ionicons name="gift-outline" size={size==='wide'?52:Math.min(32,size*.55)} color={C.gold}/>}</View>;
}
export function TreasureProgress({status,trail=false}){
 return <View style={{gap:5}}>
  <View style={styles.between}><Text style={styles.small}>{status.progress} / {status.goal} XP</Text><Text style={styles.small}>{Math.round(status.fraction*100)}%</Text></View>
  <View accessibilityRole="progressbar" accessibilityLabel="Treasure progress" accessibilityValue={{min:0,max:100,now:Math.round(status.fraction*100)}} style={styles.track}><View style={[styles.fill,{width:(status.fraction*100)+'%'}]}/></View>
  {trail&&<View style={styles.between}>{[0,25,50,75,100].map(mark=><View key={mark} style={{alignItems:'center',gap:3}}>{mark===100?<Ionicons name="gift-outline" size={21} color={C.gold}/>:<View style={{width:mark===50?7:10,height:mark===50?7:10,borderRadius:7,marginVertical:5,backgroundColor:status.fraction>=mark/100?C.sage:'#D9DACF'}}/>}<Text style={styles.small}>{mark}%</Text></View>)}</View>}
 </View>;
}
export function TreasureFeature({state,onOpen,disabled}){
 const status=treasureStatus(state);
 return <Pressable testID="character-treasure" accessibilityRole="button" accessibilityLabel="Open treasure rewards" disabled={disabled} onPress={onOpen} style={[styles.card,styles.row,{gap:12}]}>
  <GiftArt gift={status.featured} size={56}/>
  <View style={{flex:1,minWidth:0,gap:5}}><View style={styles.between}><Text numberOfLines={1} style={{...styles.label,flex:1}}>{status.featured?.title||'Your next reward'}</Text><Ionicons name="chevron-forward" color={C.sage} size={16}/></View><TreasureProgress status={status}/></View>
 </Pressable>;
}
function Btn({title,onPress,disabled,testID,secondary=false}){
 return <Pressable testID={testID} accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button,secondary&&styles.secondary,disabled&&{opacity:.45}]}><Text style={{color:secondary?C.sage:'#FFFDF8',fontWeight:'600',textAlign:'center'}}>{title}</Text></Pressable>;
}
export default function TreasurePage({state,mode,change,onBack,onBusy,disabled,canImport,onImportCollections}){
 const status=treasureStatus(state),[form,F]=useState(null),[title,T]=useState(''),[url,U]=useState(''),[image,I]=useState(null),[query,Q]=useState(''),[error,E]=useState('');
 const collections=state.collectionSync?.collections||[];
 function openForm(kind){F(kind);T('');U('');I(null);Q('');E('');}
 async function photo(){onBusy(true);try{const items=await pickMemories(mode,[],true);if(items.length)I(items[0].uri);}catch(e){E(String(e.message||e));}finally{onBusy(false);}}
 async function saveGift(){E('');if(!title.trim()){E('Enter a gift name.');return;}if(await change(s=>{if(!addGift(s,{title,url,imageUri:image}))throw Error('This gift is already in the wishlist');})){F(null);}}
 function redeem(gift){Alert.alert('Redeem your coupon?','Use one coupon for '+gift.title+'. Your character XP will not change.',[{text:'Cancel',style:'cancel'},{text:'Redeem',onPress:()=>change(s=>redeemGift(s,gift.id))}]);}
 return <ScrollView style={{flex:1}} contentContainerStyle={{padding:16,gap:16,paddingBottom:30}} keyboardShouldPersistTaps="handled" testID="treasure-page">
  <View style={styles.between}><Pressable accessibilityRole="button" accessibilityLabel="Back from rewards" onPress={onBack} disabled={disabled} style={styles.row}><Ionicons name="arrow-back" color={C.sage} size={23}/><Text style={styles.heading}>Rewards</Text></Pressable><View style={styles.wallet}><Ionicons name="ticket-outline" color={C.gold} size={21}/><Text style={styles.label}>{status.available} {status.available===1?'coupon':'coupons'}</Text></View></View>
  <View style={styles.card}><GiftArt gift={status.featured} size="wide"/><Text style={styles.heading}>{status.featured?.title||'Your next treasure'}</Text><TreasureProgress status={status} trail/>
    {status.featured&&<Btn title="Redeem one coupon" testID="treasure-redeem" disabled={disabled||!status.available} onPress={()=>redeem(status.featured)}/>}
    {!status.featured&&<Text style={styles.muted}>You earn coupons even without a wishlist.</Text>}
  </View>
  <View style={styles.between}><Text style={styles.heading}>Wishlist</Text><Pressable testID="treasure-add-gift" accessibilityRole="button" disabled={disabled} onPress={()=>openForm('manual')} style={styles.row}><Ionicons name="add-circle-outline" size={23} color={C.sage}/><Text style={styles.label}>Add gift</Text></Pressable></View>
  {form==='manual'&&<View style={styles.card}><TextInput testID="treasure-gift-name" accessibilityLabel="Gift name" placeholder="Gift name" value={title} onChangeText={T} maxLength={120} style={styles.input}/><TextInput testID="treasure-gift-link" accessibilityLabel="Optional gift link" placeholder="Link (optional)" value={url} onChangeText={U} autoCapitalize="none" keyboardType="url" maxLength={2000} style={styles.input}/>{image&&<GiftArt gift={{imageUri:image}} size={64}/>}<Btn title="Choose photo" secondary onPress={photo} disabled={disabled}/>{!!error&&<Text style={{color:'#A34338'}}>{error}</Text>}<Btn title="Save gift" testID="treasure-save-gift" disabled={disabled||!title.trim()} onPress={saveGift}/><Btn title="Cancel" secondary onPress={()=>F(null)}/></View>}
  <Btn title="Import Instagram wishlist" testID="treasure-import-wishlist" secondary disabled={disabled||!canImport} onPress={()=>openForm('import')}/>
  {form==='import'&&<View style={styles.card}><Text style={styles.muted}>Choose a collection. Its reels are imported only as gifts, not adventures.</Text><TextInput placeholder="Find a collection" value={query} onChangeText={Q} style={styles.input}/>{collections.filter(c=>c.name.toLowerCase().includes(query.toLowerCase())).map(c=><Pressable key={c.name} disabled={disabled} onPress={async()=>{if(await onImportCollections(c.name))F(null)}} style={styles.item}><Text style={styles.label}>{c.name}</Text><Text style={styles.small}>{c.reels} reels</Text><Ionicons name="download-outline" color={C.sage} size={18}/></Pressable>)}{!collections.length&&<Text style={styles.muted}>Refresh your collection list in Instagram & imports settings first.</Text>}<Btn title="Cancel" secondary onPress={()=>F(null)}/></View>}
  {status.gifts.map(gift=><View key={gift.id} style={[styles.card,styles.row,{gap:10}]}><GiftArt gift={gift}/><View style={{flex:1,minWidth:0,gap:4}}><Text style={styles.label}>{gift.title}</Text>{gift.id===status.featured?.id?<Text style={styles.small}>Featured treasure</Text>:<Pressable accessibilityRole="button" accessibilityLabel={'Feature '+gift.title} disabled={disabled} onPress={()=>change(s=>selectGift(s,gift.id))}><Text style={{fontSize:13,color:C.sage,fontWeight:'600',paddingVertical:4}}>Make featured</Text></Pressable>}{!!gift.url&&<Pressable accessibilityRole="button" onPress={()=>Linking.openURL(gift.url).catch(()=>Alert.alert('Unable to open link'))}><Text style={styles.small}>Open link ↗</Text></Pressable>}</View><Pressable accessibilityLabel={'Remove '+gift.title} accessibilityRole="button" disabled={disabled} onPress={()=>Alert.alert('Remove gift?','Your coupon progress will not change.',[{text:'Cancel',style:'cancel'},{text:'Remove',onPress:()=>change(s=>removeGift(s,gift.id))}])} style={{padding:8}}><Ionicons name="trash-outline" color={C.muted} size={21}/></Pressable></View>)}
  <Text style={styles.heading}>Redeemed gifts</Text>
  {status.redemptions.length===0?<Text style={styles.muted}>Your redeemed treasures will appear here.</Text>:status.redemptions.slice().reverse().map((g,i)=><View key={g.id+i} style={[styles.card,styles.row]}><GiftArt gift={g} size={42}/><View style={{flex:1}}><Text style={styles.label}>{g.title}</Text><Text style={styles.small}>{new Date(g.redeemedAt).toLocaleDateString()}</Text></View><Ionicons name="checkmark-circle" color={C.sage} size={23}/></View>)}
 </ScrollView>;
}

const styles=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',gap:7},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},heading:{fontFamily:'serif',fontSize:23,color:C.ink},label:{fontSize:14,fontWeight:'600',color:C.sage},small:{fontSize:11,color:C.muted,fontVariant:['tabular-nums']},muted:{fontSize:13,color:C.muted,lineHeight:19},card:{backgroundColor:C.paper,borderWidth:1,borderColor:C.line,borderRadius:16,padding:12,gap:12},wallet:{flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#F4EBD4',padding:8,borderRadius:12},track:{height:8,backgroundColor:'#EAE2D8',borderRadius:6,overflow:'hidden'},fill:{height:'100%',backgroundColor:C.sage,borderRadius:6},button:{minHeight:44,backgroundColor:C.sage,padding:12,borderRadius:11,justifyContent:'center'},secondary:{backgroundColor:C.soft},input:{backgroundColor:C.paper,borderWidth:1,borderColor:C.line,borderRadius:10,padding:12,color:C.ink},item:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:44,gap:8,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:C.line}});
