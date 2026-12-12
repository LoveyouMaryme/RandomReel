// PR21 approved assessment interaction and original bell tones.
export const ASSESSMENT_SLIDE_MS=350;
export const OUTCOME_HOLD_MS=180;
export const ASSESSMENT_TONES=Object.freeze([
 Object.freeze({frequency:523.25,volume:.05,length:.36}),
 Object.freeze({frequency:659.25,volume:.063,length:.36}),
 Object.freeze({frequency:783.99,volume:.076,length:.36}),
 Object.freeze({frequency:1046.5,volume:.089,length:.8})
]);
export const assessmentReady=({outcome,difficulty,independence})=>['success','partial','failed'].includes(outcome)&&Number.isInteger(difficulty)&&difficulty>=1&&difficulty<=5&&['assisted','guided','independent','advanced'].includes(independence);
