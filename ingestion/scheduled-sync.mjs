import {CumulativeExports} from './cumulative-exports.mjs';
import {CollectionSync} from './collection-sync.mjs';
import {classifyCloud} from './cloud-classification.mjs';
import {select} from './parser.mjs';
export const SYNC_ZONE='America/Toronto';
export const MAX_DAILY_AI=50,MAX_BULK_AI=500;
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:SYNC_ZONE,year:'numeric',month:'2-digit',day:'2-digit'});
const timeFormat=new Intl.DateTimeFormat('en-GB',{timeZone:SYNC_ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function localDay(now){const p=Object.fromEntries(dateFormat.formatToParts(now).map(x=>[x.type,x.value]));return [p.year,p.month,p.day].join('-');}
export function nextSync(now=new Date()){
 // Scan UTC hours rather than hard-coding an offset. 22:00 Toronto never falls in a DST gap.
 const start=Math.floor(now.getTime()/3600000)*3600000+3600000;
 for(let i=0;i<27;i++){const t=new Date(start+i*3600000);if(timeFormat.format(t)==='22:00')return t.toISOString();}
 throw Error('Unable to determine next scheduled synchronization');
}
export function settings(env=process.env){
 const account=env.SIDEBLOOM_SYNC_ACCOUNT;
 if(!/^[A-Za-z0-9._]{1,30}$/.test(account||''))throw Error('Configure SIDEBLOOM_SYNC_ACCOUNT');
 let collections;try{collections=JSON.parse(env.SIDEBLOOM_SYNC_COLLECTIONS_JSON||'[]')}catch{throw Error('Invalid collection configuration')}
 if(!Array.isArray(collections)||!collections.length||collections.some(c=>typeof c!=='string'||!c.trim()))throw Error('Configure SIDEBLOOM_SYNC_COLLECTIONS_JSON with exact selected collection names');
 const raw=env.SIDEBLOOM_SYNC_DAILY_AI_LIMIT||'0';
 if(!/^\d+$/.test(raw)||Number(raw)>MAX_DAILY_AI)throw Error('Daily AI limit must be 0–50');
 const bulkDay=env.SIDEBLOOM_SYNC_BULK_DAY,bulkRaw=env.SIDEBLOOM_SYNC_BULK_LIMIT;
 if(bulkDay||bulkRaw){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(bulkDay||'')||!/^\d+$/.test(bulkRaw||'')||Number(bulkRaw)<1||Number(bulkRaw)>MAX_BULK_AI)throw Error('Configure SIDEBLOOM_SYNC_BULK_DAY and SIDEBLOOM_SYNC_BULK_LIMIT (1–500)');
 }
 return {account:account.toLowerCase(),collections:[...new Set(collections)],dailyLimit:Number(raw),...(bulkDay?{bulkDay,bulkLimit:Number(bulkRaw)}:{})};
}
function schema(db){db.exec("CREATE TABLE IF NOT EXISTS scheduled_sync_runs(id INTEGER PRIMARY KEY,account TEXT NOT NULL,finished_at TEXT NOT NULL,summary TEXT NOT NULL); CREATE TABLE IF NOT EXISTS scheduled_sync_budget(account TEXT NOT NULL,day TEXT NOT NULL,reserved INTEGER NOT NULL,PRIMARY KEY(account,day)); CREATE TABLE IF NOT EXISTS scheduled_sync_bulk_start(account TEXT NOT NULL,day TEXT NOT NULL,PRIMARY KEY(account,day));");}
export function effectiveDailyLimit(config,day){
 if(!Number.isInteger(config.dailyLimit)||config.dailyLimit<0||config.dailyLimit>MAX_DAILY_AI)throw Error('Invalid daily AI limit');
 if(config.bulkDay===day){
  if(!Number.isInteger(config.bulkLimit)||config.bulkLimit<1||config.bulkLimit>MAX_BULK_AI)throw Error('Invalid bulk AI limit');
  return Math.max(config.dailyLimit,config.bulkLimit);
 }
 return config.dailyLimit;
}
export function bulkStartupAllowed(db,account,config,now=new Date()){
 const day=localDay(now);if(config.bulkDay!==day||!config.bulkLimit)return false;
 schema(db);
 return !db.prepare('SELECT 1 FROM scheduled_sync_bulk_start WHERE account=? AND day=?').get(account,day)
  &&!(db.prepare('SELECT reserved FROM scheduled_sync_budget WHERE account=? AND day=?').get(account,day)?.reserved||0);
}
export function syncStatus(db,account,now=new Date()){
 schema(db);
 const row=db.prepare('SELECT finished_at,summary FROM scheduled_sync_runs WHERE account=? ORDER BY id DESC LIMIT 1').get(account.toLowerCase());
 const used=db.prepare('SELECT reserved FROM scheduled_sync_budget WHERE account=? AND day=?').get(account.toLowerCase(),localDay(now))?.reserved||0;
 return {lastSuccessfulSync:row?.finished_at||null,lastSummary:row?JSON.parse(row.summary):null,nextScheduledSync:nextSync(now),timezone:SYNC_ZONE,automaticOnLaunch:false,aiAttemptsReservedToday:used};
}
// Limit pending counts to this refresh's selected reels. No URLs are returned.
class QueueSelectionCounts{
 constructor(db,urls){this.db=db;this.urls=urls;}
 counts(){const out={queued:0,processing:0,failed:0,completed:0};for(const row of this.db.prepare('SELECT status,count(*) n FROM classification_queue WHERE reel_url IN (SELECT value FROM json_each(?)) GROUP BY status').all(JSON.stringify(this.urls)))out[row.status]=row.n;return out;}
}
// Only the scheduled/manual workflow should write the cloud DB once enabled.
// A paid attempt consumes a durable daily reservation before the provider call.
// Manual and scheduled runs share the same local-date budget.
export async function scheduledSync({store,cloud,folder,head,source,config,provider=null,providerFactory=null,knownUrls=[],clock=()=>new Date(),onStage=()=>{},onProgress=()=>{},bulkStartup=false}){
 const {account,collections}=config,db=store.db;
 effectiveDailyLimit(config,localDay(clock()));
 schema(db);
 onStage('export');
 const result=await new CumulativeExports(db).refresh(source,account);
 if(result.status!=='ready')throw Error('No complete export inventory available; no classification attempted');
 onStage('selection');
 const sync=new CollectionSync(store),refresh=sync.apply(result,collections,{knownUrls});
 const day=localDay(clock()),budget=db.prepare('SELECT reserved FROM scheduled_sync_budget WHERE account=? AND day=?'),used=budget.get(account,day)?.reserved||0;
 const dailyLimit=effectiveDailyLimit(config,day),allowedUrls=select(result.inventory,collections).map(r=>r.url);
 if(bulkStartup){
  if(!bulkStartupAllowed(db,account,config,clock()))throw Error('Bulk startup authorization expired or already used');
  db.prepare('INSERT INTO scheduled_sync_bulk_start VALUES (?,?)').run(account,day);
 }
 onStage('checkpoint');
 head=await cloud.save(folder,db,head);
 onStage('classification');
 const usageExists=()=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='classification_usage'").get();
 const usageStart=usageExists()?db.prepare('SELECT coalesce(max(id),0) id FROM classification_usage').get().id:0;
 let ai={attempted:0,completed:0,failed:0,interrupted:0};
 const limit=Math.max(0,dailyLimit-used);
 if(limit){
  provider??=providerFactory?.();
  if(!provider)throw Error('AI provider configuration required for a positive daily limit');
  const reserve=db.prepare('INSERT INTO scheduled_sync_budget(account,day,reserved) VALUES (?,?,1) ON CONFLICT(account,day) DO UPDATE SET reserved=reserved+1');
  for(let remaining=limit;remaining>0;){
   if(localDay(clock())!==day)break;
   const batchLimit=Math.min(remaining,100);
   const batch=await classifyCloud({store,cloud,folder,head,provider,limit:batchLimit,allowedUrls,beforeAttempt:()=>{
    if(localDay(clock())!==day|| (budget.get(account,day)?.reserved||0)>=dailyLimit)throw Error('Daily classification allowance exhausted');
    reserve.run(account,day);
   },onProgress:progress=>onProgress({attempted:ai.attempted+progress.attempted,completed:ai.completed+progress.completed,failed:ai.failed+progress.failed,limit}),shouldContinue:()=>localDay(clock())===day});
   for(const key of ['attempted','completed','failed','interrupted'])ai[key]+=batch[key];
   // Resolve the checkpoint by actual head rather than inventing a generation object.
   head=await cloud.head(folder);
   if(head?.generation!==batch.generation)throw Error('Cloud state changed during classification');
   remaining-=batch.attempted;
   if(batch.failed||batch.interrupted||batch.attempted<batchLimit)break;
  }
 }
 const usage=usageExists()?db.prepare('SELECT count(*) recorded,coalesce(sum(input_tokens),0) inputTokens,coalesce(sum(output_tokens),0) outputTokens,count(estimated_usd) priced,sum(estimated_usd) usd FROM classification_usage WHERE id>?').get(usageStart):{recorded:0,inputTokens:0,outputTokens:0,priced:0,usd:null};
 const selectedQueue=new QueueSelectionCounts(db,allowedUrls).counts();
 onStage('checkpoint');
 const summary={exports:result.exports,refresh,ai:{attempted:ai.attempted,completed:ai.completed,failed:ai.failed,interrupted:ai.interrupted},dailyLimit,usage:{recorded:usage.recorded,inputTokens:usage.inputTokens,outputTokens:usage.outputTokens,estimatedUsd:usage.recorded&&usage.priced===usage.recorded?usage.usd:null},selectedQueue,queue:sync.queue.stats()};
 if(!ai.failed&&!ai.interrupted)db.prepare('INSERT INTO scheduled_sync_runs(account,finished_at,summary) VALUES (?,?,?)').run(account,clock().toISOString(),JSON.stringify(summary));
 head=await cloud.save(folder,db,head);
 onStage('delivery');
 return {status:ai.failed||ai.interrupted?'needs_attention':'ready',generation:head.generation,...summary,...syncStatus(db,account,clock())};
}
