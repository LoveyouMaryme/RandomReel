import {Queue} from './queue.mjs';
import {Worker} from './worker.mjs';
import {hasEvidence} from './collection-refresh.mjs';

// Single writer only. Every paid attempt must have a verified cloud checkpoint
// before the provider call. Unknown outcomes require manual review, never auto retry.
export async function classifyCloud({store,cloud,folder,head,provider,limit=1,inputRate=null,outputRate=null,allowedUrls=null,beforeAttempt=()=>{},onProgress=()=>{},shouldContinue=()=>true}){
 if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('Specify a batch limit from 1 to 100');
 const db=store.db,queue=new Queue(db,{maxAttempts:1,lease:1800,allowedUrls});
 const summary={attempted:0,completed:0,failed:0,interrupted:0,needsReview:0};
 let checkpointFailed=false;
 const checkpoint=async()=>{try{head=await cloud.save(folder,db,head)}catch{checkpointFailed=true;throw Error('Cloud checkpoint failed; stop and reconcile before retrying')}};
 // The previous process may have paid for an interrupted request.
 summary.interrupted=Number(db.prepare("UPDATE classification_queue SET status='failed',token=NULL,lease_until=NULL,last_error='Interrupted classification; outcome unknown; manual review required' WHERE status='processing'").run().changes);
 if(summary.interrupted)await checkpoint();
 const worker=new Worker(store,queue,{classify:async(metadata,labels)=>{
  if(!hasEvidence(metadata))throw Error('Insufficient classification evidence');
  beforeAttempt();
  await checkpoint();
  summary.attempted++;
  return provider.classify(metadata,labels);
 }},{inputRate,outputRate});
 for(let i=0;i<limit;i++){
  if(!shouldContinue())break;
  const result=await worker.runOne();
  if(checkpointFailed)throw Error('Cloud checkpoint failed; no further classification attempted');
  if(result===null)break;
  if(result==='completed')summary.completed++;else summary.failed++;
  await checkpoint();
  onProgress({...summary});
  if(result!=='completed')break; // stop on provider/validation failure, avoid repeated spend
 }
 return {...summary,generation:head.generation,queue:queue.stats()};
}
