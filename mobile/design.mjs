// Approved PR17 visual and interaction constants. Keep these shared by capture and journal.
export const MEDIA_COLORS=Object.freeze({text:Object.freeze(['#E0EBDD','#46754A','pencil-outline']),audio:Object.freeze(['#E9E1F1','#8971A5','mic-outline']),video:Object.freeze(['#F1E0E5','#A36C80','videocam-outline']),photo:Object.freeze(['#E0E9EE','#52788B','camera-outline'])});
export const WAVE_BARS=24;
export const SPIN_DURATION=4387.5;
export const LANDING_HOLD=1500;
export const swipeDirection=(dx,dy)=>Math.abs(dx)>=25&&Math.abs(dx)>Math.abs(dy)*1.3?(dx>0?1:-1):0;
export function waveBars(samples=[]){return Array(WAVE_BARS).fill(0).concat(samples).slice(-WAVE_BARS).map(v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0)}

// Align the bottom of the focused writing box just above the resized viewport.
export function writingScrollTarget({offset,fieldTop,fieldHeight,viewportTop,viewportHeight,gap=8}){return Math.max(0,offset+fieldTop+fieldHeight-(viewportTop+viewportHeight)+gap)}

// PR19: constant speed for 30% of time, then continuous linear braking to rest.
export const ROULETTE_BRAKE_START=.30;
export const ROULETTE_CARD_COUNT=42;
export const ROULETTE_WINNER_STYLE=Object.freeze({borderColor:'#C5A45C',backgroundColor:'#FFF9E9',shadowColor:'#B49458',shadowOpacity:.85,shadowRadius:9,elevation:6});
export function rouletteProgress(time){const t=Math.max(0,Math.min(1,time)),b=ROULETTE_BRAKE_START,tail=1-b,v=1/(b+tail/2);if(t>=1)return 1;if(t<=b)return v*t;const u=(t-b)/tail;return v*(b+tail*(u-u*u/2))}
export function rouletteEndpoints(direction){return direction>0?{start:ROULETTE_CARD_COUNT-3,end:2}:{start:2,end:ROULETTE_CARD_COUNT-3}}

export const PLAY_CARD_WIDTH=108,PLAY_CARD_GAP=12,PLAY_CARD_PITCH=PLAY_CARD_WIDTH+PLAY_CARD_GAP;
export const rouletteOffset=index=>-(index*PLAY_CARD_PITCH+PLAY_CARD_WIDTH/2);
export const PLAY_BUMP=Object.freeze({duration:1150,peakAt:.35,peakScale:1.16,settledScale:1.11});
export const PLAY_DIFFICULTY=Object.freeze([['#E0EBDD','#46754A'],['#E0E9EE','#52788B'],['#F3EACF','#A18745'],['#F4E1D1','#B47B4D'],['#F5E0DF','#B65B53']].map(Object.freeze));
export const PLAY_DECISIONS=Object.freeze({now:Object.freeze({bg:'#E0EBDD',border:'#B6C9AD',fg:'#46754A',label:"Let's do it now!"}),later:Object.freeze({bg:'#F3EACF',border:'#DBC99D',fg:'#90763E',label:'Maybe another time'}),no:Object.freeze({bg:'#F1E0E5',border:'#DDBCC5',fg:'#A36C80',label:"I'm not interested"})});
export function formatPlayMinutes(minutes){if(!Number.isFinite(minutes)||minutes<=0)return '';const m=Math.round(minutes);return m<60?m+' min':Math.floor(m/60)+'h'+(m%60?' '+m%60+'m':'')}
