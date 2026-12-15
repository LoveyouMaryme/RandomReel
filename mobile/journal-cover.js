import React,{useState} from 'react';
import {Image,View,StyleSheet} from 'react-native';
import {coverCandidates} from './journal-index-core.mjs';
function CoverImage({uris,q,Art,style,testID}){
 const [failed,F]=useState([]);
 const uri=uris.find(u=>!failed.includes(u));
 return <View testID={testID} style={[{overflow:'hidden',borderRadius:8},style]}>{uri?<Image testID="journal-personal-cover" source={{uri}} resizeMode="cover" onError={()=>F(old=>old.includes(uri)?old:[...old,uri])} style={StyleSheet.absoluteFillObject}/>:<Art r={q} style={StyleSheet.absoluteFillObject}/>}</View>;
}
export default function JournalCover({q,Art,style,testID}){const uris=coverCandidates(q);return <CoverImage key={JSON.stringify(uris)} uris={uris} q={q} Art={Art} style={style} testID={testID}/>}
