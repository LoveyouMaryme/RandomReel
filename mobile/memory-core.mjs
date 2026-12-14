export const STAGE_NAMES=Object.freeze({before:'Intention',during:'Journey',after:'Reflection'});
export const STAGE_ICONS=Object.freeze({before:'sunny-outline',during:'compass-outline',after:'book-outline'});
export const visualMemory=item=>item.kind==='photo'||item.kind==='video';
export function memoryItems(q){
 if(Array.isArray(q.memory_timeline))return q.memory_timeline;
 const items=[...(q.memories||[]).map((m,i)=>({id:'legacy-note-'+i,kind:typeof m.value==='string'?'text':m.value?.kind,value:m.value,uri:m.value?.uri,at:m.at,durationMillis:m.value?.durationMillis})),...(q.photos||[]).map((p,i)=>({...p,id:'legacy-photo-'+i,kind:'photo'}))].filter(m=>m.kind);
 // Known dates can be sorted; undated entries retain their original relative order.
 const dated=items.filter(m=>Number.isFinite(Date.parse(m.at))).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));let i=0;return items.map(m=>Number.isFinite(Date.parse(m.at))?dated[i++]:m);
}
export function appendMemories(q,items){const old=memoryItems(q),keys=new Set(old.flatMap(m=>[m.uri,m.sourceKey].filter(Boolean))),ids=new Set(old.map(m=>m.id));const next=[...old];for(const m of items){if(!m.id||ids.has(m.id)||!['photo','video','audio','text'].includes(m.kind))continue;if(m.kind==='text'?typeof m.value!=='string'||!m.value.trim():typeof m.uri!=='string'||!m.uri.startsWith('file://'))continue;if((m.uri&&keys.has(m.uri))||(m.sourceKey&&keys.has(m.sourceKey)))continue;next.push(m);ids.add(m.id);if(m.uri)keys.add(m.uri);if(m.sourceKey)keys.add(m.sourceKey)}q.memory_timeline=next;return next.length-old.length}
export function moveMemory(q,id,delta){const items=[...memoryItems(q)],from=items.findIndex(m=>m.id===id),to=from+delta;if(from<0||to<0||to>=items.length)return;[items[from],items[to]]=[items[to],items[from]];q.memory_timeline=items}
export function removeMemory(q,id){const items=memoryItems(q),m=items.find(x=>x.id===id);q.memory_timeline=items.filter(x=>x.id!==id);if(m?.uri===q.cover_uri)delete q.cover_uri}
export function memoryGroups(items){const groups=[];for(const item of items){const last=groups[groups.length-1];if(visualMemory(item)){if(last?.kind==='gallery')last.items.push(item);else groups.push({kind:'gallery',items:[item]})}else groups.push({kind:'memory',item})}return groups}
export function galleryLayout(items){const count=items.length;const hero=count===3||count===5?Math.max(0,items.findIndex(m=>m.kind==='video')):-1;const indices=Array.from({length:Math.min(6,count)},(_,i)=>i);return {hero,indices:hero<0?indices:[hero,...indices.filter(i=>i!==hero)],overflow:Math.max(0,count-6),columns:count===2||count===4?2:count>=6?3:1}}
export function savedDate(value){if(!value)return null;const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}):null}
export const makeMemoryId=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export function reflectionMemory(value,at=new Date().toISOString()){return {id:makeMemoryId(),kind:typeof value==='string'?'text':value.kind,value,uri:value?.uri,durationMillis:value?.durationMillis,at}}

export function captionMemory(q,id,caption){q.memory_timeline=memoryItems(q).map(m=>m.id===id?{...m,caption:String(caption).trim()}:m)}
