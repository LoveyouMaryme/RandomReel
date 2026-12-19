// Owner-only beta source. No root search, uploads, deletions or unrelated file reads.
const MAX=20*1024*1024;
const folderPath=p=>{if(typeof p!=='string'||!p.startsWith('/')||p==='/'||p.endsWith('/')||p.includes('//')||p.split('/').some(x=>x==='.'||x==='..'))throw Error('Choose a dedicated non-root Dropbox export folder');return p.toLowerCase()};
const eligible=n=>typeof n==='string'&&(/\.zip$/i.test(n)||/^saved_(posts|collections)\.json$/i.test(n));
const within=(p,root)=>typeof p==='string'&&p.toLowerCase().startsWith(root+'/');
const headerJson=v=>JSON.stringify(v).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
export class DropboxSource{
 constructor({token,folder,fetcher=fetch}){if(!token)throw Error('Set DROPBOX_ACCESS_TOKEN locally');Object.assign(this,{token,folder:folderPath(folder),fetcher})}
 async request(host,endpoint,body,extra={}){
  const response=await this.fetcher('https://'+host+'/2/files/'+endpoint,{method:'POST',headers:{Authorization:'Bearer '+this.token,...(body?{'Content-Type':'application/json'}:{}),...extra},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(45000),redirect:'error'});
  if(!response.ok)throw Error('Dropbox '+endpoint+' failed (HTTP '+response.status+'); check authorization and selected folder');
  return response;
 }
 async list(){
  let page=await (await this.request('api.dropboxapi.com','list_folder',{path:this.folder,recursive:true,include_deleted:false})).json();
  const files=[];let pages=0;
  while(true){
   if(++pages>100)throw Error('Too many Dropbox pages; choose a smaller export folder');
   for(const f of page.entries||[]){
    if(f['.tag']!=='file'||!eligible(f.name)||!within(f.path_lower,this.folder)||typeof f.id!=='string'||typeof f.rev!=='string'||!Number.isSafeInteger(f.size)||f.size<0)continue;
    files.push({name:f.name,path:f.path_lower,id:f.id,rev:f.rev,size:f.size,modified:f.server_modified});
   }
   if(!page.has_more)break;
   page=await (await this.request('api.dropboxapi.com','list_folder/continue',{cursor:page.cursor})).json();
  }
  return files.sort((a,b)=>String(b.modified).localeCompare(String(a.modified))||a.path.localeCompare(b.path));
 }
 async download(file){
  if(!within(file?.path,this.folder)||!eligible(file.name)||typeof file.id!=='string'||typeof file.rev!=='string'||!Number.isSafeInteger(file.size)||file.size<0||file.size>MAX)throw Error('Invalid or oversized export selection');
  // Use the listed revision, rather than reading a potentially changed path.
  const response=await this.request('content.dropboxapi.com','download',null,{'Dropbox-API-Arg':headerJson({path:'rev:'+file.rev})});
  const meta=JSON.parse(response.headers.get('Dropbox-API-Result')||'{}');
  if(meta.rev!==file.rev||meta.id!==file.id||!within(meta.path_lower,this.folder))throw Error('Export revision changed; list again');
  if(!response.body)throw Error('Empty Dropbox download');
  const chunks=[];let bytes=0;
  for await(const chunk of response.body){bytes+=chunk.byteLength;if(bytes>MAX)throw Error('Export exceeds 20 MB download limit');chunks.push(Buffer.from(chunk))}
  if(bytes!==file.size)throw Error('Export size changed; list again');
  return Buffer.concat(chunks);
 }
}
