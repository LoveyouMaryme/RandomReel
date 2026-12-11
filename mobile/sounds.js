import {File,Paths} from 'expo-file-system';
const rate=16000;
function wav(name,notes,spacing=.1,duration=.28){const total=Math.ceil(rate*((notes.length-1)*spacing+duration)),bytes=new Uint8Array(44+total*2),v=new DataView(bytes.buffer);const str=(at,t)=>[...t].forEach((c,i)=>bytes[at+i]=c.charCodeAt(0));str(0,'RIFF');v.setUint32(4,bytes.length-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,total*2,true);for(let i=0;i<total;i++){let sample=0;for(let j=0;j<notes.length;j++){const t=i/rate-j*spacing;if(t>=0&&t<duration){const f=notes[j],env=Math.min(1,t/.012)*Math.exp(-4*t/duration)*Math.min(1,(duration-t)/.015);sample+=Math.sin(2*Math.PI*f*t)*env*.22}}v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,sample))*32767),true)}const f=new File(Paths.cache,'rr-v3-'+name+'.wav');if(!f.exists){f.create({overwrite:true});f.write(bytes)}return {uri:f.uri}}
export const tickSource=wav('tick',[850],0,.065),chimeSource=wav('landing',[523.25,659.25,783.99,1046.5],.1,.4);
export const memorySource=wav('memory',[659.25,783.99],.045,.18),selectionSource=wav('selection',[523.25,783.99],.055,.24),assessmentSource=wav('assessment',[523.25,659.25,783.99,1046.5],.095,.65),levelSource=wav('level',[392,523.25,659.25,783.99,1046.5,1318.5],.115,.7),jobSource=wav('job',[440,554.37,659.25,880,1108.73],.13,.65),slotSource=wav('slot',[392,523.25,783.99,1046.5],.13,.5),laterSource=wav('later',[523.25,440,349.23],.16,.4),refuseSource=wav('refuse',[580,390,290,160,85],.12,.23);

export const attributeSource=wav('attribute-gain',[523.25,659.25],.1,.32),jobGainSource=wav('job-gain',[587.33,783.99,987.77],.09,.35),skillGainSource=wav('skill-gain',[659.25,987.77,1318.5],.075,.35);

export const refillSource=wav('refill',[987.77,1318.5],.09,.4);

// Dedicated Play landing sound; other reward and acceptance sounds stay unchanged.
export const rouletteLandingSource=wav('roulette-landing-v1',[523.25,659.25,783.99,1046.5],.095,.65);
