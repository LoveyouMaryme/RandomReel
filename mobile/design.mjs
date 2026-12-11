// Approved PR17 visual and interaction constants. Keep these shared by capture and journal.
export const MEDIA_COLORS=Object.freeze({text:Object.freeze(['#E0EBDD','#46754A','pencil-outline']),audio:Object.freeze(['#E9E1F1','#8971A5','mic-outline']),video:Object.freeze(['#F1E0E5','#A36C80','videocam-outline']),photo:Object.freeze(['#E0E9EE','#52788B','camera-outline'])});
export const WAVE_BARS=24;
export const SPIN_DURATION=5850;
export const LANDING_HOLD=850;
export const swipeDirection=(dx,dy)=>Math.abs(dx)>=25&&Math.abs(dx)>Math.abs(dy)*1.3?(dx>0?1:-1):0;
export function waveBars(samples=[]){return Array(WAVE_BARS).fill(0).concat(samples).slice(-WAVE_BARS).map(v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0)}

// Align the bottom of the focused writing box just above the resized viewport.
export function writingScrollTarget({offset,fieldTop,fieldHeight,viewportTop,viewportHeight,gap=8}){return Math.max(0,offset+fieldTop+fieldHeight-(viewportTop+viewportHeight)+gap)}

// PR19: constant speed for 85% of time, then continuous linear braking to rest.
export const ROULETTE_BRAKE_START=.85;
export const ROULETTE_CARD_COUNT=60;
export const ROULETTE_WINNER_STYLE=Object.freeze({borderColor:'#C5A45C',backgroundColor:'#FFF9E9',shadowColor:'#B49458',shadowOpacity:.85,shadowRadius:9,elevation:6});
export function rouletteProgress(time){const t=Math.max(0,Math.min(1,time)),b=ROULETTE_BRAKE_START,tail=1-b,v=1/(b+tail/2);if(t>=1)return 1;if(t<=b)return v*t;const u=(t-b)/tail;return v*(b+tail*(u-u*u/2))}
export function rouletteEndpoints(direction){return direction>0?{start:ROULETTE_CARD_COUNT-3,end:2}:{start:2,end:ROULETTE_CARD_COUNT-3}}
