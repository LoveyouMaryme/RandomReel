import {walletCapacity} from './progression-core.mjs';
export function slot(mode){if(mode==='adventure')return 1;if(mode==='sandbox')return 2;throw Error('Invalid game mode');}
export const copyGame=s=>JSON.parse(JSON.stringify(s));
export function sandboxAction(s,action,capacity,finish){switch(action){case 'xp':{s.xp+=1000;const cap=Math.max(s.cap,walletCapacity(s));s.balance+=cap-s.cap;s.cap=cap;break;}case 'refill':s.balance=s.cap;break;case 'cooldowns':s.cooldowns=[];break;case 'complete':{const q=s.active[0];if(!q)throw Error('Accept a quest first');q.before=q.before||'Sandbox test: before';finish(s,q.id,'Sandbox test: after','success',3,'independent',45);break;}default:throw Error('Unknown sandbox action');}}
