import test from 'node:test';
import assert from 'node:assert/strict';
import {coverCandidates,journalSections,journalMilestones,entryMilestones,setJournalHidden} from './journal-index-core.mjs';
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
 const events=journalMilestones({xp:90,attributes:{creative:39}},{xp:110,attributes:{creative:50}});
 assert.deepEqual(events.map(m=>[m.kind,m.level]),[['player',2],['hobby',2]]);
 const q={journal_milestones:events,discoveries:[{kind:'skill',attribute:'manual',event:'discovery',title:'Kneading'}]};
 assert.equal(entryMilestones(q).length,3);assert.equal(entryMilestones(q,'creative').length,1);
 assert.deepEqual(entryMilestones({xp:900}),[]);
});

import {journalArchive,journalDays,memoryPreview} from './journal-index-core.mjs';
test('current month is always marked current, earlier months and years are archived without current year wrapper',()=>{
 const rows=[q(1,'Current','creative','2026-12-14T13:00:00'),q(2,'Earlier','manual','2026-11-02T12:00:00'),q(3,'Last year','creative','2025-12-03T12:00:00'),q(4,'Earlier last year','physical','2025-10-03T12:00:00'),q(5,'Unknown','manual')];
 const a=journalArchive(journalSections(rows),new Date(2026,11,14));
 assert.deepEqual(a.map(n=>n.key),['2026-12','2026-11','2025','undated']);
 assert.equal(a[0].current,true);assert.equal(a[1].current,false);assert.deepEqual(a[2].months.map(m=>m.key),['2025-12','2025-10']);
 const next=journalArchive(journalSections(rows),new Date(2027,0,1));assert.equal(next[0].kind,'year');assert.equal(next[0].key,'2026');
});
test('same-day entries are grouped and real times kept, date-only values have no fabricated hour',()=>{
 const rows=[q(1,'Morning','creative','2026-12-14T09:20:00'),q(2,'Evening','manual','2026-12-14T17:42:00'),q(3,'Earlier','creative','2026-12-12T12:00:00'),q(4,'Date only','physical','2026-12-13')];
 const days=journalDays(journalSections(rows)[0].entries);
 assert.deepEqual(days[0].entries.map(e=>e.q.id),[2,1]);assert.deepEqual(days[0].entries.map(e=>e.time),['17:42','09:20']);
 assert.equal(days.flatMap(d=>d.entries).find(e=>e.q.id===4).time,'');
});
test('feed previews are limited to three memories, preserve chosen memory cover and count overflow',()=>{
 const q={memory_timeline:[{id:'note',kind:'text',value:'A note'},photo('one'),photo('two'),photo('three'),{id:'audio',kind:'audio',uri:'file:///a.m4a'}],cover_uri:'file:///three.jpg'};
 const p=memoryPreview(q);assert.deepEqual(p.items.map(m=>m.id),['three','note','one']);assert.equal(p.overflow,2);assert.equal(p.count,5);
 assert.equal(memoryPreview({}).items.length,0);assert.equal(memoryPreview({photos:[{uri:'file:///a.jpg'}]}).items.length,1);
 assert.equal(memoryPreview(q,9).items.length,3);
});

test('separate chosen cover keeps two memory previews and correct remaining count',()=>{const q={cover_uri:'file:///cover.jpg',memory_timeline:[photo('one'),photo('two'),photo('three')]};const p=memoryPreview(q);assert.equal(p.items.length,3);assert.equal(p.items[0].customCover,true);assert.equal(p.overflow,1);assert.equal(p.count,3)});

test('hidden adventures are reversible and retain all earned XP, milestones and memories',()=>{
 const row=q(1,'Paint','creative','2026-01-10',{outcome:'success',xp:120,gains:{attributes:{creative:120}},memories:[{value:'A little memory'}],discoveries:[{kind:'job',event:'discovery',title:'Artist'}]});
 const before=structuredClone(row);
 setJournalHidden(row,true);
 assert.deepEqual(journalSections([row]),[]);
 assert.equal(journalSections([row],{hidden:true})[0].entries[0].q.xp,120);
 assert.equal(journalSections([row],{hidden:true,hobby:'manual'}).length,0);
 assert.deepEqual(row,{...before,journalHidden:true});
 setJournalHidden(row,false);
 assert.deepEqual(row,before);
 assert.equal(journalSections([row]).length,1);
 assert.deepEqual(journalSections([row],{hidden:true}),[]);
});
