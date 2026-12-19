import test from 'node:test';
import assert from 'node:assert/strict';
import {empty,assign,finish} from './engine-core.mjs';
import {newTreasure,treasureStatus,awardTreasureXP,treasureTransition,addGift,selectGift,removeGift,redeemGift,importGiftCollection,resetTreasureProgress} from './treasure-core.mjs';

test('first 800 then 1600 earned XP, overflow and multiple coupons, independent of character XP',()=>{
 const s={xp:799};assert.equal(treasureStatus(s).available,0);
 awardTreasureXP(s,1,1);assert.equal(treasureStatus(s).available,1);assert.equal(treasureStatus(s).goal,1600);
 awardTreasureXP(s,2,3250);assert.equal(treasureStatus(s).available,3);assert.equal(treasureStatus(s).progress,50);
 assert.equal(s.xp,799);assert.equal(awardTreasureXP(s,2,3250),false);assert.equal(treasureStatus(s).available,3);
 const saved=JSON.parse(JSON.stringify(s));assert.deepEqual(treasureStatus(saved),treasureStatus(s));
});
test('milestones use actual progress and do not duplicate after a full coupon',()=>{
 const before={xp:0,treasure:newTreasure(100)},after={xp:0,treasure:newTreasure(610)};
 assert.deepEqual(treasureTransition(before,after).milestones,[25,50,75]);
 assert.equal(treasureTransition(after,{treasure:newTreasure(810)}).coupons,1);
 assert.deepEqual(treasureTransition(after,after).milestones,[]);
});
test('earn with empty wishlist, select gift without changing progress, redeem exactly once, reset only reward progression',()=>{
 const s={xp:800};assert.equal(treasureStatus(s).available,1);
 addGift(s,{title:'Museum day'});addGift(s,{title:'Tea at home'});const [a,b]=treasureStatus(s).gifts;
 selectGift(s,b.id);assert.equal(treasureStatus(s).available,1);assert.equal(treasureStatus(s).featured.title,'Tea at home');
 redeemGift(s,b.id,Date.parse('2026-01-01'));assert.equal(s.xp,800);assert.equal(treasureStatus(s).available,0);
 assert.equal(treasureStatus(s).featured.id,a.id);assert.throws(()=>redeemGift(s,a.id));
 assert.equal(treasureStatus(s).redemptions.length,1);
 resetTreasureProgress(s);assert.equal(treasureStatus(s).available,0);assert.equal(treasureStatus(s).gifts.length,1);
 removeGift(s,a.id);assert.equal(treasureStatus(s).featured,null);
});
test('gift collection import is deduplicated and never adds adventures or affects classification',()=>{
 const s={xp:12,reels:[{url:'existing'}]};const rows=[{url:'https://www.instagram.com/reel/abc/',title:'Book'},{url:'https://instagram.com/reels/abc/?x=1',title:'Same'},{url:'invalid',title:'No'}];
 assert.equal(importGiftCollection(s,'Wishlist',rows),1);assert.equal(importGiftCollection(s,'Wishlist',rows),0);
 assert.deepEqual(s.reels,[{url:'existing'}]);assert.equal(treasureStatus(s).progress,12);
});
test('completion atomically advances the reward wallet only once and does not change XP formula',()=>{
 const s=empty();const r={url:'https://instagram.com/reel/abc/',mission:{identity:{kind:'actionable',objective:'Try it'},requirements:{safety:'clear',difficulty:2},progression:{primary_attribute:'manual',skill_ids:[],job_ids:[]}}};s.reels=[r];assign(s,r);
 const id=s.active[0].id;finish(s,id,'Done','success',2,'independent',15);
 assert.equal(treasureStatus(s).progress,s.xp);assert.throws(()=>finish(s,id,'Again','success',2,'independent',15));
 assert.equal(treasureStatus(s).progress,s.xp);
});
