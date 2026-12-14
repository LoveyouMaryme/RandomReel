// Reward-only original synthesized sounds; Play/Assessment stay unchanged.
// Cozy plucks for ordinary XP, crystalline harmonics for the crown.
const voice=(frequency,delay,length,volume,end=frequency)=>({frequency,delay,length,volume,end});
export const XP_SOUND_TIMING=Object.freeze({overallMs:1250,hobbyMs:850,finishMs:275});
export function xpSoundPlan(overall,segmentCount){
 const totalMs=overall?XP_SOUND_TIMING.overallMs:XP_SOUND_TIMING.hobbyMs;
 const count=Math.max(1,segmentCount);
 return {totalMs,segments:Array.from({length:count},(_,i)=>Math.round(totalMs*(i+1)/count)-Math.round(totalMs*i/count)),fill:overall?'reward-overall-fill':'reward-hobby-fill',finish:overall?'reward-overall-finish':'reward-hobby-finish'};
}
const cozy=(f,t,d,v=1)=>[voice(f,t,d,.19*v),voice(f*2,t,d*.55,.045*v),voice(f*3,t,d*.2,.012*v)];
const magic=(f,t,d,v=1)=>[voice(f,t,d,.14*v),voice(f*2.01,t,d*.85,.065*v),voice(f*3.02,t,d*.45,.025*v)];
const fill=(ms,v)=>{const d=ms/1000,notes=[0,4,7,9,12,16];return notes.flatMap((n,i)=>cozy(392*2**(n/12),(d-.09)*i/notes.length,Math.min(.16,d/notes.length*.85),v))};
const finish=v=>[1,1.25,1.5,2].flatMap((n,i)=>cozy(392*n,i*.025,.20,v*.75));
export const REWARD_SOUNDS=Object.freeze({
 'reward-overall-fill':fill(XP_SOUND_TIMING.overallMs,1),
 'reward-hobby-fill':fill(XP_SOUND_TIMING.hobbyMs,.68),
 'reward-overall-finish':finish(1),
 'reward-hobby-finish':finish(.68),
 'reward-check':[voice(690,0,.15,.09,420)],
 'reward-refill':[voice(1046.5,0,.35,.075),voice(1568,.065,.35,.075),voice(2093,.13,.35,.075)],
 'reward-discovery':[voice(659.25,0,.33,.05),voice(987.77,.14,.36,.06),voice(1318.51,.28,.37,.06)],
 'reward-job-level':[voice(523.25,0,.36,.045),voice(783.99,.12,.4,.05),voice(1046.5,.26,.42,.065)],
 'reward-hobby-level':[392,493.88,587.33,659.25,783.99].flatMap((f,i)=>cozy(f,i*.17,.24,.75)).concat([392,493.88,587.33,783.99].flatMap((f,i)=>cozy(f,.94+i*.02,.25,.72))),
 'reward-player-level':[440,660,880,1108.73,1318.51,1760,2217.46].flatMap((f,i)=>magic(f,i*.19,.25,.8+i*.06)).concat([440,660,880,1108.73,1318.51,1760].flatMap((f,i)=>magic(f,1.40+i*.014,.48,.75))),
 'reward-slot':[voice(523.25,0,.28,.05),voice(783.99,.13,.37,.065)]
});
export function rewardHaptic(event){return event==='reward-check'?'light':event==='reward-hobby-level'?'hobby':event==='reward-player-level'?'grand':null}
