import {TreasureFeature} from './treasure-page';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {BackHandler,Image,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import Svg,{Circle,Line,Path,Polygon} from 'react-native-svg';
import {levelBand} from './progression-core.mjs';
import {labelIcon} from './taxonomy-labels.mjs';
import {journalTitle} from './journal-index-core.mjs';
import {CHARACTER_HOBBIES,discoveryCount,discoveryGroups,equippedJobTitle,jobTitleOptions,radarGeometry,recentAttributeAdventures,strongestAttribute} from './character-core.mjs';

const C={ink:'#383D35',sage:'#465744',soft:'#E8EDDF',line:'#E2DBCE',track:'#EAE2D8',white:'#FFFDF8',muted:'#77796E'};

function Glyph({icon,color,background,size=34}){
  return <View style={[styles.glyph,{backgroundColor:background,width:size,height:size}]}><Ionicons name={icon} color={color} size={Math.round(size*.54)}/></View>;
}

function Progress({fraction,large=false,label}){
  const percent=Math.round(fraction*100);
  return <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:100,now:percent}} style={[styles.track,large&&styles.largeTrack]}>
    <View style={[styles.fill,{width:percent+'%'}]}/>
  </View>;
}

function Profile({state,title,hasTitles,onChooseTitle,onInventory,disabled}){
  const xp=state.xp||0,band=levelBand(xp);
  return <View style={styles.profile}>
    <View style={styles.portrait}>{state.profilePhoto?<Image source={{uri:state.profilePhoto}} style={StyleSheet.absoluteFillObject} resizeMode="cover"/>:<Ionicons name="person-outline" size={30} color={C.sage}/>}</View>
    <View style={styles.flex}>
      {hasTitles&&<Pressable testID="character-choose-title" accessibilityRole="button" accessibilityLabel={title?'Change job title, '+title.name:'Choose job title'} disabled={disabled} onPress={onChooseTitle} style={styles.titleButton}>
        <Text style={styles.titleText} numberOfLines={1}>{title?.name||'Choose title'}</Text><Ionicons name="chevron-down" color={C.sage} size={15}/>
      </Pressable>}
      <Text style={styles.level}>Level {band.level}</Text>
      <View style={styles.between}>
        <Text style={styles.small}>{band.capped?xp+' XP':xp+' / '+band.high+' XP'}</Text>
        <Text style={styles.small}>{band.capped?'Max level':'Level '+(band.level+1)}</Text>
      </View>
      <Progress fraction={band.fraction} large label="Adventurer level progress"/>
    </View>
    <Pressable testID="open-inventory" accessibilityRole="button" accessibilityLabel="Open inventory" disabled={disabled} onPress={onInventory} style={[styles.inventoryButton,disabled&&styles.disabled]}>
      <Ionicons name="bag-handle-outline" size={24} color={C.sage}/>
    </Pressable>
  </View>;
}

const toPoints=points=>points.map(({x,y})=>x+','+y).join(' ');

function AttributeRadar({attributes}){
  const geometry=radarGeometry(attributes);
  const {center,axes,rings,points,empty}=geometry;
  const strongest=strongestAttribute(attributes);
  return <View testID="character-radar" style={styles.radar}>
    <View style={styles.radarPlot}>
      <Svg width="100%" height="100%" viewBox="0 0 340 265" pointerEvents="none" accessible accessibilityLabel={'Relative attribute XP: '+CHARACTER_HOBBIES.map(hobby=>hobby.label+' '+(attributes?.[hobby.key]||0)).join(', ')}>
        {rings.map((ring,i)=><Polygon key={i} points={toPoints(ring)} fill="none" stroke="#DBDED0"/>)}
        {axes.map(({x,y},i)=><Line key={i} x1={center.x} y1={center.y} x2={x} y2={y} stroke="#DBDED0"/>)}
        {!empty&&<><Polygon points={toPoints(points)} fill="#729573" fillOpacity={.27} stroke="#557858" strokeWidth={2.1} strokeLinejoin="round"/>
          {points.map(({x,y},i)=><Circle key={i} cx={x} cy={y} r={3.6} fill="#557858" stroke={C.white} strokeWidth={1.4}/>)}</>}
      </Svg>
      {CHARACTER_HOBBIES.map((hobby,i)=>{
        const left=(center.x+(axes[i].x-center.x)*1.35)/340*100+'%';
        const top=(center.y+(axes[i].y-center.y)*1.35)/265*100+'%';
        return <View key={hobby.key} testID={'radar-icon-'+hobby.key} style={[styles.axisIcon,{left,top}]} pointerEvents="none">
          <Glyph icon={hobby.icon} color={hobby.color} background={hobby.background} size={30}/>
          {strongest===hobby.key&&<View testID={'radar-strongest-'+hobby.key} accessible accessibilityLabel={'Strongest hobby: '+hobby.label} style={styles.crown}>
            <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M3 6l5 5 4-8 4 8 5-5-3 12H6zM6 21h12" fill="#E5C577" stroke="#987229" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round"/></Svg>
          </View>}
        </View>;
      })}
    </View>
  </View>;
}

function AttributeRows({attributes,onOpen,disabled}){
  return <View style={styles.list}>
    {CHARACTER_HOBBIES.map((hobby,index)=>{
      const xp=attributes?.[hobby.key]||0,band=levelBand(xp,'hobby');
      return <Pressable key={hobby.key} testID={'character-attribute-'+hobby.key} accessibilityRole="button" accessibilityLabel={hobby.label+', level '+band.level+', '+xp+' XP'} disabled={disabled} onPress={()=>onOpen(hobby.key)} style={[styles.attributeRow,index>0&&styles.rowDivider,disabled&&styles.disabled]}>
        <Glyph icon={hobby.icon} color={hobby.color} background={hobby.background} size={32}/>
        <View style={styles.flex}>
          <View style={styles.between}>
            <Text style={[styles.attributeName,{color:hobby.color}]}>{hobby.label}</Text>
            <Text style={styles.small}>Lv. {band.level} · {xp} XP</Text>
          </View>
          <Progress fraction={band.fraction} label={hobby.label+' level progress'}/>
        </View>
        <Ionicons name="chevron-forward" size={16} color="#91A08A"/>
      </Pressable>;
    })}
  </View>;
}

function DiscoveryShortcut({kind,count,onOpen,disabled}){
  const jobs=kind==='job',title=jobs?'Jobs':'Skills';
  return <Pressable testID={'character-open-'+kind+'s'} accessibilityRole="button" accessibilityLabel={title+', '+count+' discovered'} disabled={disabled} onPress={onOpen} style={[styles.shortcut,disabled&&styles.disabled]}>
    <View style={styles.between}>
      <Glyph icon={jobs?'briefcase-outline':'leaf-outline'} color={jobs?'#987229':'#4D7C62'} background={jobs?'#F4EBD4':'#E2ECE0'}/>
      <Ionicons name="chevron-forward" color="#91A08A" size={18}/>
    </View>
    <Text style={styles.shortcutTitle}>{title}</Text>
    <Text style={styles.muted}>{count} discovered</Text>
  </Pressable>;
}

function Heading({title,Info,infoTopic=title}){
  return <View style={styles.between}>
    <Text style={styles.heading}>{title}</Text>
    {Info&&<Info topic={infoTopic}/>}
  </View>;
}

function Collection({kind,groups,onJournal,disabled,Info}){
  const jobs=kind==='job',title=jobs?'Jobs':'Skills';
  return <>
    <Heading title={title} Info={Info}/>
    <Text style={styles.muted}>{discoveryCount(groups)} discovered</Text>
    {groups.length===0&&<View style={styles.empty}><Text style={styles.muted}>{jobs?'Discover jobs by completing related adventures.':'Discover skills as you complete adventures.'}</Text></View>}
    {groups.map(({hobby,entries})=><View key={hobby.key} style={styles.group} testID={'character-'+kind+'-group-'+hobby.key}>
      <View style={styles.row}>
        <Glyph icon={hobby.icon} color={hobby.color} background={hobby.background} size={30}/>
        <Text style={[styles.groupTitle,{color:hobby.color}]}>{hobby.label}</Text>
      </View>
      <View style={styles.list}>
        {entries.map((entry,index)=>{
          const status=jobs?'Level '+entry.level:entry.stage[0].toUpperCase()+entry.stage.slice(1);
          const row=<><Glyph icon={labelIcon(entry.name,kind)} color={hobby.color} background={hobby.background} size={32}/>
            <Text style={[styles.discoveryName,styles.discoveryText]}>{entry.name}</Text><Text style={styles.discoveryStatus}>{status}</Text>
            {jobs&&<Ionicons name="chevron-forward" color="#91A08A" size={16}/>}</>;
          const style=[styles.discoveryRow,index>0&&styles.rowDivider];
          return jobs?<Pressable key={entry.id} testID={'character-job-'+entry.id} accessibilityRole="button" accessibilityLabel={entry.name+', '+status} style={[style,disabled&&styles.disabled]} disabled={disabled} onPress={()=>onJournal({group:'jobs',key:entry.id})}>{row}</Pressable>:<View key={entry.id} testID={'character-skill-'+entry.id} style={style}>{row}</View>;
        })}
      </View>
    </View>)}
  </>;
}

function JobTitlePicker({options,title,onSelect,disabled}){
  return <>
    <Heading title="Choose your title"/>
    <View style={styles.list}>
      {options.map((entry,index)=><Pressable key={entry.id} testID={'character-title-'+entry.id} accessibilityRole="button" accessibilityLabel={'Equip '+entry.name} accessibilityState={{selected:title?.id===entry.id}} disabled={disabled} onPress={()=>onSelect(entry.id)} style={[styles.discoveryRow,index>0&&styles.rowDivider,disabled&&styles.disabled]}>
        <Glyph icon={labelIcon(entry.name,'job')} color={C.sage} background={C.soft} size={32}/>
        <Text style={[styles.discoveryName,styles.discoveryText]}>{entry.name}</Text>
        {title?.id===entry.id&&<Ionicons name="checkmark-circle" size={22} color={C.sage}/>}
      </Pressable>)}
    </View>
    {title&&<Pressable testID="character-clear-title" accessibilityRole="button" disabled={disabled} onPress={()=>onSelect(null)} style={[styles.secondaryButton,disabled&&styles.disabled]}><Text style={styles.buttonText}>Remove title</Text></Pressable>}
  </>;
}

function AttributeDetail({state,hobby,onJournal,onOpenQuest,disabled}){
  const xp=state.attributes?.[hobby.key]||0,band=levelBand(xp,'hobby');
  const recent=recentAttributeAdventures(state.history,hobby.key);
  return <>
    <View style={styles.row}><Glyph icon={hobby.icon} color={hobby.color} background={hobby.background} size={40}/><Text style={[styles.heading,{color:hobby.color}]}>{hobby.label}</Text></View>
    <View style={styles.detailProgress}>
      <Text style={styles.muted}>Level {band.level}</Text>
      <Text style={styles.detailXP}>{xp} XP</Text>
      <Text style={styles.muted}>{band.capped?'Max level':(band.high-xp)+' XP to Level '+(band.level+1)}</Text>
      <Progress fraction={band.fraction} large label={hobby.label+' level progress'}/>
    </View>
    <Text style={styles.description}>{hobby.description}</Text>
    <Heading title="Recent adventures"/>
    {recent.length===0?<View style={styles.empty}><Text style={styles.muted}>Your contributing adventures will appear here.</Text></View>:<View style={styles.list}>
      {recent.map((quest,index)=><Pressable key={quest.id} accessibilityRole="button" accessibilityLabel={'Open '+journalTitle(quest)} disabled={disabled} onPress={()=>onOpenQuest(quest.id)} style={[styles.discoveryRow,index>0&&styles.rowDivider,disabled&&styles.disabled]}>
        <Glyph icon="book-outline" color={hobby.color} background={hobby.background} size={32}/>
        <View style={styles.discoveryText}><Text style={styles.discoveryName}>{journalTitle(quest)}</Text><Text style={styles.muted}>+{quest.gains.attributes[hobby.key]} XP</Text></View>
        <Ionicons name="chevron-forward" color="#91A08A" size={16}/>
      </Pressable>)}
    </View>}
    <Pressable accessibilityRole="button" disabled={disabled} onPress={()=>onJournal({group:'attributes',key:hobby.key})} style={[styles.secondaryButton,disabled&&styles.disabled]}><Text style={styles.buttonText}>View journal contributions</Text></Pressable>
  </>;
}

export default function CharacterPage({state,onInventory,onJournal,onOpenQuest,onEquipTitle,onTreasure,disabled,Info}){
  const [page,setPage]=useState('overview');
  const overview=page==='overview',attribute=CHARACTER_HOBBIES.find(hobby=>hobby.key===page);
  const jobs=useMemo(()=>discoveryGroups(state,'job'),[state]);
  const skills=useMemo(()=>discoveryGroups(state,'skill'),[state]);
  const titleOptions=useMemo(()=>jobTitleOptions(state),[state]);
  const title=equippedJobTitle(state);
  async function selectTitle(id){if(await onEquipTitle(id))setPage('overview');}
  const offset=useRef(0);
  useEffect(()=>{
    if(Platform.OS!=='android'||overview)return;
    const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{
      setPage('overview');
      return true;
    });
    return ()=>subscription.remove();
  },[overview]);
  return <ScrollView key={page} testID={'character-page-'+page} style={styles.root} contentContainerStyle={styles.content}
    contentOffset={overview?{x:0,y:offset.current}:undefined} onScroll={overview?event=>{offset.current=event.nativeEvent.contentOffset.y}:undefined} scrollEventThrottle={16}>
    {overview?<>
      <Text accessibilityRole="header" testID="character-heading" style={styles.pageTitle}>Character</Text>
      <Profile state={state} title={title} hasTitles={titleOptions.length>0} onChooseTitle={()=>setPage('title')} onInventory={onInventory} disabled={disabled}/>
      <View style={[styles.section,styles.attributeSection]}>
        <AttributeRadar attributes={state.attributes}/>
        <Heading title="Your attributes" Info={Info} infoTopic="Attributes"/>
        <AttributeRows attributes={state.attributes} onOpen={setPage} disabled={disabled}/>
      </View>
      <View style={styles.section}>
        <Heading title="Your discoveries"/>
        <View style={styles.shortcuts}>
          <DiscoveryShortcut kind="job" count={discoveryCount(jobs)} onOpen={()=>setPage('jobs')} disabled={disabled}/>
          <DiscoveryShortcut kind="skill" count={discoveryCount(skills)} onOpen={()=>setPage('skills')} disabled={disabled}/>
        </View>
      </View>
      <View style={styles.section}>
        <Heading title="Your treasures"/>
        <TreasureFeature state={state} onOpen={onTreasure} disabled={disabled}/>
      </View>
    </>:<>
      <Pressable testID="character-back" accessibilityRole="button" accessibilityLabel="Back to character" onPress={()=>setPage('overview')} style={styles.back}><Ionicons name="arrow-back" color={C.sage} size={23}/><Text style={styles.buttonText}>Character</Text></Pressable>
      {page==='title'?<JobTitlePicker options={titleOptions} title={title} onSelect={selectTitle} disabled={disabled}/>:attribute?<AttributeDetail state={state} hobby={attribute} onJournal={onJournal} onOpenQuest={onOpenQuest} disabled={disabled}/>:<Collection kind={page==='jobs'?'job':'skill'} groups={page==='jobs'?jobs:skills} onJournal={onJournal} disabled={disabled} Info={Info}/>}
    </>}
  </ScrollView>;
}

const styles=StyleSheet.create({
  root:{flex:1},
  content:{paddingHorizontal:16,paddingTop:10,paddingBottom:24,gap:16},
  pageTitle:{fontFamily:'serif',fontSize:23,color:'#193D2D'},
  titleButton:{flexDirection:'row',alignItems:'center',alignSelf:'flex-start',maxWidth:'100%',gap:4,minHeight:28},
  titleText:{flexShrink:1,fontSize:13,color:C.sage,fontWeight:'600'},
  profile:{flexDirection:'row',alignItems:'center',gap:12},
  portrait:{width:60,height:60,borderRadius:30,backgroundColor:C.soft,borderWidth:1,borderColor:'#D5DECE',overflow:'hidden',alignItems:'center',justifyContent:'center'},
  flex:{flex:1,minWidth:0,gap:5},
  level:{fontFamily:'serif',fontSize:25,fontWeight:'600',color:C.ink},
  between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  row:{flexDirection:'row',alignItems:'center',gap:8},
  muted:{fontSize:13,lineHeight:18,color:C.muted},
  small:{fontSize:11,color:C.muted,fontVariant:['tabular-nums']},
  track:{backgroundColor:C.track,borderRadius:6,height:5,overflow:'hidden'},
  largeTrack:{height:8},
  fill:{height:'100%',borderRadius:6,backgroundColor:C.sage},
  inventoryButton:{width:44,height:44,borderRadius:13,backgroundColor:C.soft,alignItems:'center',justifyContent:'center'},
  heading:{fontFamily:'serif',fontSize:23,fontWeight:'600',color:C.ink},
  section:{gap:9},
  attributeSection:{gap:14},
  radar:{alignSelf:'center',width:'100%',maxWidth:420},
  radarPlot:{width:'100%',aspectRatio:340/265,position:'relative'},
  axisIcon:{position:'absolute',width:30,height:30,marginLeft:-15,marginTop:-15},
  crown:{position:'absolute',right:-8,top:-8},
  glyph:{borderRadius:10,alignItems:'center',justifyContent:'center',flexShrink:0},
  list:{backgroundColor:C.white,borderWidth:1,borderColor:C.line,borderRadius:16,paddingHorizontal:12,overflow:'hidden'},
  attributeRow:{flexDirection:'row',alignItems:'center',gap:12,minHeight:60,paddingVertical:10},
  rowDivider:{borderTopWidth:StyleSheet.hairlineWidth,borderColor:C.line},
  attributeName:{fontSize:14,fontWeight:'600'},
  shortcuts:{flexDirection:'row',gap:10},
  shortcut:{flex:1,backgroundColor:C.white,borderWidth:1,borderColor:C.line,borderRadius:16,padding:12,gap:6},
  shortcutTitle:{fontSize:15,fontWeight:'600',color:C.ink},
  back:{flexDirection:'row',alignItems:'center',gap:8,minHeight:44},
  buttonText:{fontWeight:'600',fontSize:14,color:C.sage},
  group:{gap:8},
  groupTitle:{fontSize:16,fontWeight:'600'},
  discoveryRow:{flexDirection:'row',alignItems:'center',gap:10,minHeight:58,paddingVertical:10},
  discoveryText:{flex:1,minWidth:0,gap:3},
  discoveryName:{fontSize:15,fontWeight:'600',color:C.ink},
  discoveryStatus:{fontSize:12,color:C.muted,flexShrink:0},
  detailProgress:{backgroundColor:C.soft,borderRadius:16,padding:16,gap:10},
  detailXP:{fontFamily:'serif',fontSize:29,color:C.sage,fontWeight:'600'},
  description:{fontSize:15,lineHeight:22,color:C.muted},
  empty:{borderColor:C.line,borderWidth:1,borderRadius:16,padding:14,backgroundColor:C.white},
  secondaryButton:{borderWidth:1,borderColor:C.line,backgroundColor:C.white,borderRadius:12,minHeight:48,alignItems:'center',justifyContent:'center',padding:12},
  disabled:{opacity:.55},
});
