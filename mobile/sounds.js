import {File,Paths} from 'expo-file-system';
import {ASSESSMENT_TONES} from './assessment-core.mjs';
import {REWARD_SOUNDS} from './reward-sound-core.mjs';
const rate=16000;
function wav(name,notes,spacing=.1,duration=.28){const total=Math.ceil(rate*((notes.length-1)*spacing+duration)),bytes=new Uint8Array(44+total*2),v=new DataView(bytes.buffer);const str=(at,t)=>[...t].forEach((c,i)=>bytes[at+i]=c.charCodeAt(0));str(0,'RIFF');v.setUint32(4,bytes.length-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,total*2,true);for(let i=0;i<total;i++){let sample=0;for(let j=0;j<notes.length;j++){const t=i/rate-j*spacing;if(t>=0&&t<duration){const f=notes[j],env=Math.min(1,t/.012)*Math.exp(-4*t/duration)*Math.min(1,(duration-t)/.015);sample+=Math.sin(2*Math.PI*f*t)*env*.22}}v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,sample))*32767),true)}const f=new File(Paths.cache,'rr-v3-'+name+'.wav');if(!f.exists){f.create({overwrite:true});f.write(bytes)}return {uri:f.uri}}
export const tickSource=wav('tick',[850],0,.065),chimeSource=wav('landing',[523.25,659.25,783.99,1046.5],.1,.4);
export const memorySource=wav('memory',[659.25,783.99],.045,.18),selectionSource=wav('selection',[523.25,783.99],.055,.24),assessmentSource=wav('assessment',[523.25,659.25,783.99,1046.5],.095,.65),levelSource=wav('level',[392,523.25,659.25,783.99,1046.5,1318.5],.115,.7),jobSource=wav('job',[440,554.37,659.25,880,1108.73],.13,.65),slotSource=wav('slot',[392,523.25,783.99,1046.5],.13,.5),laterSource=wav('later',[523.25,440,349.23],.16,.4),refuseSource=wav('refuse',[580,390,290,160,85],.12,.23);

export const attributeSource=wav('attribute-gain',[523.25,659.25],.1,.32),jobGainSource=wav('job-gain',[587.33,783.99,987.77],.09,.35),skillGainSource=wav('skill-gain',[659.25,987.77,1318.5],.075,.35);

export const refillSource=wav('refill',[987.77,1318.5],.09,.4);


// Play-only voices derived from the approved browser prototype. The gain boost is
// uniform so relative melody and harmonics remain unchanged on phone speakers.
function playVoice(name,notes,boost=2.5){
 const hz=24000,end=Math.max(...notes.map(n=>n.delay+n.length)),count=Math.ceil(end*hz),bytes=new Uint8Array(44+count*2),v=new DataView(bytes.buffer);
 const str=(at,t)=>[...t].forEach((c,i)=>bytes[at+i]=c.charCodeAt(0));str(0,'RIFF');v.setUint32(4,bytes.length-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,hz,true);v.setUint32(28,hz*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,count*2,true);
 for(let i=0;i<count;i++){let mix=0;for(const n of notes){const t=i/hz-n.delay;if(t<0||t>=n.length)continue;const attack=Math.min(.009,n.length/2),amp=t<attack?.001*Math.pow(n.volume/.001,t/attack):n.volume*Math.pow(.001/n.volume,(t-attack)/(n.length-attack));const k=Math.log((n.end||n.frequency)/n.frequency)/n.length;const cycles=Math.abs(k)<1e-9?n.frequency*t:n.frequency*Math.expm1(k*t)/k;const wave=n.type==='triangle'?2/Math.PI*Math.asin(Math.sin(2*Math.PI*cycles)):Math.sin(2*Math.PI*cycles);mix+=wave*amp}v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,mix*boost))*32767),true)}
 const file=new File(Paths.cache,'sidebloom-play-v2-'+name+'.wav');if(!file.exists){file.create({overwrite:true});file.write(bytes)}return {uri:file.uri}
}
const tone=(frequency,delay,length,volume,type='sine',end=frequency)=>({frequency,delay,length,volume,type,end});
export const rouletteLandingSource=playVoice('land',[...[523.25,659.25,783.99,1046.5,1318.5].map((f,i)=>tone(f,i*.09,.8,.11)),tone(1567.98,.36,.9,.04)]);
export const playAcceptSource=playVoice('accept',[...[659.25,783.99,1046.5,1318.51].map((f,i)=>tone(f,i*.095,.65,.095)),tone(1567.98,.27,.65,.025)]);
export const playLaterSource=playVoice('later',[tone(440,0,.22,.055),tone(493.88,.16,.32,.045)]);
export const playDeclineSource=playVoice('decline',[tone(580,0,.24,.07,'triangle',290),tone(290,.23,.46,.07,'triangle',85)]);
export const playTickSource=playVoice('tick',[tone(850,0,.04,.022,'triangle')],1.5);


// Separate assessment-only cache names; leave every approved Play and reward sound unchanged.
const assessmentVoice=(index)=>{const {frequency,volume,length}=ASSESSMENT_TONES[index];return playVoice('assessment-v1-'+index,[tone(frequency,0,length,volume),tone(frequency*2,0,length,volume*.13)],2.5)};
export const assessOutcomeSource=assessmentVoice(0),assessDifficultySource=assessmentVoice(1),assessIndependenceSource=assessmentVoice(2),assessConfirmSource=assessmentVoice(3);

// Versioned reward-only WAVs. Existing approved sounds are untouched.
export const rewardSources=Object.fromEntries(Object.entries(REWARD_SOUNDS).map(([key,notes])=>[key,playVoice('reward-v1-'+key,notes,1.5)]));
