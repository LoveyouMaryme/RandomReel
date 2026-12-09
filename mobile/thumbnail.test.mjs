import test from 'node:test';
import assert from 'node:assert/strict';
import {extract,retrieve,shortcode} from './thumbnail-core.mjs';
const reel={url:'https://www.instagram.com/reel/DcQjvsaqlyb/'};
const url='https://scontent.cdninstagram.com/test.jpg?a=1&b=2';
test('extracts OG image and decodes query',()=>assert.equal(extract('<meta content="'+url.replace('&','&amp;')+'" property="og:image">'),url));
test('rejects unrelated hosts',()=>{assert.equal(extract('<meta property="og:image" content="https://evil.example/a.jpg">'),null);assert.equal(shortcode('https://evil.example/reel/abc/'),null);});
test('retrieves real reel URL using mocked network',async()=>{const calls=[];const result=await retrieve(reel,async u=>{calls.push(u);return u===reel.url?new Response('<meta property="og:image" content="'+url+'">'):new Response(Uint8Array.from([255,216,255,0,0,0,0,0,0,0,0,0]),{headers:{'content-type':'image/jpeg'}})});assert.deepEqual(calls,[reel.url,url]);assert.equal(result.extension,'jpg');});
test('unavailable reel returns null',async()=>assert.equal(await retrieve(reel,async()=>new Response('login',{status:403})),null));
