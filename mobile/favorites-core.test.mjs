import test from 'node:test';
import assert from 'node:assert/strict';
import {empty,eligible,isFavorite,toggleFavorite,selectionWeight} from './engine-core.mjs';
const url='https://www.instagram.com/reel/abc/';
test('favorites triple weight, preserve penalties and canonical identity',()=>{const s=empty();s.reels=[{url}];s.refusals[url]=2;const base=selectionWeight(s,url);toggleFavorite(s,url);assert.equal(selectionWeight(s,url),base*3);assert.equal(isFavorite(s,'https://instagram.com/reels/abc/?x=1'),true);toggleFavorite(s,url);assert.equal(selectionWeight(s,url),base);});
test('favorites cannot override retired or active status',()=>{const s=empty();s.reels=[{url,mission:{identity:{kind:'actionable',objective:'Try'},requirements:{safety:'clear'}}}];toggleFavorite(s,url);assert.equal(eligible(s).length,1);s.history.push({url,outcome:'failed'});assert.equal(eligible(s).length,0);});
