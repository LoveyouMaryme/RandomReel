import {createHash} from 'node:crypto';
const MAX=20*1024*1024, FOLDER='application/vnd.google-apps.folder';
const FIELDS='id,name,mimeType,parents,trashed,version,createdTime,modifiedTime,size,md5Checksum';
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{8,200}$/.test(x)&&x!=='root';
const eligible=n=>typeof n==='string'&&(/\.zip$/i.test(n)||/^saved_(posts|collections)\.json$/i.test(n));
const matches=(a,b)=>a.id===b.id&&a.version===b.version&&a.md5Checksum===b.md5Checksum&&a.size===b.size&&a.name===b.name&&a.parents?.length===1&&b.parents?.length===1&&a.parents[0]===b.parents[0]&&!a.trashed;
export class DriveSource{
 constructor({getToken,folderId,fetcher=fetch}){if(!validId(folderId)||typeof getToken!=='function')throw Error('Set a dedicated Google Drive folder ID and read-only credential');Object.assign(this,{getToken,folderId,fetcher});this.listed=new Map();this.folders=new Map()}
 async request(path,query={}){
  const token=await this.getToken();if(!token)throw Error('Drive authorization unavailable');
  const response=await this.fetcher('https://www.googleapis.com/drive/v3/'+path+'?'+new URLSearchParams(query),{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(45000),redirect:'error'});
  if(!response.ok)throw Error('Google Drive request failed (HTTP '+response.status+'); check folder access');
  return response;
 }
 async metadata(id){if(!validId(id))throw Error('Invalid file ID');return (await this.request('files/'+id,{fields:FIELDS,supportsAllDrives:'true'})).json()}
 async list(){
  this.listed.clear();this.folders.clear();
  const root=await this.metadata(this.folderId);if(root.id!==this.folderId||root.mimeType!==FOLDER||root.trashed)throw Error('Selected export folder unavailable');
  const folderIndex=new Map([[root.id,root]]);
  const pending=[{id:this.folderId,depth:0}],visited=new Set(),found=new Map();let pages=0;
  while(pending.length){
   const {id,depth}=pending.shift();if(visited.has(id))continue;visited.add(id);if(visited.size>100||depth>10)throw Error('Choose a smaller dedicated export folder');
   let pageToken;
   do{
    if(++pages>100)throw Error('Too many export listing pages');
    const page=await (await this.request('files',{q:"'"+id+"' in parents and trashed = false",fields:'nextPageToken,incompleteSearch,files('+FIELDS+')',pageSize:'100',supportsAllDrives:'true',includeItemsFromAllDrives:'true',...(pageToken?{pageToken}:{})})).json();
    if(page.incompleteSearch)throw Error('Drive returned incomplete export listing');
    for(const f of page.files||[]){
     if(!validId(f.id)||f.trashed||f.parents?.length!==1||f.parents[0]!==id)continue;
     if(f.mimeType===FOLDER){folderIndex.set(f.id,f);pending.push({id:f.id,depth:depth+1});continue}
     if(f.mimeType?.startsWith('application/vnd.google-apps.')||!eligible(f.name)||!/^\d+$/.test(f.size||'')||!Number.isSafeInteger(Number(f.size))||!f.version||!/^[a-f0-9]{32}$/i.test(f.md5Checksum||''))continue;
     found.set(f.id,f);
    }
    pageToken=page.nextPageToken;
   }while(pageToken)
  }
  this.listed=found;this.folders=folderIndex;
  return [...found.values()].sort((a,b)=>String(b.modifiedTime).localeCompare(String(a.modifiedTime))||a.id.localeCompare(b.id));
 }
 async download(file){
  const listed=this.listed.get(file?.id);
  if(!listed||!matches(listed,file)||Number(listed.size)>MAX)throw Error('Export must be listed first and within 20 MB');
  // Verify ancestry again before reading data. Shortcuts are never followed.
  let parent=listed.parents[0],depth=0;
  while(parent!==this.folderId){
   if(++depth>10)throw Error('Invalid export ancestry');
   const m=await this.metadata(parent);if(m.id!==parent||m.trashed||m.mimeType!==FOLDER||m.parents?.length!==1||!validId(m.parents[0]))throw Error('Export moved outside selected folder');
   parent=m.parents[0];
  }
  if(!matches(await this.metadata(listed.id),listed))throw Error('Export changed; list again');
  const response=await this.request('files/'+listed.id,{alt:'media',supportsAllDrives:'true'});
  if(!response.body)throw Error('Empty export');
  const chunks=[];let bytes=0;
  for await(const chunk of response.body){bytes+=chunk.byteLength;if(bytes>MAX)throw Error('Export exceeds 20 MB download limit');chunks.push(Buffer.from(chunk))}
  const data=Buffer.concat(chunks);
  if(bytes!==Number(listed.size)||createHash('md5').update(data).digest('hex')!==listed.md5Checksum.toLowerCase()||!matches(await this.metadata(listed.id),listed))throw Error('Export changed; list again');
  return data;
 }
}
