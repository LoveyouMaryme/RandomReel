import test from 'node:test';
import assert from 'node:assert/strict';
import {latestSnapshot,chooseSnapshot} from './drive-snapshot.mjs';
const root={id:'rootfolder',name:'meta-2026-Dec-15-14-26-26',createdTime:'2026-12-15T19:26:26Z'};
const folder=(id,name,parent)=>({id,name,parents:[parent]});
const folders=new Map([root,folder('account','instagram-tester-2026-12-15-abc',root.id),folder('activity','your_instagram_activity','account'),folder('saved','saved','activity'),folder('other','messages','account')].map(f=>[f.id,f]));
const file=(id,name,p='saved')=>({id,name,parents:[p],size:'10',version:'1',md5Checksum:'hash'});
const files=[file('posts','saved_posts.json'),file('collections','saved_collections.json'),file('ignore','saved_posts.json','other')];
const nodes=[{label:'URL',href:'https://instagram.com/reel/Test/'},{label:'Caption',value:'Bake fresh bread'}];
const posts=[{label_values:nodes,timestamp:1700000000}],collections=[{label_values:[{label:'Name',value:'DO IT'},{title:'Media',dict:[{dict:nodes}]}]}];
function fixture({pending=false,changed=false}={}){
 let count=0,reads=0;
 return {folders,get reads(){return reads},async list(){count++;return pending?[]:files.map(f=>changed&&count>1&&f.id==='posts'?{...f,version:'2'}:f)},async download(f){reads++;assert.notEqual(f.id,'ignore');return Buffer.from(JSON.stringify(f.id==='posts'?posts:collections))}};
}
test('assembles posts and collections into one deduplicated inventory',async()=>{const s=fixture();const result=await latestSnapshot(s,'tester');assert.equal(result.status,'ready');assert.equal(result.inventory.reels.length,1);assert.deepEqual(result.inventory.collections,['DO IT']);assert.ok(result.inventory.reels[0].created_at);assert.equal(s.reads,2)});
test('incomplete or changed exports remain pending',async()=>{for(const opts of [{pending:true},{changed:true}])assert.equal((await latestSnapshot(fixture(opts),'tester')).status,'pending')});
test('account isolation and no fallback to older completed export when new folder is incomplete',()=>{assert.equal(chooseSnapshot(files,folders,'someone_else'),null);const next={id:'newroot',name:'meta-2026-Dec-16-14-26-26',createdTime:'2026-12-16T19:26:26Z'};const f=new Map(folders);f.set(next.id,next);f.set('newaccount',folder('newaccount','instagram-tester-2026-12-16-xyz',next.id));const latest=chooseSnapshot(files,f,'tester');assert.equal(latest.meta.id,next.id);assert.equal(latest.complete,false)});
