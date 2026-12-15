// Keep provider bodies, prompts, credentials and reel URLs out of diagnostics.
const safe=v=>typeof v==='string'&&/^[a-zA-Z0-9_.-]{1,100}$/.test(v)?v:undefined;
export function stageError(stage,code,details={}){
 return Object.assign(new Error(stage+' failed'),{diagnostic:{stage,code:safe(code)||'unknown',...details}});
}
export async function providerHttpError(stage,response){
 let data;try{data=await response.json()}catch{}
 return stageError(stage,'provider_http',{status:response.status,providerCode:safe(data?.error?.code),providerType:safe(data?.error?.type),parameter:safe(data?.error?.param),requestId:safe(response.headers?.get?.('x-request-id'))});
}
export function describeFailure(stage,error){
 if(error?.diagnostic)return error.diagnostic;
 return {stage,code:['AbortError','TimeoutError'].includes(error?.name)?'timeout':'unexpected'};
}
