// Reward-only original synthesized chimes. Tweak these descriptors without
// touching Play/Assessment audio or the progression model.
const voice=(frequency,delay,length,volume,end=frequency)=>({frequency,delay,length,volume,end});
export const REWARD_SOUNDS=Object.freeze({
 'reward-overall-fill':[voice(523.25,0,.45,.045),voice(659.25,.22,.45,.048),voice(783.99,.45,.42,.05)],
 'reward-hobby-fill':[voice(659.25,0,.30,.028),voice(783.99,.14,.28,.032)],
 'reward-check':[voice(690,0,.15,.09,420)],
 'reward-refill':[voice(987.77,0,.28,.045),voice(1318.51,.12,.30,.05)],
 'reward-discovery':[voice(659.25,0,.33,.05),voice(987.77,.14,.36,.06),voice(1318.51,.28,.37,.06)],
 'reward-job-level':[voice(523.25,0,.36,.045),voice(783.99,.12,.4,.05),voice(1046.5,.26,.42,.065)],
 'reward-hobby-level':[voice(392,0,.60,.045),voice(523.25,.18,.62,.06),voice(659.25,.36,.70,.075),voice(783.99,.55,.70,.10),voice(1046.5,.68,.57,.085)],
 'reward-player-level':[voice(261.63,0,.85,.055),voice(392,.22,.90,.07),voice(523.25,.44,.96,.085),voice(659.25,.66,.98,.095),voice(783.99,.88,1.07,.11),voice(1046.5,1.10,.85,.13),voice(1318.51,1.30,.65,.12),voice(523.25,1.10,.85,.07)],
 'reward-slot':[voice(523.25,0,.28,.05),voice(783.99,.13,.37,.065)]
});
export function rewardHaptic(event){return event==='reward-check'?'light':event==='reward-hobby-level'?'hobby':event==='reward-player-level'?'grand':null}
