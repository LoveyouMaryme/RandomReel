export const HOBBIES=[['social','Social'],['physical','Physical'],['creative','Creativity'],['intellectual','Mind'],['manual','Hands']];
const pattern=/https:\/\/(?:(?:www|m)\.)?instagram\.com\/reels?\/([A-Za-z0-9_-]{1,64})(?=[/?#\s]|$)/i;
export const reelCode=text=>typeof text==='string'?text.match(pattern)?.[1]||null:null;
export const reelUrl=text=>{const c=reelCode(text);return c?'https://www.instagram.com/reel/'+c+'/':null};
export const isCustom=url=>typeof url==='string'&&url.startsWith('sidebloom://adventure/');
export function alreadySaved(s,url){const code=reelCode(url);return [...(s.reels||[]),...(s.active||[]),...(s.history||[])].some(r=>r.url===url||(code&&reelCode(r.url)===code))}
export const pendingImports=(s,items)=>items.filter(item=>reelUrl(item.url)&&!alreadySaved(s,item.url));
const clean=v=>typeof v==='string'?v.trim():'';
export function suggestedDraft(item){
 const note=clean(item?.text).replace(/https?:\/\/[^\s]+/gi,'').trim(),first=note.split(/\r?\n/)[0].trim();
 const match=[[/^(bake|cook|sew|knit|crochet|garden|repair|organize|clean)\b/i,'manual'],[/^(paint|draw|sketch|craft|photograph|write a poem|make art)\b/i,'creative'],[/^(walk|hike|stretch|dance|run|practice yoga|play volleyball)\b/i,'physical'],[/^(read|study|learn|practice coding|solve)\b/i,'intellectual'],[/^(call|visit|invite|host|meet)\b/i,'social']].find(([re])=>re.test(first));
 return {url:item?.url||'',title:match&&first.length<=100?first:'',objective:'',hobby:match?.[1]||'',minutes:'30',difficulty:2,job:'',skill:'',note:note.slice(0,2000),confirmed:false};
}
function taxonomyId(s,kind,value){const label=clean(value).slice(0,80);if(!label)return null;s.taxonomy||={job:{},skill:{}};s.taxonomy[kind]||={};const normalized=label.toLowerCase(),existing=Object.entries(s.taxonomy[kind]).find(([,v])=>typeof v==='string'&&v.trim().toLowerCase()===normalized);if(existing)return existing[0];const id='local:'+kind+':'+encodeURIComponent(normalized);s.taxonomy[kind][id]=label;return id}
export function addAdventure(s,draft,customId){
 const title=clean(draft.title),objective=clean(draft.objective)||title,rawUrl=clean(draft.url),url=rawUrl?reelUrl(rawUrl):'sidebloom://adventure/'+customId;
 if(!url||(!rawUrl&&!/^[A-Za-z0-9_-]{1,100}$/.test(customId||'')))throw Error('Enter a valid Instagram reel link or create a custom adventure.');
 if(alreadySaved(s,url))throw Error('This adventure is already in your collection.');
 const minutes=Number(draft.minutes),difficulty=Number(draft.difficulty);
 if(!title||title.length>100||objective.length>1000)throw Error('Enter an adventure name (up to 100 characters) and optional instructions.');
 if(!HOBBIES.some(([k])=>k===draft.hobby))throw Error('Choose a hobby.');
 if(!Number.isInteger(minutes)||minutes<1||minutes>10080)throw Error('Enter a duration from 1 to 10,080 minutes.');
 if(!Number.isInteger(difficulty)||difficulty<1||difficulty>5)throw Error('Choose a difficulty from 1 to 5.');
 if(draft.confirmed!==true)throw Error('Confirm that this is an appropriate activity for you.');
 const job=taxonomyId(s,'job',draft.job),skill=taxonomyId(s,'skill',draft.skill);
 const reel={url,source:'sidebloom-intake',added_at:new Date().toISOString(),mission:{identity:{name:title,kind:'actionable',objective},requirements:{difficulty,safety:'clear',active_minutes:{minimum:minutes,maximum:minutes}},progression:{primary_attribute:draft.hobby,secondary_attributes:[],job_ids:job?[job]:[],skill_ids:skill?[skill]:[]}}};
 s.reels.push(reel);return reel;
}

export function draftFromPrediction(item,result){
 const base=suggestedDraft(item),m=result?.mission;if(!m)return base;
 return {...base,title:m.identity?.name?.slice(0,100)||base.title,objective:m.identity?.objective?.slice(0,1000)||'',hobby:m.progression?.primary_attribute||base.hobby,minutes:m.requirements?.active_minutes?.maximum!=null?String(Math.ceil(m.requirements.active_minutes.maximum)):'',difficulty:m.requirements?.difficulty||null,job:m.progression?.jobs?.[0]||'',skill:m.progression?.skills?.[0]||'',aiSafety:m.requirements?.safety,aiSafetyNotes:m.requirements?.safety_notes||[],confirmed:false};
}
export function autoEligible(result){
 const m=result?.mission,i=m?.identity,r=m?.requirements,p=m?.progression,t=r?.active_minutes;
 return result?.status==='classified'&&i?.kind==='actionable'&&typeof i.name==='string'&&i.name.trim().length>0&&i.name.length<=100&&typeof i.objective==='string'&&i.objective.trim().length>0&&i.objective.length<=1000&&r?.safety==='clear'&&Number.isInteger(r.difficulty)&&r.difficulty>=1&&r.difficulty<=5&&Number.isFinite(t?.minimum)&&Number.isFinite(t?.maximum)&&t.minimum>=0&&t.maximum>=1&&t.maximum>=t.minimum&&t.maximum<=10080&&HOBBIES.some(([key])=>key===p?.primary_attribute);
}
export function addClassifiedAdventure(s,result){
 if(!autoEligible(result))throw Error('Classification needs review');
 const url=reelUrl(result.url);if(!url||alreadySaved(s,url))return false;
 const m=result.mission,p=m.progression,r=m.requirements;
 const ids=(kind,values)=>[...new Set((Array.isArray(values)?values:[]).filter(v=>typeof v==='string'&&v.trim()).slice(0,12).map(v=>taxonomyId(s,kind,v)).filter(Boolean))];
 const attributes=new Set(HOBBIES.map(([key])=>key));
 const reel={url,source:'sidebloom-intake',added_at:new Date().toISOString(),classification_model:result.model,classification_source:result.source,mission:{...m,requirements:{...r,prerequisite_skills:ids('skill',r.prerequisite_skill_names)},progression:{...p,secondary_attributes:[...new Set((Array.isArray(p.secondary_attributes)?p.secondary_attributes:[]).filter(a=>attributes.has(a)&&a!==p.primary_attribute))],job_ids:ids('job',p.jobs),skill_ids:ids('skill',p.skills)}}};
 s.reels.push(reel);return true;
}
