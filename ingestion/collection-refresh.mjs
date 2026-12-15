import {createHash} from 'node:crypto';
import {canonical,select} from './parser.mjs';

// The fingerprint covers only classifier input, not export timestamps or collection order.
const text=v=>typeof v==='string'?v.normalize('NFC').replace(/\s+/g,' ').trim():'';
const contentText=v=>text(v).replace(/https?:\/\/\S+/gi,'').trim();
const words=v=>contentText(v).match(/[\p{L}\p{N}]+/gu)||[];
export function classificationInput(reel){
 return {title:contentText(reel.title),description:contentText(reel.description),hashtags:[...new Set((reel.hashtags||[]).map(text).filter(Boolean))].sort()};
}
export function fingerprint(reel){return createHash('sha256').update(JSON.stringify(classificationInput(reel))).digest('hex')}
// A conservative preflight, not a guarantee that content is actionable. Tag-only
// and link-only records require review; they must not trigger paid web search.
export function hasEvidence(reel){
 const m=classificationInput(reel);
 const vocabulary=new Set(words(m.title+' '+m.description).map(x=>x.toLowerCase()));
 return vocabulary.size>=3;
}
function coverage(rows){
 const total=rows.length, count=fn=>rows.filter(fn).length;
 return {total,title:count(r=>!!contentText(r.title)),caption:count(r=>!!contentText(r.description)),hashtags:count(r=>classificationInput(r).hashtags.length>0),creator:count(r=>!!text(r.creator)),evidenceReady:count(hasEvidence),needsReview:count(r=>!hasEvidence(r)),linkOnly:count(r=>!contentText(r.title)&&!contentText(r.description)&&!classificationInput(r).hashtags.length)};
}
function index(snapshot,collections){
 if(!snapshot)return new Map();
 return new Map(select(snapshot,collections).map(r=>[canonical(r.url),r]));
}
export function planRefresh({previous=null,current,collections,knownUrls=[]}){
 if(!Array.isArray(collections)||!collections.length||collections.some(c=>typeof c!=='string'||!c.trim()))throw Error('Choose at least one collection');
 const selected=[...new Set(collections)];
 const before=index(previous,selected),after=index(current,selected);
 const known=new Set(knownUrls.map(canonical));
 const changes={new:[],updated:[],unchanged:[],alreadyImported:[],missing:[]};
 const ready=[],review=[];
 for(const [url,reel] of after){
  const old=before.get(url);
  let kind;
  if(known.has(url)){kind='alreadyImported';}
  else if(!old){kind='new';}
  else if(fingerprint(old)!==fingerprint(reel)){kind='updated';}
  else{kind='unchanged';}
  changes[kind].push(url);
  if(kind==='new'||kind==='updated'){
   (hasEvidence(reel)?ready:review).push({url,kind,fingerprint:fingerprint(reel),metadata:classificationInput(reel)});
  }
 }
 for(const url of before.keys())if(!after.has(url))changes.missing.push(url);
 return {collections:selected,coverage:coverage([...after.values()]),changes,ready,review};
}
// Aggregate output intentionally contains no captions, usernames, URLs or tokens.
export function summarizeRefresh(plan){
 return {collections:plan.collections,coverage:plan.coverage,changes:Object.fromEntries(Object.entries(plan.changes).map(([k,v])=>[k,v.length])),candidates:{metadataReady:plan.ready.length,needsReview:plan.review.length},paidRequests:0,missingAction:'preserve existing adventures'};
}

export function summarizeInventory(snapshot){
 return {collections:snapshot.collections.map(name=>({name,reels:snapshot.reels.filter(r=>r.collections?.includes(name)).length})),coverage:coverage(snapshot.reels),unassignedReels:snapshot.reels.filter(r=>!r.collections?.length).length,paidRequests:0};
}
