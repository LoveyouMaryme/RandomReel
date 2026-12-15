import {DriveSource} from './drive-source.mjs';
const FOLDER='application/vnd.google-apps.folder';
const META=/^meta-\d{4}-[A-Za-z]{3}-\d{2}-\d{2}-\d{2}-\d{2}$/;
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{8,200}$/.test(x)&&x!=='root';
// Owner explicitly authorized the dedicated Drive. Only discover top-level
// Meta folders, then inspect the selected account's Saved subtree.
export class OwnerDriveSource extends DriveSource{
 constructor({account,...opts}){
  if(!/^[A-Za-z0-9._]{1,30}$/.test(account||''))throw Error('Specify the Instagram username');
  super({...opts,folderId:'placeholder_root'});this.account=account.toLowerCase();
 }
 async children(parent,filter){
  const files=[];let pageToken;
  for(let i=0;i<100;i++){
   const data=await(await this.request('files',{q:"'"+parent+"' in parents and trashed = false and ("+filter+")",fields:'nextPageToken,incompleteSearch,files(id,name,mimeType,parents,trashed,version,createdTime,modifiedTime,size,md5Checksum)',pageSize:'100',...(pageToken?{pageToken}:{})})).json();
   if(data.incompleteSearch||!Array.isArray(data.files))throw Error('Incomplete Drive listing');
   files.push(...data.files.filter(f=>validId(f.id)&&!f.trashed&&f.parents?.length===1&&f.parents[0]===parent));
   pageToken=data.nextPageToken;if(!pageToken)return files;
  }
  throw Error('Drive listing exceeds page limit');
 }
 async list(){
  this.listed=new Map();this.folders=new Map();
  const root=await(await this.request('files/root',{fields:'id,mimeType,trashed'})).json();
  if(!validId(root.id)||root.mimeType!==FOLDER||root.trashed)throw Error('Dedicated Drive root unavailable');
  const folders=async(id,query)=>(await this.children(id,"mimeType = '"+FOLDER+"' and ("+query+")")).filter(f=>f.mimeType===FOLDER);
  const roots=(await folders(root.id,"name contains 'meta-'")).filter(f=>META.test(f.name)).sort((a,b)=>String(b.createdTime||'').localeCompare(String(a.createdTime||''))||b.name.localeCompare(a.name));
  for(const meta of roots){
   const accounts=(await folders(meta.id,"name contains 'instagram-"+this.account+"-'")).filter(f=>f.name?.toLowerCase().startsWith('instagram-'+this.account+'-'));
   if(!accounts.length)continue;
   if(accounts.length!==1)throw Error('Ambiguous Instagram account export');
   const account=accounts[0];this.folderId=meta.id;this.folders.set(meta.id,meta);this.folders.set(account.id,account);
   const activity=(await folders(account.id,"name = 'your_instagram_activity'")).filter(f=>f.name==='your_instagram_activity');
   if(activity.length!==1)return [];
   this.folders.set(activity[0].id,activity[0]);
   const saved=(await folders(activity[0].id,"name = 'saved'")).filter(f=>f.name==='saved');
   if(saved.length!==1)return [];
   this.folders.set(saved[0].id,saved[0]);
   const files=(await this.children(saved[0].id,"name = 'saved_posts.json' or name = 'saved_collections.json'")).filter(f=>['saved_posts.json','saved_collections.json'].includes(f.name)&&!f.mimeType?.startsWith('application/vnd.google-apps.')&&/^\d+$/.test(f.size||'')&&Number.isSafeInteger(Number(f.size))&&f.version&&/^[a-f0-9]{32}$/i.test(f.md5Checksum||''));
   this.listed=new Map(files.map(f=>[f.id,f]));return files;
  }
  return [];
 }
}
