import {appendMemories,reflectionMemory,makeMemoryId,memoryItems} from './memory-core.mjs';
export function validReflection(v){return typeof v==='string'?!!v.trim():!!v&&['audio','video'].includes(v.kind)&&typeof v.uri==='string'&&v.uri.startsWith('file://')&&v.uri.length>7;}
export function startReflection(s,id,value){const q=s.active.find(q=>q.id===id);if(!q||q.before||!validReflection(value))throw Error('Complete a before reflection');q.before=value;}
export function addPhoto(s,id,photo){const q=s.active.find(q=>q.id===id)||s.history.find(q=>q.id===id);if(!q||typeof photo.uri!=='string'||!photo.uri.startsWith('file://'))throw Error('Invalid quest photo');appendMemories(q,[{...photo,id:makeMemoryId(),kind:'photo'}]);q.photos=[...(q.photos||[]),photo];}
export function removePhoto(s,id,uri){const q=s.active.find(q=>q.id===id)||s.history.find(q=>q.id===id);if(q){q.memory_timeline=memoryItems(q).filter(p=>p.uri!==uri);q.photos=(q.photos||[]).filter(p=>p.uri!==uri);if(q.cover_uri===uri)delete q.cover_uri;}}

// Stage locks are persisted through the existing started flag, including empty Before reflections.
export function beforeLocked(q){return !!(q.started||validReflection(q.before)||q.memories?.length||q.photos?.length||q.memory_timeline?.length||q.assessment)}
export function questStage(q){return q.assessment?'after':beforeLocked(q)?'during':'before'}
export function stageAccess(q,stage){if(stage==='before')return beforeLocked(q)?'read-only':'edit';if(stage==='during')return beforeLocked(q)?'edit':'locked';if(stage==='after')return q.assessment?'edit':'locked';throw Error('Unknown stage')}
export function confirmBefore(s,id,value){const q=s.active.find(q=>q.id===id);if(!q)throw Error('Unknown quest');if(!beforeLocked(q))q.before=validReflection(value)?value:'';q.started=true}
export function saveQuestMemory(s,id,value,at){const q=s.active.find(q=>q.id===id);if(!q||!beforeLocked(q)||!validReflection(value))throw Error('Invalid memory');q.started=true;appendMemories(q,[reflectionMemory(value,at)]);q.memories=[...(q.memories||[]),{value,at}]}

export const QUEST_STAGES=Object.freeze(['before','during','after']);
export const QUEST_SLIDE_MS=350;
export function stageDirection(from,to){const a=QUEST_STAGES.indexOf(from),b=QUEST_STAGES.indexOf(to);if(a<0||b<0)throw Error('Unknown stage');return Math.sign(b-a)}
export function reflectionTools(during=false){return during?['text','audio','video','photo']:['text','audio','video']}
