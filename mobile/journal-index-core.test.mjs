import test from 'node:test';
import assert from 'node:assert/strict';
import {coverCandidates,journalSections,journalMilestones,entryMilestones} from './journal-index-core.mjs';
import {appendMemories,removeMemory} from './memory-core.mjs';
const photo=(id)=>({id,kind:'photo',uri:'file:///'+id+'.jpg'});
test('cover order: manual, first memory photo, thumbnail fallback; deleting chosen photo falls back',()=>{
 const q={thumbnail_url:'https://example.invalid/reel.jpg',memory_timeline:[{id:'v',kind:'video',uri:'file:///video.mp4'}]};
 assert.deepEqual(coverCandidates(q),[]);
 appendMemories(q,[photo('first'),photo('second')]);
 assert.deepEqual(coverCandidates(q),['file:///first.jpg','file:///second.jpg']);
 q.cover_uri='file:///second.jpg';assert.deepEqual(coverCandidates(q),['file:///second.jpg','file:///first.jpg']);
 removeMemory(q,'second');assert.deepEqual(coverCandidates(q),['file:///first.jpg']);
 removeMemory(q,'first');assert.deepEqual(coverCandidates(q),[]);
 assert.deepEqual(coverCandidates({photos:[{uri:'file:///legacy.jpg'}]}),['file:///legacy.jpg']);
});
const q=(id,title,hobby,finished_at,more={})=>({id,title,mission:{progression:{primary_attribute:hobby}},finished_at,...more});
test('journal sorts newest first, groups local months and keeps undated entries last',()=>{
 const rows=[q(1,'Paint','creative','2026-01-10T12:00:00'),q(2,'Bake','manual','2026-02-02T12:00:00'),q(3,'Read','intellectual'),q(4,'Stretch','physical','2026-02-03T12:00:00'),q(5,'Abandon','manual','2026-03-01T12:00:00',{outcome:'abandoned'})];
 const sections=journalSections(rows);
 assert.deepEqual(sections.map(s=>s.key),['2026-02','2026-01','undated']);
 assert.deepEqual(sections.flatMap(s=>s.entries.map(e=>e.q.id)),[4,2,1,3]);
 assert.equal(sections[2].entries[0].day,'');
 assert.deepEqual(journalSections(rows,{hobby:'creative',search:'  PAINT '}).flatMap(s=>s.entries.map(e=>e.q.id)),[1]);
 assert.deepEqual(journalSections(rows,{hobby:'manual',search:'paint'}),[]);
});
test('contribution filter remains independent of hobby and search',()=>{
 const rows=[q(1,'Paint','creative','2026-01-10T12:00:00',{gains:{attributes:{manual:20},jobs:{7:10}}}),q(2,'Bake','manual','2026-02-02T12:00:00')];
 assert.equal(journalSections(rows,{contribution:{group:'attributes',key:'manual'}})[0].entries[0].q.id,1);
 assert.equal(journalSections(rows,{contribution:{group:'jobs',key:7},hobby:'creative'})[0].entries[0].q.id,1);
 assert.deepEqual(journalSections(rows,{contribution:{group:'jobs',key:7},hobby:'manual'}),[]);
});
test('only actual recorded milestones appear, including future player/hobby crossings',()=>{
 const events=journalMilestones({xp:90,attributes:{creative:99}},{xp:110,attributes:{creative:110}});
 assert.deepEqual(events.map(m=>[m.kind,m.level]),[['player',2],['hobby',2]]);
 const q={journal_milestones:events,discoveries:[{kind:'skill',attribute:'manual',event:'discovery',title:'Kneading'}]};
 assert.equal(entryMilestones(q).length,3);assert.equal(entryMilestones(q,'creative').length,1);
 assert.deepEqual(entryMilestones({xp:900}),[]);
});
