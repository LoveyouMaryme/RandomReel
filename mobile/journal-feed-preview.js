import React from 'react';
import {View,Text,Image,StyleSheet} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {VideoTile} from './memory-gallery';
import {memoryPreview} from './journal-index-core.mjs';
import JournalCover from './journal-cover';

function PreviewTile({item,overflow=0}){
 const visual=item.kind==='photo'||item.kind==='video';
 const audio=item.kind==='audio',note=typeof item.value==='string'?item.value:'Written memory';
 return <View style={{flex:1,minWidth:0,minHeight:0,overflow:'hidden',borderRadius:8,backgroundColor:audio?'#E9E1F1':'#E8EDDF'}}>
 {visual?<>{item.kind==='photo'?<Image source={{uri:item.uri}} style={StyleSheet.absoluteFillObject} resizeMode="cover"/>:<VideoTile uri={item.uri}/>}
 {item.kind==='video'&&<View style={{position:'absolute',left:6,bottom:6,backgroundColor:'#193D2DCC',borderRadius:14,padding:5}}><Ionicons name="play" size={14} color="white"/></View>}</>:<View style={{flex:1,padding:8,justifyContent:'center',gap:5}}><Ionicons name={audio?'mic-outline':'chatbubble-ellipses-outline'} size={18} color={audio?'#8971A5':'#465744'}/><Text numberOfLines={3} style={{fontSize:12,lineHeight:16,color:audio?'#6E617B':'#465744'}}>{audio?'Audio memory':note}</Text></View>}
 {overflow>0&&<View style={[StyleSheet.absoluteFillObject,{backgroundColor:'#193D2D99',justifyContent:'center',alignItems:'center'}]}><Text style={{color:'white',fontWeight:'700',fontSize:19}}>+{overflow}</Text></View>}
 </View>;
}
export default function FeedPreview({q,Art,gallery}){
 const {items,overflow}=memoryPreview(q);
 // A separately chosen cover remains the gallery cover; timeline previews saved memories.
 if(!items.length||(gallery&&q.cover_uri&&!items.some(m=>m.uri===q.cover_uri)))return <JournalCover q={q} Art={Art} style={{width:'100%',aspectRatio:gallery?1.25:1.7}}/>;
 const tile=(i)=><PreviewTile key={items[i].id||i} item={items[i]} overflow={i===items.length-1?overflow:0}/>;
 const ratio=items.length===1?(gallery?1.25:1.7):gallery?1.25:2;
 return <View testID={'journal-feed-preview-'+q.id} style={{width:'100%',aspectRatio:ratio,flexDirection:'row',alignItems:'stretch',gap:4}}>
 {tile(0)}{items.length===2?tile(1):items.length===3?<View style={{flex:1,minWidth:0,gap:4}}>{tile(1)}{tile(2)}</View>:null}
 </View>;
}
