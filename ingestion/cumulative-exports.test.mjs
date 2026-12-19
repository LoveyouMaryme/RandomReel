import test from 'node:test';import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {CumulativeExports} from './cumulative-exports.mjs';
const nodes=(id,caption)=>[{label:'URL',href:'https://instagram.com/reel/'+id+'/'},{label:'Caption',value:caption}];
function fixture(){const folders=new Map(),files=[],docs=new Map();let reads=0;
 function add(id,day,name,items,{pending=false,account='tester'}={}){
  const meta={id,name:'meta-2026-Dec-'+day+'-12-00-00',createdTime:'2026-12-'+day+'T12:00:00Z'};
  const folder=(suffix,name,p)=>({id:id+suffix,name,parents:[p]});
  const a=folder('account','instagram-'+account+'-2026-12-'+day+'-abc',id),b=folder('activity','your_instagram_activity',a.id),c=folder('saved','saved',b.id);
  for(const f of [meta,a,b,c])folders.set(f.id,f);
  const entries=items.map(([key,caption])=>({dict:nodes(key,caption)}));
  for(const [suffix,filename,data] of [['posts','saved_posts.json',[]],['collections','saved_collections.json',[{label_values:[{label:'Name',value:name},{title:'Media',dict:entries}]}]]]){
   if(pending&&suffix==='collections')continue;
   const f={id:id+suffix,name:filename,parents:[c.id],size:'10',version:'1',md5Checksum:'hash'};files.push(f);docs.set(f.id,data);
  }
 }
 return {folders,files,docs,add,get reads(){return reads},async list(){return files.slice()},async download(f){reads++;return Buffer.from(JSON.stringify(docs.get(f.id)))}};
}
test('combines full and partial exports, skips incomplete/other account, retains cache and skips known file versions',async()=>{
 const db=new DatabaseSync(':memory:');try{
 const c=new CumulativeExports(db),s=fixture();
 s.add('older','14','DO IT',[['old','Make bread'],['same','Old caption']]);
 s.add('recent','15','Gifts',[['same','New caption'],['new','Make paper flowers']]);
 s.add('pending','16','Not ready',[],{pending:true});s.add('other','16','Private',[['private','Private caption']],{account:'other'});
 let r=await c.refresh(s,'tester');assert.equal(r.status,'ready');assert.equal(r.exports.newlyProcessed,2);assert.equal(r.exports.incomplete,1);assert.deepEqual(r.inventory.collections,['DO IT','Gifts']);assert.equal(r.inventory.reels.length,3);assert.equal(r.inventory.reels.find(x=>x.url.includes('/same/')).description,'New caption');assert.equal(s.reads,4);
 r=await new CumulativeExports(db).refresh(s,'tester');assert.equal(r.exports.newlyProcessed,0);assert.equal(s.reads,4);
 s.files.splice(0,2);r=await c.refresh(s,'tester');assert.ok(r.inventory.collections.includes('DO IT'));assert.equal(r.inventory.reels.length,3);
 s.add('delayed','13','Earlier',[['same','Outdated caption'],['late','A late delivery']]);r=await c.refresh(s,'tester');assert.equal(r.inventory.reels.find(x=>x.url.includes('/same/')).description,'New caption');assert.equal(r.inventory.reels.length,4);
 const f=s.files.find(f=>f.id==='recentcollections');f.version='2';s.docs.set(f.id,[{label_values:[{label:'Name',value:'Gifts'},{title:'Media',dict:[{dict:nodes('same','Corrected caption')}]}]}]);r=await c.refresh(s,'tester');assert.equal(r.exports.newlyProcessed,1);assert.equal(r.inventory.reels.find(x=>x.url.includes('/same/')).description,'Corrected caption');assert.equal(r.inventory.reels.length,4);
 }finally{db.close()}
});
test('a file version changed during read is not recorded or imported',async()=>{const db=new DatabaseSync(':memory:');try{const c=new CumulativeExports(db),s=fixture();s.add('older','14','DO IT',[['old','Make bread']]);let n=0;s.list=async()=>{if(++n===2)s.files[0]={...s.files[0],version:'2'};return s.files.slice()};const r=await c.refresh(s,'tester');assert.equal(r.status,'pending');assert.equal(r.exports.changedDuringRead,1);assert.equal(r.inventory.reels.length,0);assert.equal((await c.refresh(s,'tester')).exports.newlyProcessed,1)}finally{db.close()}});


test('multiple account folders under one Meta root preserve legacy cache and never overwrite each other',async()=>{
 const db=new DatabaseSync(':memory:');try{
  const c=new CumulativeExports(db),s=fixture();
  s.add('original','14','DO IT',[['old','Make bread'],['same','Original caption']]);
  await c.refresh(s,'tester');
  // Emulate a database written by the previous production version.
  db.prepare('UPDATE drive_export_versions SET folder_id=? WHERE account=?').run('original','tester');
  s.add('copy','14','Gifts',[['new','Make paper flowers'],['same','Copy caption']]);
  s.folders.get('copyaccount').parents=['original'];
  s.folders.get('copyaccount').createdTime='2026-12-14T13:00:00Z';
  s.folders.delete('copy');
  s.add('partial','14','Incomplete',[],{pending:true});
  s.folders.get('partialaccount').parents=['original'];s.folders.delete('partial');
  const result=await c.refresh(s,'tester');
  assert.equal(result.status,'ready');assert.equal(result.exports.discovered,3);
  assert.equal(result.exports.newlyProcessed,1);assert.equal(result.exports.alreadyProcessed,1);
  assert.equal(result.exports.incomplete,1);assert.equal(result.exports.cached,2);
  assert.equal(s.reads,4);assert.deepEqual(result.inventory.collections,['DO IT','Gifts']);
  assert.equal(result.inventory.reels.length,3);
  assert.deepEqual(result.inventory.reels.find(x=>x.url.includes('/same/')).collections,['DO IT','Gifts']);
  assert.equal(db.prepare('SELECT count(*) n FROM drive_export_versions WHERE folder_id=?').get('original').n,0);
  const repeat=await c.refresh(s,'tester');assert.equal(repeat.exports.alreadyProcessed,2);assert.equal(repeat.exports.newlyProcessed,0);assert.equal(s.reads,4);
 }finally{db.close()}
});
