import {SPIN_DURATION,ROULETTE_BRAKE_START,PLAY_CARD_PITCH,PLAY_CARD_WIDTH,rouletteOffset,rouletteProgress} from './design.mjs';

// Estimate the native animation's instantaneous speed from its actual offset.
// Select a nearer landing card, never reversing or changing the selected reel.
export function earlyBrakePlan(position,start,end){
  const from=rouletteOffset(start),to=rouletteOffset(end),distance=Math.abs(to-from);
  const direction=Math.sign(end-start);
  if(!Number.isFinite(position)||!distance)return {index:end,duration:0};
  const remaining=Math.min(distance,Math.max(0,(position-to)*direction));
  if(remaining<1)return {index:end,duration:0};
  const initialSpeed=distance/(SPIN_DURATION*(ROULETTE_BRAKE_START+(1-ROULETTE_BRAKE_START)/2));
  const deceleration=initialSpeed/(SPIN_DURATION*(1-ROULETTE_BRAKE_START));
  const speed=Math.min(initialSpeed,Math.sqrt(2*deceleration*remaining));
  const stoppingDistance=Math.min(remaining,Math.max(2*PLAY_CARD_PITCH,speed*500));
  const current=(-position-PLAY_CARD_WIDTH/2)/PLAY_CARD_PITCH;
  const ideal=Math.round(current+direction*stoppingDistance/PLAY_CARD_PITCH);
  const index=direction>0?Math.min(end,Math.max(Math.ceil(current),ideal)):Math.max(end,Math.min(Math.floor(current),ideal));
  return {index,duration:Math.max(0,Math.round(2*Math.abs(rouletteOffset(index)-position)/speed))};
}

// The caller has already chosen and persisted the winner. Braking changes only
// the visual landing index. Ignore the stopped animation's completion callback.
export function runRouletteMotion({position,animate,start,end,control,onBrakeTarget}){
  return new Promise((resolve,reject)=>{
    let phase='cruise',target=end,active=null,timer,settled=false;
    const cleanup=()=>{clearTimeout(timer);control.brake=null;active=null;};
    const finish=()=>{if(settled)return;settled=true;cleanup();position.setValue(rouletteOffset(target));resolve(target);};
    const fail=error=>{if(settled)return;settled=true;cleanup();reject(error);};
    function launch(index,duration,easing){
      target=index;
      if(duration===0){finish();return;}
      const animation=animate(rouletteOffset(index),duration,easing);
      active=animation;
      timer=setTimeout(()=>{
        if(settled||active!==animation)return;
        active=null;
        try{animation.stop();finish();}catch(error){fail(error);}
      },duration+500);
      animation.start(()=>{if(!settled&&active===animation)finish();});
    }
    function brake(){
      if(settled||phase!=='cruise')return;
      phase='switching';active=null;clearTimeout(timer);
      // Keep the original winner as a fallback if the native callback stalls.
      timer=setTimeout(finish,750);
      try{
        position.stopAnimation(value=>{
          if(settled)return;
          clearTimeout(timer);
          try{
            const plan=earlyBrakePlan(value,start,end);
            onBrakeTarget(plan.index);
            phase='braking';
            launch(plan.index,plan.duration,t=>1-(1-t)*(1-t));
          }catch(error){fail(error);}
        });
      }catch(error){fail(error);}
    }
    control.brake=brake;
    try{launch(end,SPIN_DURATION,rouletteProgress);if(control.requested)brake();}
    catch(error){fail(error);}
  });
}
