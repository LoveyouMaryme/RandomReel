import {retrieve} from './thumbnail-core.mjs';
for(const id of ['DcQjvsaqlyb','DcKVhQtpEy1','DbBdGQusu08']){const url='https://www.instagram.com/reel/'+id+'/';const result=await retrieve({url});console.log(id,result?'retrieved '+result.data.length+' bytes':'unavailable');}
