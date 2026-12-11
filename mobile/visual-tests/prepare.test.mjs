import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFlow} from './prepare.mjs';
const flow='appId: com.randomreel.app\n---\n- takeScreenshot: play\n- takeScreenshot: journal\n';
test('bootstrap captures without asserting unapproved images',()=>assert.equal(buildFlow(flow,[]),flow));
test('approved images get a strict screenshot assertion',()=>{const s=buildFlow(flow,['play']);assert.match(s,/path: baselines\/play\.png/);assert.match(s,/thresholdPercentage: 99.5/);assert.doesNotMatch(s,/baselines\/journal/)});
test('an approved checkpoint cannot be removed silently',()=>assert.throws(()=>buildFlow(flow,[],['play'])));
test('unknown or duplicate checkpoint is rejected',()=>{assert.throws(()=>buildFlow(flow,['missing']));assert.throws(()=>buildFlow(flow,['play','play']))});
