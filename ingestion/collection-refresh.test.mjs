import test from 'node:test';
import assert from 'node:assert/strict';
import {inventory} from './parser.mjs';
import {classificationInput,fingerprint,hasEvidence,planRefresh,summarizeRefresh,summarizeInventory} from './collection-refresh.mjs';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import AdmZip from 'adm-zip';
import {readExport} from './io.mjs';
const url=id=>'https://www.instagram.com/reel/'+id+'/';
const media=(id,caption='',tags=[])=>({dict:[{label:'URL',href:url(id)+'?igsh=tracking'},{label:'Caption',value:caption},{title:'Hashtags',dict:tags.map(tag=>({dict:[{label:'Name',value:tag}]}))}]});
const doc=(items,name='DO IT')=>[{label_values:[{label:'Name',value:name},{title:'Media',dict:items}]}];
const snapshot=items=>inventory([doc(items)]);
test('refresh selects only chosen collections, deduplicates and never deletes missing reels',()=>{
 const previous=snapshot([media('old','Make fresh bread'),media('same','Paint a landscape'),media('changed','Baking a cake')]);
 const current=inventory([doc([media('same','Paint a landscape'),media('same','Paint a landscape'),media('changed','Bake a chocolate cake'),media('new','Learn to crochet'),media('bare')]),doc([media('other','Make a bag')],'Other')]);
 const p=planRefresh({previous,current,collections:['DO IT']});
 assert.deepEqual(p.changes.new,[url('new'),url('bare')]);
 assert.deepEqual(p.changes.updated,[url('changed')]);assert.deepEqual(p.changes.unchanged,[url('same')]);assert.deepEqual(p.changes.missing,[url('old')]);
 assert.deepEqual(p.ready.map(x=>x.url),[url('changed'),url('new')]);assert.equal(p.review[0].url,url('bare'));
 assert.equal(summarizeRefresh(p).missingAction,'preserve existing adventures');
});
test('same export and already imported URLs do not produce new paid work candidates',()=>{
 const current=snapshot([media('a','Bake fresh bread'),media('b','Paint a landscape')]);
 assert.equal(planRefresh({previous:current,current,collections:['DO IT']}).ready.length,0);
 const p=planRefresh({current,collections:['DO IT'],knownUrls:['https://instagram.com/reels/a/?x=1']});
 assert.deepEqual(p.changes.alreadyImported,[url('a')]);assert.deepEqual(p.ready.map(x=>x.url),[url('b')]);
});
test('evidence gate excludes link-only and tag-only records; fingerprint ignores tracking and tag order',()=>{
 assert.equal(hasEvidence({description:'https://www.instagram.com/reel/a/',hashtags:['recipe','baking','bread']}),false);
 assert.equal(hasEvidence({title:'Bake fresh bread'}),true);
 const a={title:' Bake   fresh bread ',hashtags:['bread','recipe','bread'],created_at:'one'};
 const b={title:'Bake fresh bread',hashtags:['recipe','bread'],created_at:'two'};
 assert.deepEqual(classificationInput(a),classificationInput(b));assert.equal(fingerprint(a),fingerprint(b));
});
test('unknown collection fails instead of silently treating it as empty',()=>{
 assert.throws(()=>planRefresh({current:snapshot([]),collections:['Missing']}),/Unknown collection/);
});
test('real ZIP reader and JSON reader produce same privacy-safe coverage summary',()=>{
 const dir=mkdtempSync(join(tmpdir(),'sidebloom-refresh-'));
 try{
  const data=doc([media('a','Bake fresh bread'),media('b','',['recipe']),media('c')]);
  const json=join(dir,'saved_collections.json'),zipPath=join(dir,'saved.zip');
  writeFileSync(json,JSON.stringify(data));const zip=new AdmZip();zip.addFile('saved/saved_collections.json',Buffer.from(JSON.stringify(data)));zip.addFile('unrelated/messages.json',Buffer.from('not JSON'));zip.writeZip(zipPath);
  const audit=file=>summarizeRefresh(planRefresh({current:readExport(file),collections:['DO IT']}));
  const a=audit(json);assert.deepEqual(a,audit(zipPath));assert.equal(a.coverage.total,3);assert.equal(a.coverage.caption,1);assert.equal(a.coverage.hashtags,1);assert.equal(a.coverage.linkOnly,1);assert.equal(a.candidates.metadataReady,1);assert.equal(a.candidates.needsReview,2);assert.equal(a.paidRequests,0);
  assert.doesNotMatch(JSON.stringify(a),/Bake fresh bread|instagram\.com/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('inventory discovery lists exact collection names and counts, including unassigned reels',()=>{
 const current=inventory([doc([media('a','Bake fresh bread')],'Do it!'),[{label_values:[{label:'URL',href:url('b')},{label:'Caption',value:'Paint a landscape'}]}]]);
 const s=summarizeInventory(current);assert.deepEqual(s.collections,[{name:'Do it!',reels:1}]);assert.equal(s.coverage.total,2);assert.equal(s.unassignedReels,1);assert.equal(s.paidRequests,0);assert.doesNotMatch(JSON.stringify(s),/instagram\.com|Bake fresh bread/);
});
