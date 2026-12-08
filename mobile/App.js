import React, {useRef,useState} from 'react';
import {SafeAreaView,View,Text,Pressable,StyleSheet,StatusBar,Linking} from 'react-native';
import {WebView} from 'react-native-webview';
const URL='http://127.0.0.1:8000/';
export default function App(){
 const web=useRef(null); const [failed,setFailed]=useState(false);
 return <SafeAreaView style={s.root}><StatusBar barStyle="dark-content"/>
 {failed?<View style={s.center}><Text style={s.title}>RandomReel</Text><Text>Start the local game server in Termux, then retry.</Text><Pressable style={s.button} onPress={()=>setFailed(false)}><Text>Retry</Text></Pressable></View>:
 <WebView ref={web} source={{uri:URL}} style={{flex:1}} onError={()=>setFailed(true)} onShouldStartLoadWithRequest={({url})=>{if(url.startsWith(URL)||url==='about:blank')return true;if(url.startsWith('https://'))Linking.openURL(url).catch(()=>{});return false;}}/>}
 </SafeAreaView>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#f5efff',paddingTop:StatusBar.currentHeight||0},center:{flex:1,justifyContent:'center',alignItems:'center',padding:24,gap:16},title:{fontSize:28,fontWeight:'bold'},button:{backgroundColor:'#c4b5fd',padding:16,borderRadius:12}});
