import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {DriveSource} from './drive-source.mjs';
const folderId='folder_test',nested='nested_test',id='file_test123',folderMime='application/vnd.google-apps.folder';
const root={id:folderId,mimeType:folderMime},child={id:nested,mimeType:folderMime,parents:[folderId]},file={id,name:'saved_collections.json',mimeType:'application/json',parents:[nested],size:'3',version:'1',md5Checksum:createHash('md5').update('abc').digest('hex'),modifiedTime:'2026-12-15T00:00:00Z'};
const json=x=>new Response(JSON.stringify(x));const getToken=async()=> 'mock';
function fixture({mutate=null,media='abc'}={}){
 const requests=[];let reads=0;
 const source=new DriveSource({folderId,getToken,fetcher:async(raw,options)=>{
  const u=new URL(raw);requests.push({path:u.pathname,q:u.searchParams.get('q'),page:u.searchParams.get('pageToken')});assert.equal(options.headers.Authorization,'Bearer mock');
  if(u.pathname.endsWith('/'+folderId))return json(root);
  if(u.pathname.endsWith('/'+nested))return json(child);
  if(u.pathname.endsWith('/'+id))return u.searchParams.get('alt')==='media'?new Response(media):json(++reads===2&&mutate?{...file,...mutate}:file);
  if(u.searchParams.get('q').includes(folderId))return u.searchParams.get('pageToken')?json({files:[child]}):json({files:[{...file,parents:['other_folder']},{...file,id:'shortcut_id',mimeType:'application/vnd.google-apps.shortcut',parents:[folderId]}],nextPageToken:'next'});
  if(u.searchParams.get('q').includes(nested))return json({files:[file]});
  throw Error('Unexpected API request');
 }});
 return {source,requests};
}
test('list follows only children in selected folder, pages and ignores shortcuts',async()=>{const {source,requests}=fixture();assert.deepEqual(await source.list(),[file]);assert.ok(requests.some(r=>r.page==='next'));assert.equal((await source.download(file)).toString(),'abc');await assert.rejects(()=>source.download({...file,id:'unknown_id'}),/listed first/)});
test('version changes or checksum mismatch cannot be treated as a completed export',async()=>{for(const opts of [{mutate:{version:'2'}},{media:'xyz'}]){const {source}=fixture(opts);await source.list();await assert.rejects(()=>source.download(file),/changed/) }});
test('root, malformed folder IDs and auth errors are rejected safely',async()=>{assert.throws(()=>new DriveSource({folderId:'root',getToken}));assert.throws(()=>new DriveSource({folderId:"bad' query",getToken}));const source=new DriveSource({folderId,getToken,fetcher:async()=>new Response('private content',{status:403})});await assert.rejects(()=>source.list(),e=>/HTTP 403/.test(e.message)&&!e.message.includes('private content'))});
