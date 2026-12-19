import test from 'node:test';
import assert from 'node:assert/strict';
import {giftRows} from './gift-collection.mjs';
test('gift collection extracts only its reels, deduplicates and leaves inventory unchanged',()=>{
 const inv={collections:['Gifts','Recipes'],reels:[{url:'https://www.instagram.com/reel/abc/',collections:['Gifts'],caption:'New shoes'},{url:'https://instagram.com/reel/abc/?x=1',collections:['Gifts']},{url:'https://instagram.com/reel/def/',collections:['Recipes']}]};
 const before=structuredClone(inv);
 assert.deepEqual(giftRows(inv,'Gifts'),[{url:'https://www.instagram.com/reel/abc/',title:'New shoes'}]);
 assert.equal(giftRows(inv,'Missing'),null);
 assert.deepEqual(inv,before);
});
