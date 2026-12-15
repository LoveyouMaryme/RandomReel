import {randomBytes,createHash} from 'node:crypto';
const count=Number(process.argv[2]||5);
if(!Number.isInteger(count)||count<1||count>5)throw Error('Choose 1 to 5 beta invitations');
const codes=Array.from({length:count},()=>randomBytes(24).toString('hex'));
console.log('PRIVATE: save these in your password manager, one per tester; never commit or send to chat.');
codes.forEach((code,i)=>console.log('Tester '+(i+1)+': '+code));
console.log('\nRender SIDEBLOOM_INVITE_HASHES (comma-separated hashes only):\n'+codes.map(code=>createHash('sha256').update(code).digest('hex')).join(','));
