import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
export function buildFlow(template,approved,previous=[]){
 const names=[...template.matchAll(/^- takeScreenshot: ([a-z][a-z0-9-]*)$/gm)].map(m=>m[1]);
 if(new Set(names).size!==names.length)throw Error('Duplicate screenshot names');
 if(!Array.isArray(approved)||new Set(approved).size!==approved.length)throw Error('Invalid approved baseline manifest');
 for(const name of [...approved,...previous])if(!names.includes(name)||!approved.includes(name))throw Error('Missing approved screenshot checkpoint: '+name);
 return template.replace(/^- takeScreenshot: ([a-z][a-z0-9-]*)$/gm,(line,name)=>approved.includes(name)?line+'\n- assertScreenshot:\n    path: baselines/'+name+'.png\n    thresholdPercentage: 99.5':line);
}
function main(){
 const here=dirname(fileURLToPath(import.meta.url)),out=resolve('visual-results'),workspace=resolve(out,'workspace');
 const approved=JSON.parse(readFileSync(resolve(here,'approved.json'),'utf8'));
 let previous=[];if(process.env.BASE_SHA){try{previous=JSON.parse(execFileSync('git',['show',process.env.BASE_SHA+':mobile/visual-tests/approved.json'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}))}catch(e){if(e.status!==128)throw e}}
 const template=readFileSync(resolve(here,'smoke.yaml'),'utf8');
 const generated=buildFlow(template,approved,previous);
 mkdirSync(resolve(workspace,'baselines'),{recursive:true});
 for(const name of approved){const src=resolve(here,'baselines',name+'.png');if(!existsSync(src))throw Error('Approved PNG missing: '+name);copyFileSync(src,resolve(workspace,'baselines',name+'.png'))}
 writeFileSync(resolve(workspace,'smoke.yaml'),generated);
 const total=[...template.matchAll(/^- takeScreenshot: /gm)].length;
 const message='Maestro: '+approved.length+'/'+total+' checkpoints have approved visual baselines. '+(approved.length?'Approved screenshots are checked; other screenshots are candidates.':'Capture-only bootstrap; no visual assertions until screenshots are approved.');
 console.log(message);writeFileSync(resolve(out,'baseline-status.txt'),message+'\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
