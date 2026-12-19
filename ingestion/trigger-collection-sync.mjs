const token=process.env.SIDEBLOOM_SYNC_TOKEN;
if(!token)throw Error('Configure SIDEBLOOM_SYNC_TOKEN');
const base='https://sidebloom-intake-twsh.onrender.com/v1/collection';
async function req(path,options){const res=await fetch(base+path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},signal:AbortSignal.timeout(120000)});if(!res.ok)throw Error('Sync endpoint returned '+res.status);return res.json();}
const {job}=await req('/refresh',{method:'POST',body:'{}'});
for(let i=0;i<180;i++){
 await new Promise(r=>setTimeout(r,5000));const current=(await req('/job')).job;
 if(current?.id!==job.id)throw Error('Refresh status unavailable; no automatic retry');
 if(current.status==='running')continue;
 if(current.status!=='finished')throw Error('Refresh requires attention');
 console.log(JSON.stringify({status:current.status,generation:current.result.summary.generation,ai:current.result.summary.ai,exports:current.result.summary.exports}));process.exit(0);
}
throw Error('Refresh polling timed out; check Render logs before retrying');
