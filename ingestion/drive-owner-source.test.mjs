import test from 'node:test';
import assert from 'node:assert/strict';
import {OwnerDriveSource,ownerExportIds} from './drive-owner-source.mjs';
import {driveTokenProvider,exportDriveTokenProvider} from './drive-auth.mjs';
import {latestSnapshot} from './drive-snapshot.mjs';
import {createHash} from 'node:crypto';
const folderMime='application/vnd.google-apps.folder';
const folder=(id,name,parent)=>({id,name,mimeType:folderMime,parents:[parent]});
const root={id:'drive_root',mimeType:folderMime},meta=folder('meta_folder','meta-2026-Dec-15-14-26-26',root.id),acc=folder('account_id','instagram-tester-2026-12-15-abc',meta.id),activity=folder('activity_id','your_instagram_activity',acc.id),saved=folder('saved_folder','saved',activity.id);
const nodes=[{label:'URL',href:'https://instagram.com/reel/Example/'},{label:'Caption',value:'Bake fresh bread'}];
const contents={posts_file:JSON.stringify([{label_values:nodes}]),collection_file:JSON.stringify([{label_values:[{label:'Name',value:'DO IT'},{title:'Media',dict:[{dict:nodes}]}]}])};
const file=(id,name)=>({id,name,mimeType:'application/json',parents:[saved.id],version:'1',size:String(Buffer.byteLength(contents[id])),md5Checksum:createHash('md5').update(contents[id]).digest('hex')});
const posts=file('posts_file','saved_posts.json'),collections=file('collection_file','saved_collections.json');
test('OAuth token provider uses refresh credential without logging secrets',async()=>{let credentials;const env={SIDEBLOOM_DRIVE_OAUTH_JSON:JSON.stringify({client_id:'id',client_secret:'secret',refresh_token:'refresh'})};const get=driveTokenProvider(env,{oauthFactory:(id,secret)=>{assert.equal(id,'id');assert.equal(secret,'secret');return {setCredentials:c=>{credentials=c},getAccessToken:async()=>({token:'access'})}}});assert.deepEqual(credentials,{refresh_token:'refresh'});assert.equal(await get(),'access');assert.throws(()=>driveTokenProvider({SIDEBLOOM_DRIVE_OAUTH_JSON:'{}'}),/Expected OAuth/);const failed=driveTokenProvider(env,{oauthFactory:()=>({setCredentials(){},async getAccessToken(){throw Error('secret token')}})});await assert.rejects(failed(),e=>e.message.includes('reauthorize')&&!e.message.includes('secret token'));});
test('owner discovery reads only matching Saved files and verifies ancestry',async()=>{const calls=[];const source=new OwnerDriveSource({account:'tester',getToken:async()=> 'mock',fetcher:async(raw,opts)=>{
 const u=new URL(raw),id=u.pathname.split('/').pop(),q=u.searchParams.get('q');calls.push(q);assert.equal(opts.headers.Authorization,'Bearer mock');
 if(id==='root')return Response.json(root);
 if(id==='files'){
  const p=q.match(/^'([^']+)'/)[1];const children={[root.id]:[meta,folder('private_folder','Private',root.id)],[meta.id]:[acc,folder('other_account','instagram-other-2026-12-15-abc',meta.id)],[acc.id]:[activity],[activity.id]:[saved],[saved.id]:[posts,collections]};
  assert.ok(children[p]);return Response.json({files:children[p]});
 }
 if(u.searchParams.get('alt')==='media')return new Response(contents[id]);
 return Response.json([meta,acc,activity,saved,posts,collections].find(f=>f.id===id));
 }});const result=await latestSnapshot(source,'tester');assert.equal(result.status,'ready');assert.equal(result.inventory.reels.length,1);assert.ok(calls.filter(Boolean).every(q=>!q.includes('private_folder')&&!q.includes('other_account')));});

// Build-time operator check. Never makes paid calls, saves files, or logs names/IDs.
test('operator probe: inspect real Saved export discovery', {
 skip:process.env.SIDEBLOOM_DISCOVERY_PROBE!=='1',
 timeout:120000,
},async()=>{
 const account=process.env.SIDEBLOOM_SYNC_ACCOUNT;
 const source=new OwnerDriveSource({account,getToken:exportDriveTokenProvider(),allExports:true,exportIds:ownerExportIds(),expectedRoot:process.env.SIDEBLOOM_EXPORT_DRIVE_OAUTH_JSON?process.env.SIDEBLOOM_EXPORT_EXPECTED_ROOT:undefined});
 try{
  const {chooseSnapshots,readSnapshot}=await import('./drive-snapshot.mjs');
  const files=await source.list(),candidates=chooseSnapshots(files,source.folders,account);
  const snapshots=[];
  for(const candidate of candidates.slice(0,3)){
   if(!candidate.complete){snapshots.push({status:'incomplete'});continue}
   try{
    const {inventory}=await readSnapshot(source,candidate);
    snapshots.push({status:'ready',collections:inventory.collections.length,hasDoIt:inventory.collections.some(n=>n.trim().toLowerCase()==='do it')});
   }catch{snapshots.push({status:'read_failed'});}
  }
  console.log('SideBloom discovery probe '+JSON.stringify({rootMatches:process.env.SIDEBLOOM_DISCOVERY_EXPECTED_ROOT?source.driveRoot===process.env.SIDEBLOOM_DISCOVERY_EXPECTED_ROOT:undefined,discovery:source.discovery,snapshots}));
 }catch{console.log('SideBloom discovery probe '+JSON.stringify({status:'listing_failed'}));}
});

test('explicit export IDs recover indexing gaps but never read outside the authorized Drive root',async()=>{
 const denied=folder('outside_folder','meta-2026-Dec-15-15-25-10','other_drive'), missing='missing_folder';
 const seen=[];
 const source=new OwnerDriveSource({account:'tester',allExports:true,exportIds:[meta.id,denied.id,missing],getToken:async()=> 'mock',fetcher:async(raw)=>{
  const u=new URL(raw),id=u.pathname.split('/').pop(),q=u.searchParams.get('q');
  if(id==='root')return Response.json(root);
  if(id==='files'){
   const p=q.match(/^'([^']+)'/)[1];seen.push(p);
   return Response.json({files:({[root.id]:[],[meta.id]:[acc],[acc.id]:[activity],[activity.id]:[saved],[saved.id]:[posts,collections]})[p]||[]});
  }
  if(id===missing)return new Response('',{status:404});
  return Response.json([meta,denied].find(f=>f.id===id));
 }});
 assert.deepEqual((await source.list()).map(f=>f.name),['saved_posts.json','saved_collections.json']);
 assert.deepEqual(source.discovery.explicit,{added:1,unavailable:1,outsideRoot:1,http:{404:1}});
 assert.ok(!seen.includes(denied.id));
});

test('separate export credential does not replace the storage credential',async()=>{
 const auth=tag=>JSON.stringify({client_id:tag,client_secret:'secret',refresh_token:tag});
 const env={SIDEBLOOM_DRIVE_OAUTH_JSON:auth('backup'),SIDEBLOOM_EXPORT_DRIVE_OAUTH_JSON:auth('export')};
 const options={oauthFactory:id=>({setCredentials(c){assert.equal(c.refresh_token,id)},async getAccessToken(){return {token:id}}})};
 assert.equal(await driveTokenProvider(env,options)(),'backup');
 assert.equal(await exportDriveTokenProvider(env,options)(),'export');
 assert.equal(await exportDriveTokenProvider({SIDEBLOOM_DRIVE_OAUTH_JSON:auth('backup')},options)(),'backup');
});


test('cumulative discovery accepts multiple matching account subtrees without reading unrelated accounts',async()=>{
 const copy=folder('copy_account','instagram-tester-2026-12-15-copy',meta.id);
 const copyActivity=folder('copy_activity','your_instagram_activity',copy.id),copySaved=folder('copy_saved','saved',copyActivity.id);
 const incomplete=folder('partial_account','instagram-tester-2026-12-15-partial',meta.id);
 const other=folder('other_account','instagram-other-2026-12-15-copy',meta.id);
 const copyPosts={...posts,id:'copy_posts',parents:[copySaved.id]},copyCollections={...collections,id:'copy_collections',parents:[copySaved.id]};
 const children={[root.id]:[meta],[meta.id]:[acc,copy,incomplete,other],[acc.id]:[activity],[activity.id]:[saved],[saved.id]:[posts,collections],[copy.id]:[copyActivity],[copyActivity.id]:[copySaved],[copySaved.id]:[copyPosts,copyCollections],[incomplete.id]:[]};
 const all=[meta,acc,activity,saved,posts,collections,copy,copyActivity,copySaved,copyPosts,copyCollections,incomplete,other];
 const seen=[];
 const source=new OwnerDriveSource({account:'tester',allExports:true,getToken:async()=> 'mock',fetcher:async raw=>{
  const u=new URL(raw),id=u.pathname.split('/').pop();
  if(id==='root')return Response.json(root);
  if(id==='files'){const p=u.searchParams.get('q').match(/^'([^']+)'/)[1];seen.push(p);assert.ok(children[p]);return Response.json({files:children[p]})}
  if(u.searchParams.get('alt')==='media')return new Response(id==='copy_posts'?contents.posts_file:id==='copy_collections'?contents.collection_file:contents[id]);
  return Response.json(all.find(f=>f.id===id));
 }});
 const {chooseSnapshots,readSnapshot}=await import('./drive-snapshot.mjs');
 const snapshots=chooseSnapshots(await source.list(),source.folders,'tester');
 assert.equal(snapshots.length,3);assert.equal(snapshots.filter(s=>s.complete).length,2);
 for(const s of snapshots.filter(s=>s.complete))assert.equal((await readSnapshot(source,s)).inventory.reels.length,1);
 assert.equal(source.discovery.exports[0].accountFolders,3);
 assert.equal(source.discovery.exports[0].posts,2);assert.equal(source.discovery.exports[0].collections,2);
 assert.ok(!seen.includes(other.id));assert.ok(!source.folders.has(other.id));
});
