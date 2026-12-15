import test from 'node:test';import assert from 'node:assert/strict';
import {DropboxSource} from './dropbox-source.mjs';
import {readExportBytes} from './io.mjs';
import AdmZip from 'adm-zip';
const folder='/instagram exports',token='test-only';
const record={'.tag':'file',name:'export.zip',path_lower:folder+'/export.zip',id:'id:test',rev:'abc123',size:3,server_modified:'2026-12-15T00:00:00Z'};
const json=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});
test('only eligible files within the chosen folder; paginated listing',async()=>{
 const calls=[];const source=new DropboxSource({token,folder,fetcher:async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return calls.length===1?json({entries:[record,{...record,path_lower:'/other/export.zip'},{...record,name:'notes.txt'}],has_more:true,cursor:'next'}):json({entries:[{...record,name:'saved_collections.json',path_lower:folder+'/saved_collections.json',id:'id:second',rev:'def'}],has_more:false})}});
 const result=await source.list();assert.equal(result.length,2);assert.equal(calls[0].body.path,folder);assert.equal(calls[1].body.cursor,'next');
});
test('downloads exact revision and checks response identity, size and folder',async()=>{
 const source=new DropboxSource({token,folder,fetcher:async(url,options)=>{assert.equal(url,'https://content.dropboxapi.com/2/files/download');assert.deepEqual(JSON.parse(options.headers['Dropbox-API-Arg']),{path:'rev:abc123'});return new Response('abc',{headers:{'Dropbox-API-Result':JSON.stringify(record)}})}});
 assert.equal((await source.download({path:record.path_lower,...record})).toString(),'abc');
 await assert.rejects(()=>source.download({...record,path:'/elsewhere/export.zip'}),/Invalid/);
 await assert.rejects(()=>source.download({...record,path:record.path_lower,size:21*1024*1024}),/oversized/);
 const changed=new DropboxSource({token,folder,fetcher:async()=>new Response('abc',{headers:{'Dropbox-API-Result':JSON.stringify({...record,rev:'new'})}})});
 await assert.rejects(()=>changed.download({...record,path:record.path_lower}),/revision changed/);
});
test('reject root scans and report auth failures without exposing token or response body',async()=>{
 assert.throws(()=>new DropboxSource({token,folder:'/'}),/non-root/);
 const source=new DropboxSource({token,folder,fetcher:async()=>new Response('secret body',{status:401})});
 await assert.rejects(()=>source.list(),e=>/HTTP 401/.test(e.message)&&!e.message.includes(token)&&!e.message.includes('secret body'));
});
test('downloaded export bytes parse in memory without writing personal ZIPs to disk',()=>{
 const doc=[{label_values:[{label:'Name',value:'DO IT'},{title:'Media',dict:[{dict:[{label:'URL',href:'https://www.instagram.com/reel/Test/'},{label:'Caption',value:'Bake fresh bread'}]}]}]}];
 const bytes=Buffer.from(JSON.stringify(doc));const zip=new AdmZip();zip.addFile('saved/saved_collections.json',bytes);zip.addFile('messages/private.json',Buffer.from('not JSON'));
 assert.deepEqual(readExportBytes(zip.toBuffer(),'export.zip'),readExportBytes(bytes,'saved_collections.json'));
});
