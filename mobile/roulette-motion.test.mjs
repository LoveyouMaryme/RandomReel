import test from 'node:test';
import assert from 'node:assert/strict';
import {earlyBrakePlan,runRouletteMotion} from './roulette-motion.mjs';
import {rouletteEndpoints,rouletteOffset,rouletteProgress,SPIN_DURATION} from './design.mjs';

test('early braking stops on a nearer card in either direction without reversing or overshooting',()=>{
 for(const direction of [-1,1]){
  const {start,end}=rouletteEndpoints(direction);
  const position=t=>rouletteOffset(start)+(rouletteOffset(end)-rouletteOffset(start))*rouletteProgress(t);
  for(const t of [0,.1,.3,.6,.95]){
   const plan=earlyBrakePlan(position(t),start,end),sign=Math.sign(end-start);
   assert.ok((rouletteOffset(plan.index)-position(t))*sign<=.001);
   assert.ok((end-plan.index)*sign>=0);
   assert.ok(plan.duration>=0&&plan.duration<=SPIN_DURATION);
   if(t===.1){assert.notEqual(plan.index,end);assert.ok(plan.duration<1500);}
  }
  assert.deepEqual(earlyBrakePlan(rouletteOffset(end),start,end),{index:end,duration:0});
 }
});

test('a second action stops the animation once, and stale callbacks cannot finish the spin',async()=>{
 const {start,end}=rouletteEndpoints(1);
 const control={requested:false},animations=[],targets=[],values=[];
 const position={setValue:value=>values.push(value),stopAnimation:cb=>{animations[0].complete({finished:false});cb(rouletteOffset(start-4))}};
 const result=runRouletteMotion({position,start,end,control,onBrakeTarget:index=>targets.push(index),
  animate:(to,duration,easing)=>{const a={to,duration,easing,start(cb){a.complete=cb;},stop(){a.complete({finished:false});}};animations.push(a);return a;}
 });
 control.brake();control.brake?.();
 assert.equal(animations.length,2);
 assert.equal(targets.length,1);
 assert.notEqual(targets[0],end);
 assert.equal(animations[1].easing(0),0);
 assert.equal(animations[1].easing(1),1);
 animations[0].complete({finished:false}); // repeated stale callback
 animations[1].complete({finished:true});
 assert.equal(await result,targets[0]);
 assert.deepEqual(values,[rouletteOffset(targets[0])]);
 assert.equal(control.brake,null);
});

test('the natural spin keeps the planned winner index',async()=>{
 const {start,end}=rouletteEndpoints(-1);
 const position={setValue:value=>assert.equal(value,rouletteOffset(end))},control={requested:false};
 const result=await runRouletteMotion({position,start,end,control,onBrakeTarget:()=>assert.fail('Unexpected brake'),animate:()=>({start:cb=>cb({finished:true})})});
 assert.equal(result,end);
});
