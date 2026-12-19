import {chooseSnapshots,snapshotSignature,readSnapshot,exportOperation} from './drive-snapshot.mjs';
import {canonical} from './parser.mjs';
const scalarFields=['creator','title','description','created_at','thumbnail_url'];
const union=(a=[],b=[])=>[...new Set([...a,...b])].sort();
const rank=s=>[s.meta.createdTime||s.accountFolder.createdTime||'',s.meta.name,s.meta.id,s.accountFolder.createdTime||'',s.accountFolder.id].join('|');
const order=(a,b)=>a<b?-1:a>b?1:0;
// One Meta folder can contain several exports of the same Instagram account.
// Drive IDs cannot contain '/', making this composite key unambiguous.
const snapshotKey=s=>s.meta.id+'/'+s.accountFolder.id;
function legacyKey(row){
 try{const [meta,accountFolder]=JSON.parse(row.signature);
  if(typeof meta==='string'&&typeof accountFolder==='string'&&meta===row.folder_id&&accountFolder)return meta+'/'+accountFolder;
 }catch{}
 return null;
}

// Aggregate once per account/reel, rather than storing a full copy of every daily export.
export class CumulativeExports{
 constructor(db){this.db=db;db.exec("CREATE TABLE IF NOT EXISTS drive_export_versions(account TEXT NOT NULL,folder_id TEXT NOT NULL,signature TEXT NOT NULL,PRIMARY KEY(account,folder_id)); CREATE TABLE IF NOT EXISTS drive_export_reels(account TEXT NOT NULL,url TEXT NOT NULL,metadata TEXT NOT NULL,ranks TEXT NOT NULL,PRIMARY KEY(account,url)); CREATE TABLE IF NOT EXISTS drive_export_collections(account TEXT NOT NULL,name TEXT NOT NULL,PRIMARY KEY(account,name));");}
 inventory(account){return {collections:this.db.prepare('SELECT name FROM drive_export_collections WHERE account=? ORDER BY name').all(account).map(r=>r.name),reels:this.db.prepare('SELECT metadata FROM drive_export_reels WHERE account=? ORDER BY url').all(account).map(r=>JSON.parse(r.metadata))};}
 async refresh(source,username){
  if(!/^[A-Za-z0-9._]{1,30}$/.test(username||''))throw Error('Specify the Instagram username');
  const account=username.toLowerCase(),db=this.db;
  const snapshots=await exportOperation('list-exports',async()=>chooseSnapshots(await source.list(),source.folders,account));
  const versions=db.prepare('SELECT folder_id,signature FROM drive_export_versions WHERE account=?').all(account);
  const previous=new Map(versions.map(row=>[row.folder_id,row.signature]));
  // Recognize old outer-folder keys without redownloading cached exports.
  const legacy=versions.map(row=>({row,key:legacyKey(row)})).filter(x=>x.key);
  for(const {row,key} of legacy)if(!previous.has(key))previous.set(key,row.signature);
  const complete=snapshots.filter(s=>s.complete);
  const pending=complete.filter(s=>previous.get(snapshotKey(s))!==snapshotSignature(s)).sort((a,b)=>order(rank(a),rank(b)));
  if(pending.length>100)throw Error('More than 100 unprocessed exports; archive older exports or process in a controlled batch');
  const loaded=[];
  for(const s of pending)loaded.push({s,data:await readSnapshot(source,s)});
  // Verify each pair against the current listing, not just the latest folder.
  // A newer incomplete export must never block an older complete export.
  const after=loaded.length?await exportOperation('relist-exports',async()=>chooseSnapshots(await source.list(),source.folders,account)):snapshots;
  const stable=new Set(after.filter(s=>s.complete).map(snapshotSignature));
  const accepted=loaded.filter(x=>stable.has(snapshotSignature(x.s)));
  db.exec('BEGIN IMMEDIATE');
  try{
   const get=db.prepare('SELECT metadata,ranks FROM drive_export_reels WHERE account=? AND url=?');
   const put=db.prepare('INSERT INTO drive_export_reels VALUES (?,?,?,?) ON CONFLICT(account,url) DO UPDATE SET metadata=excluded.metadata,ranks=excluded.ranks');
   const collection=db.prepare('INSERT OR IGNORE INTO drive_export_collections VALUES (?,?)');
   const version=db.prepare('INSERT INTO drive_export_versions VALUES (?,?,?) ON CONFLICT(account,folder_id) DO UPDATE SET signature=excluded.signature');
   // Upgrade cached version keys atomically with imports, leaving existing
   // reel metadata and collection membership untouched.
   const migrate=db.prepare('INSERT OR IGNORE INTO drive_export_versions VALUES (?,?,?)');
   const removeLegacy=db.prepare('DELETE FROM drive_export_versions WHERE account=? AND folder_id=?');
   for(const {row,key} of legacy){migrate.run(account,key,row.signature);removeLegacy.run(account,row.folder_id);}
   for(const {s,data} of accepted){
    const sourceRank=rank(s);
    for(const name of data.inventory.collections)collection.run(account,name);
    for(const incoming of data.inventory.reels){
     const url=canonical(incoming.url),row=get.get(account,url),metadata=row?JSON.parse(row.metadata):{url},ranks=row?JSON.parse(row.ranks):{};
     for(const k of scalarFields)if(incoming[k]&&(!ranks[k]||order(sourceRank,ranks[k])>=0)){metadata[k]=incoming[k];ranks[k]=sourceRank;}
     metadata.hashtags=union(metadata.hashtags,incoming.hashtags);metadata.collections=union(metadata.collections,incoming.collections);
     put.run(account,url,JSON.stringify(metadata),JSON.stringify(ranks));
    }
    version.run(account,snapshotKey(s),snapshotSignature(s));
   }
   const inventory=this.inventory(account),cached=db.prepare('SELECT count(*) n FROM drive_export_versions WHERE account=?').get(account).n;
   db.exec('COMMIT');
   return {status:cached?'ready':snapshots.length?'pending':'not_found',exportFolder:'cumulative Drive exports',inventory,exports:{discovered:snapshots.length,complete:complete.length,newlyProcessed:accepted.length,alreadyProcessed:complete.length-pending.length,incomplete:snapshots.length-complete.length,changedDuringRead:loaded.length-accepted.length,cached},paidRequests:0};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
}
