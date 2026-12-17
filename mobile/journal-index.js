import React,{useMemo,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,ScrollView,Keyboard} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {iconPalette} from './reward-core.mjs';
import {memoryItems} from './memory-core.mjs';
import {HOBBIES,journalTitle,journalHobby,journalSections,milestoneTitle,journalArchive,journalDays} from './journal-index-core.mjs';
import FeedPreview from './journal-feed-preview';
import XPBreakdown from './xp-breakdown';
import {xpBreakdownRows, journalHighlight} from './xp-breakdown-core.mjs';
import {JournalSprig} from './play-visual';
const bg='#FAF7F2',paper='#FFFDF8',sage='#465744',ink='#193D2D',muted='#77796E',gold='#B49458',line='#E2DBCE';
const row={flexDirection:'row',alignItems:'center',gap:7};
const card={backgroundColor:paper,borderColor:line,borderWidth:1,borderRadius:14,padding:11,gap:11};
const small={fontSize:11,color:muted};
function HobbyIcon({name,size=27,selected=false}){const p=name==='All'?['#EEE9DE',sage,'All','apps-outline']:iconPalette(name);return <View style={{width:size,height:size,borderRadius:size/2,backgroundColor:p[0],borderWidth:selected?2:0,borderColor:p[1],alignItems:'center',justifyContent:'center'}}><Ionicons name={p[3]} size={size*.53} color={p[1]}/></View>}
function Entry({entry,gallery,Art,onOpen,reelForQuest,showTime}){
 const {q,time}=entry,hobby=journalHobby(q),count=memoryItems(q).length;
 const [expanded,setExpanded]=useState(false),canExpand=xpBreakdownRows(q).length>0,highlight=journalHighlight(q);
 return <View style={[card,{flex:1,minWidth:0}]}><Pressable testID={'journal-entry-'+q.id} accessibilityRole="button" accessibilityLabel={'Open '+journalTitle(q)} onPress={()=>{Keyboard.dismiss();onOpen(q.id)}} style={{gap:11,flex:1}}>
 {gallery&&showTime&&!!time&&<Text style={small}>{time}</Text>}
 <Text style={{fontSize:14,color:ink,fontWeight:'600',lineHeight:19}} numberOfLines={3}>{journalTitle(q)}</Text>
 <FeedPreview q={reelForQuest(q)} Art={Art} gallery={gallery}/>
 {gallery&&<View style={{flex:1}}/>}</Pressable>
 <View style={{...row,flexWrap:'wrap'}}><HobbyIcon name={hobby}/>{canExpand?<Pressable testID={'journal-xp-'+q.id} accessibilityRole="button" accessibilityLabel={'XP breakdown for '+journalTitle(q)} accessibilityState={{expanded}} onPress={()=>setExpanded(v=>!v)} style={{...row,minHeight:44,paddingHorizontal:7,borderRadius:16,backgroundColor:'#E0EBDD'}}><Text style={{fontSize:12,color:sage,fontWeight:'600'}}>+{q.xp||0} XP</Text><Ionicons name={expanded?'chevron-up':'chevron-down'} size={12} color={sage}/></Pressable>:<Text style={{fontSize:12,color:gold,fontWeight:'600'}}>+{q.xp||0} XP</Text>}{count>0&&<><View style={{flex:1}}/><Ionicons name="images-outline" size={13} color={muted}/><Text style={small}>{count} {count===1?'memory':'memories'}</Text></>}</View>
 {highlight&&<View testID={'journal-highlight-'+q.id} style={{...row,alignItems:'flex-start'}}><Ionicons name={highlight.icon} size={16} color={gold}/><Text style={{flex:1,color:'#80682F',fontSize:12,lineHeight:17}}>{highlight.text}</Text></View>}
 {expanded&&canExpand&&<XPBreakdown quest={q} attributes testID={'journal-xp-breakdown-'+q.id}/>}
 </View>;
}
function Milestone({item}){const p=iconPalette(item.attribute);const label=item.kind==='player'?'LEVEL UP':item.kind==='hobby'?'HOBBY LEVEL UP':item.event==='level'?'JOB LEVEL UP':item.kind==='job'?'NEW JOB UNLOCKED':'NEW SKILL DISCOVERED';return <View style={{...card,backgroundColor:'#F3EACF',borderColor:'#E1D1A5',flexDirection:'row',alignItems:'center'}}><Ionicons name={item.icon||'sparkles-outline'} size={23} color={item.attribute?p[1]:gold}/><View style={{flex:1,gap:3}}><Text style={{fontSize:9,letterSpacing:.8,color:'#94783D'}}>{label}</Text><Text style={{fontSize:13,color:sage,fontWeight:'600'}}>{milestoneTitle(item)}</Text></View></View>}

const xpOf=entries=>entries.reduce((n,e)=>n+(Number(e.q.xp)||0),0);
function PeriodDivider({title,entries,open,onToggle,year=false,id}){
 const body=<><View style={{...row,gap:12}}><Text style={{fontFamily:'serif',fontSize:year?26:21,color:ink}}>{title}</Text><View style={{height:1,backgroundColor:year?'#B9C8AF':line,flex:1}}/>{onToggle&&<Ionicons name={open?'chevron-up':'chevron-down'} size={18} color={muted}/>}</View><Text style={small}>{entries.length} {entries.length===1?'adventure':'adventures'} · +{xpOf(entries).toLocaleString()} XP</Text></>;
 return onToggle?<Pressable testID={id} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{expanded:open}} onPress={onToggle} style={{gap:6,paddingVertical:6}}>{body}</Pressable>:<View style={{gap:6}}>{body}</View>;
}
function DayFeed({day,gallery,Art,onOpen,reelForQuest}){
 const showTime=day.entries.length>1;
 return <View style={{gap:12}}>{gallery?<><View style={row}><Text style={{fontSize:13,fontWeight:'600',color:sage}}>{day.day?day.weekday+' '+day.day:'Date not recorded'}</Text><View style={{flex:1,height:1,backgroundColor:line}}/></View>{Array.from({length:Math.ceil(day.entries.length/2)},(_,i)=><View key={i} style={{flexDirection:'row',gap:12}}>{day.entries.slice(i*2,i*2+2).map(entry=><Entry key={entry.q.id} {...{entry,gallery,Art,onOpen,reelForQuest,showTime}}/>)}{day.entries.length===i*2+1&&<View style={{flex:1}}/>}</View>)}</>:day.entries.map((entry,i)=><View key={entry.q.id} style={{flexDirection:'row',gap:12}}><View style={{width:44,alignItems:'center',gap:4}}>{i===0&&<><Text style={{fontFamily:'serif',fontSize:24,color:sage}}>{day.day||'·'}</Text><Text style={{...small,textTransform:'uppercase'}}>{day.weekday||'N/A'}</Text></>}{showTime&&!!entry.time&&<Text style={{fontSize:11,color:muted,fontVariant:['tabular-nums']}}>{entry.time}</Text>}<View style={{width:8,height:8,borderRadius:4,backgroundColor:iconPalette(journalHobby(entry.q))[1]}}/><View style={{width:1,flex:1,backgroundColor:line,minHeight:16}}/></View><View style={{flex:1,minWidth:0,gap:10}}><Entry {...{entry,gallery,Art,onOpen,reelForQuest,showTime}}/>{entry.milestones.filter(item=>{const h=journalHighlight(entry.q);return !h?.event||item.kind!==h.event.kind||String(item.id)!==String(h.event.id)||item.event!==h.event.event}).map((item,j)=><Milestone key={j} item={item}/>)}</View></View>)}</View>;
}
export default function JournalIndex({history,gallery,onView,hobby,onHobby,search,onSearch,contribution,contributionLabel,onClearContribution,onOpen,Art,reelForQuest}){
 const scroll=useRef(null),[filters,F]=useState(false),[overrides,O]=useState({});
 const sections=useMemo(()=>journalSections(history,{hobby,search,contribution}),[history,hobby,search,contribution]);
 const archive=journalArchive(sections);
 const total=history.filter(q=>q.outcome!=='abandoned'),xp=total.reduce((n,q)=>n+(Number(q.xp)||0),0);
 const active=!!(search.trim()||hobby!=='All'||contribution);
 const scope=JSON.stringify([hobby,search,contribution]);
 const isOpen=key=>overrides[scope+'|'+key]??active;
 const toggle=key=>O(old=>({...old,[scope+'|'+key]:!(old[scope+'|'+key]??active)}));
 const resetScroll=()=>scroll.current?.scrollTo({y:0,animated:false});
 const month=section=>{const locked=section.current,open=locked||isOpen(section.key);return <View key={section.key} style={{gap:16}}><PeriodDivider title={section.title} entries={section.entries} open={open} onToggle={locked?undefined:()=>toggle(section.key)} id={'journal-month-'+section.key}/>{open&&journalDays(section.entries).map(day=><DayFeed key={day.key} {...{day,gallery,Art,onOpen,reelForQuest}}/>)}</View>};
 return <ScrollView ref={scroll} style={{flex:1}} contentContainerStyle={{paddingHorizontal:18,paddingBottom:32}} stickyHeaderIndices={[1]} keyboardShouldPersistTaps="handled">
 <View style={{gap:10,paddingTop:4,paddingBottom:12}}>
 <View style={{...row,justifyContent:'space-between'}}><Text accessibilityRole="header" style={{fontFamily:'serif',fontSize:23,color:ink}}>Journal</Text><JournalSprig/></View>
 <View style={{...row,backgroundColor:'#F0EBDD',borderRadius:12,paddingHorizontal:12,paddingVertical:9,minHeight:44,gap:8}}>
 <View style={{flex:1,flexDirection:'row',alignItems:'center',gap:6,minWidth:0}} accessible accessibilityLabel={total.length+' '+(total.length===1?'adventure':'adventures')}><Ionicons name="book-outline" size={18} color={sage}/><Text numberOfLines={1} adjustsFontSizeToFit style={{flexShrink:1,fontSize:13,color:muted}}><Text style={{fontSize:15,color:ink,fontWeight:'600'}}>{total.length}</Text> {total.length===1?'adventure':'adventures'}</Text></View>
 <View style={{width:1,height:22,backgroundColor:line}}/>
 <View style={{flex:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,minWidth:0}} accessible accessibilityLabel={xp.toLocaleString()+' XP earned'}><Ionicons name="sparkles-outline" size={18} color={gold}/><Text numberOfLines={1} adjustsFontSizeToFit style={{flexShrink:1,fontSize:15,fontWeight:'600',color:gold}}>{xp.toLocaleString()} XP</Text></View>
 </View></View>
 <View style={{backgroundColor:bg,paddingBottom:20,paddingTop:8}}>
 <View style={{...row,justifyContent:'space-between',gap:18,marginBottom:filters?16:0}}><Pressable testID="journal-filter-toggle" accessibilityRole="button" accessibilityLabel="Filters" accessibilityState={{expanded:filters}} onPress={()=>{Keyboard.dismiss();F(v=>!v)}} style={{...row,minHeight:44,flex:1,gap:9,paddingVertical:8,paddingRight:6}}><Ionicons name="options-outline" size={22} color={sage}/><Text numberOfLines={1} style={{color:sage,fontWeight:'600',fontSize:14,flexShrink:1}}>{hobby==='All'?'Filters':HOBBIES.find(([k])=>k===hobby)?.[1]||hobby}</Text>{active&&<View style={{width:6,height:6,borderRadius:3,backgroundColor:gold}}/>}<Ionicons name={filters?'chevron-up':'chevron-down'} size={16} color={muted}/></Pressable><View style={{flexDirection:'row',backgroundColor:'#EEE9DE',borderRadius:12,padding:3,gap:3}}>{[['Timeline',false,'list-outline'],['Gallery',true,'grid-outline']].map(([label,value,icon])=><Pressable key={label} testID={'journal-view-'+label.toLowerCase()} accessibilityRole="button" accessibilityLabel={label+' view'} accessibilityState={{selected:gallery===value}} onPress={()=>{onView(value);resetScroll()}} style={{width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:9,backgroundColor:gallery===value?paper:'transparent'}}><Ionicons name={icon} size={23} color={gallery===value?ink:muted}/></Pressable>)}</View></View>
 {filters&&<View style={{gap:14}}><View style={{gap:10}}>{[0,1].map(i=><View key={i} style={{flexDirection:'row',gap:10}}>{HOBBIES.slice(i*3,i*3+3).map(([key,label])=>{const p=key==='All'?['#EEE9DE',sage]:iconPalette(key);return <Pressable key={key} testID={'journal-hobby-'+key} accessibilityRole="button" accessibilityLabel={'Filter '+label} accessibilityState={{selected:hobby===key}} onPress={()=>{onHobby(key);resetScroll()}} style={{flex:1,minHeight:60,alignItems:'center',justifyContent:'center',gap:4,padding:6,borderRadius:12,borderWidth:1,borderColor:hobby===key?p[1]:line,backgroundColor:hobby===key?p[0]:paper}}><HobbyIcon name={key} size={28}/><Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:12,color:hobby===key?sage:muted,fontWeight:hobby===key?'700':'400'}}>{label}</Text></Pressable>})}</View>)}</View>
 <View style={{...row,backgroundColor:paper,borderWidth:1,borderColor:line,borderRadius:10,paddingHorizontal:12,minHeight:44}}><Ionicons name="search-outline" size={18} color={muted}/><TextInput testID="journal-search" accessibilityLabel="Find a memory" placeholder="Find a memory..." placeholderTextColor={muted} value={search} onChangeText={onSearch} style={{flex:1,color:ink,fontSize:14,paddingVertical:8}}/>{!!search&&<Pressable accessibilityLabel="Clear search" onPress={()=>onSearch('')} hitSlop={8}><Ionicons name="close-circle-outline" size={20} color={muted}/></Pressable>}</View></View>}
 {contribution&&<Pressable accessibilityRole="button" onPress={onClearContribution} style={{...row,padding:6,marginTop:8}}><Text style={{flex:1,color:sage,fontSize:12}}>Clear filter · {contributionLabel}</Text><Ionicons name="close-circle-outline" size={18} color={sage}/></Pressable>}
 </View>
 <View style={{gap:26}}>{!sections.length?<View style={{alignItems:'center',paddingVertical:26,gap:8}}><Ionicons name="book-outline" size={30} color={gold}/><Text style={{fontFamily:'serif',fontSize:21,color:ink}}>{total.length?'No matching memories':'Your story starts here'}</Text><Text style={small}>{total.length?'Try another hobby or search.':'Complete an adventure to begin your journal.'}</Text>{!!total.length&&<Pressable accessibilityRole="button" onPress={()=>{onSearch('');onHobby('All');onClearContribution()}}><Text style={{color:sage,textDecorationLine:'underline',padding:10}}>Show all adventures</Text></Pressable>}</View>:archive.map(node=>node.kind==='month'?month(node):<View key={node.key} style={{gap:20}}><PeriodDivider title={node.title} entries={node.months.flatMap(m=>m.entries)} open={isOpen(node.key)} onToggle={()=>toggle(node.key)} year id={'journal-year-'+node.key}/>{isOpen(node.key)&&node.months.map(month)}</View>)}</View>
 </ScrollView>;
}
