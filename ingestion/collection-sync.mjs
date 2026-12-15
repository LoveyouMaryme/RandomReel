import {canonical,select,merge} from './parser.mjs';
import {fingerprint,hasEvidence} from './collection-refresh.mjs';
import {Queue} from './queue.mjs';
// Single-owner persistent inventory. A refresh never deletes reels, predictions,
// or queue entries. Existing predictions are intentionally not reclassified.
export class CollectionSync{
 constructor(store,{clock=()=>Date.now()/1000}={}){
  this.db=store.db;this.clock=clock;this.queue=new Queue(this.db,{clock});
  this.db.exec("CREATE TABLE IF NOT EXISTS collection_sync_ledger(reel_url TEXT PRIMARY KEY REFERENCES reels(url),input_fingerprint TEXT NOT NULL,disposition TEXT NOT NULL CHECK(disposition IN ('queued','review','existing','deferred')),first_seen REAL NOT NULL,last_seen REAL NOT NULL); CREATE TABLE IF NOT EXISTS collection_sync_runs(id INTEGER PRIMARY KEY,source_label TEXT NOT NULL,collections TEXT NOT NULL,observed_at REAL NOT NULL,summary TEXT NOT NULL);");
 }
 apply(result,collections,{knownUrls=[],maxNewJobs=0}={}){
  if(!Number.isSafeInteger(maxNewJobs)||maxNewJobs<0)throw Error('Invalid queue allowance (0 = unlimited)');
  if(result?.status!=='ready')return {status:result?.status||'not_found',newJobs:0,paidRequests:0};
  if(!Array.isArray(collections)||!collections.length)throw Error('Choose at least one collection');
  const selected=select(result.inventory,[...new Set(collections)]),known=new Set(knownUrls.map(canonical));
  return this.queue.tx(()=>{
   const read=this.db.prepare('SELECT metadata FROM reels WHERE url=?'),put=this.db.prepare('INSERT INTO reels(url,metadata) VALUES (?,?) ON CONFLICT(url) DO UPDATE SET metadata=excluded.metadata');
   const readLedger=this.db.prepare('SELECT * FROM collection_sync_ledger WHERE reel_url=?');
   const writeLedger=this.db.prepare('INSERT INTO collection_sync_ledger VALUES (?,?,?,?,?) ON CONFLICT(reel_url) DO UPDATE SET input_fingerprint=excluded.input_fingerprint,disposition=excluded.disposition,last_seen=excluded.last_seen');
   const prediction=this.db.prepare('SELECT 1 FROM mission_predictions WHERE reel_url=? LIMIT 1'),job=this.db.prepare('SELECT status FROM classification_queue WHERE reel_url=?');
   const now=this.clock(),summary={status:'ready',selected:selected.length,newReels:0,updatedEvidence:0,unchanged:0,alreadyClassified:0,existingJobs:0,newJobs:0,needsReview:0,deferred:0,paidRequests:0};
   for(const incoming of selected){
    const url=canonical(incoming.url),row=read.get(url),prior=row?JSON.parse(row.metadata):null,ledger=readLedger.get(url),existingJob=job.get(url);
    const candidate=prior?merge(prior,incoming):incoming;
    // Never downgrade metadata if a date-filtered snapshot lacks it.
    const r={...candidate,url},fp=fingerprint(r);
    if(!prior)summary.newReels++;else if(fingerprint(prior)!==fp)summary.updatedEvidence++;else summary.unchanged++;
    // Keep a claimed input stable until the worker finishes; next refresh can update it.
    if(existingJob?.status!=='processing')put.run(url,JSON.stringify(r));
    let disposition;
    if(known.has(url)||ledger?.disposition==='existing'||prediction.get(url)||existingJob?.status==='completed'){
     disposition='existing';summary.alreadyClassified++;
     if(['queued','failed'].includes(existingJob?.status))this.db.prepare("UPDATE classification_queue SET status='completed',token=NULL,lease_until=NULL,last_error=NULL WHERE reel_url=? AND status IN ('queued','failed')").run(url);
    }
    else if(existingJob){disposition='queued';summary.existingJobs++;}
    else if(!hasEvidence(r)){disposition='review';summary.needsReview++;}
    else if(maxNewJobs>0&&summary.newJobs>=maxNewJobs){disposition='deferred';summary.deferred++;}
    else{this.queue.request(url);disposition='queued';summary.newJobs++;}
    writeLedger.run(url,existingJob?.status==='processing'?(ledger?.input_fingerprint||fingerprint(prior)):fp,disposition,ledger?.first_seen??now,now);
   }
   this.db.prepare('INSERT INTO collection_sync_runs(source_label,collections,observed_at,summary) VALUES (?,?,?,?)').run(result.exportFolder||'local export',JSON.stringify([...new Set(collections)]),now,JSON.stringify(summary));
   return summary;
  });
 }
 stats(){
  const counts={queued:0,review:0,existing:0,deferred:0};
  for(const r of this.db.prepare('SELECT disposition,count(*) n FROM collection_sync_ledger GROUP BY disposition').all())counts[r.disposition]=r.n;
  const last=this.db.prepare('SELECT observed_at,summary FROM collection_sync_runs ORDER BY id DESC LIMIT 1').get();
  return {ledger:counts,queue:this.queue.stats(),lastRefresh:last?{observedAt:new Date(last.observed_at*1000).toISOString(),...JSON.parse(last.summary)}:null};
 }
}
