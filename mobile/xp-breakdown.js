import React from 'react';
import {View, Text} from 'react-native';
import {xpBreakdownRows} from './xp-breakdown-core.mjs';
import {iconPalette} from './reward-core.mjs';

export default function XPBreakdown({quest, attributes = false, testID}) {
  const rows = xpBreakdownRows(quest);
  if (!rows.length) return null;
  return <View testID={testID} style={{width:'100%', backgroundColor:'#F0EBDD', borderRadius:12, padding:12, gap:7}}>
    {attributes && <><Text style={{color:'#193D2D',fontWeight:'600'}}>Your growth</Text>
      {Object.entries(quest.gains?.attributes || {}).map(([key,xp]) =>
        <Line key={key} label={iconPalette(key)[2]} xp={xp}/>)}</>}
    <Text style={{color:'#193D2D',fontWeight:'600'}}>Why you earned XP</Text>
    {rows.map(row => <Line key={row.key} label={row.label} xp={row.xp}/>)}
  </View>;
}

function Line({label,xp}) {
  return <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
    <Text style={{flex:1,color:'#465744',fontSize:12}}>{label}</Text>
    <Text style={{color:'#465744',fontSize:12,fontWeight:'600'}}>{xp>0?'+':''}{xp} XP</Text>
  </View>;
}
