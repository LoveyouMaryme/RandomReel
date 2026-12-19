import {classifyCloud} from './cloud-classification.mjs';

// One explicitly authorized smoke ID is reserved in the verified cloud
// snapshot before any paid request. A crash consumes the ID rather than retrying.
export async function runCollectionSmoke({store,cloud,folder,head,provider,smokeId}){
 if(!/^[A-Za-z0-9_-]{8,80}$/.test(smokeId||''))throw Error('Invalid smoke ID');
 const db=store.db;
 db.exec('CREATE TABLE IF NOT EXISTS collection_smoke_runs(id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
 if(db.prepare('SELECT 1 FROM collection_smoke_runs WHERE id=?').get(smokeId))return {status:'already_reserved',generation:head.generation,attempted:0};
 const queued=db.prepare("SELECT count(*) n FROM classification_queue WHERE status='queued'").get().n;
 if(!queued)return {status:'no_queued_jobs',generation:head.generation,attempted:0};
 db.prepare('INSERT INTO collection_smoke_runs(id) VALUES (?)').run(smokeId);
 head=await cloud.save(folder,db,head);
 const result=await classifyCloud({store,cloud,folder,head,provider,limit:1});
 return {status:'finished',...result};
}
