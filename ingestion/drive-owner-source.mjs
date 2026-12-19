import {DriveSource} from './drive-source.mjs';
import {exportOperation} from './drive-snapshot.mjs';
const FOLDER='application/vnd.google-apps.folder';
const META=/^meta-\d{4}-[A-Za-z]{3}-\d{2}-\d{2}-\d{2}-\d{2}$/;
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{8,200}$/.test(x)&&x!=='root';
// Owner explicitly authorized the dedicated Drive. Only discover top-level
// Meta folders, then inspect the selected account's Saved subtree.
export class OwnerDriveSource extends DriveSource{
 constructor({account,allExports=false,exportIds=[],expectedRoot,...opts}){
  if(!/^[A-Za-z0-9._]{1,30}$/.test(account||''))throw Error('Specify the Instagram username');
  if(!Array.isArray(exportIds)||exportIds.length>20||exportIds.some(id=>!validId(id)))throw Error('Invalid explicit export IDs');
  super({...opts,folderId:'placeholder_root'});this.exportIds=[...new Set(exportIds)];this.expectedRoot=expectedRoot;this.account=account.toLowerCase();this.allExports=allExports;this.exportRoots=new Map();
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
  this.listed=new Map();this.folders=new Map();this.exportRoots=new Map();
  const root=await exportOperation('list-root',async()=>(await this.request('files/root',{fields:'id,mimeType,trashed'})).json());
  if(!validId(root.id)||root.mimeType!==FOLDER||root.trashed)throw Error('Dedicated Drive root unavailable');
  if(this.expectedRoot&&root.id!==this.expectedRoot)throw Error('Export authorization points to a different Drive');
  const folders=async(id,query,operation)=>(await exportOperation(operation,()=>this.children(id,"mimeType = '"+FOLDER+"' and ("+query+")"))).filter(f=>f.mimeType===FOLDER);
  const visible=(await folders(root.id,"name contains 'meta-'","list-meta-folders")).filter(f=>META.test(f.name));
  const byId=new Map(visible.map(f=>[f.id,f]));
  this.driveRoot=root.id;
  this.discovery={metaFolders:visible.length,explicit:{added:0,unavailable:0,outsideRoot:0,http:{}},exports:[]};
  // A known export can be directly visible even when Drive's search index has not caught up.
  // Accept it only after proving it is a Meta folder in this authorized account's root.
  for(const id of this.exportIds){
   if(byId.has(id))continue;
   let f;try{f=await this.metadata(id);}catch(e){const d=this.discovery.explicit;const code=String(e?.message||'').match(/HTTP (401|403|404|429|5[0-9]{2})/)?.[1]||'other';d.unavailable++;d.http[code]=(d.http[code]||0)+1;continue;}
   if(f.id!==id||f.trashed||f.mimeType!==FOLDER||!META.test(f.name)||f.parents?.length!==1||f.parents[0]!==root.id){this.discovery.explicit.outsideRoot++;continue;}
   byId.set(id,f);this.discovery.explicit.added++;
  }
  const roots=[...byId.values()].sort((a,b)=>String(b.createdTime||'').localeCompare(String(a.createdTime||''))||b.name.localeCompare(a.name));
  for(const meta of roots){
   const check={accountFolders:0,activityFolders:0,savedFolders:0,posts:0,collections:0,missingIntegrityMetadata:0};
   this.discovery.exports.push(check);
   const matches=(await folders(meta.id,"name contains 'instagram-"+this.account+"-'","list-account-folders")).filter(f=>f.name?.toLowerCase().startsWith('instagram-'+this.account+'-'));
   const accounts=[...new Map(matches.map(f=>[f.id,f])).values()].sort((a,b)=>String(b.createdTime||'').localeCompare(String(a.createdTime||''))||b.id.localeCompare(a.id));
   check.accountFolders=accounts.length;if(!accounts.length)continue;
   // Single-snapshot callers retain their existing strict behavior. Cumulative
   // sync can safely process every matching account subtree independently.
   if(!this.allExports&&accounts.length!==1)throw Error('Ambiguous Instagram account export');
   for(const account of accounts){
   this.folderId=meta.id;this.folders.set(meta.id,meta);this.folders.set(account.id,account);
   const activity=(await folders(account.id,"name = 'your_instagram_activity'","list-activity-folders")).filter(f=>f.name==='your_instagram_activity');
   check.activityFolders+=activity.length;if(activity.length!==1){if(this.allExports)continue;return [];}
   this.folders.set(activity[0].id,activity[0]);
   const saved=(await folders(activity[0].id,"name = 'saved'","list-saved-folders")).filter(f=>f.name==='saved');
   check.savedFolders+=saved.length;if(saved.length!==1){if(this.allExports)continue;return [];}
   this.folders.set(saved[0].id,saved[0]);
   const members=await exportOperation('list-saved-files',()=>this.children(saved[0].id,"name = 'saved_posts.json' or name = 'saved_collections.json'"));
   const files=members.filter(f=>['saved_posts.json','saved_collections.json'].includes(f.name)&&!f.mimeType?.startsWith('application/vnd.google-apps.')&&/^\d+$/.test(f.size||'')&&Number.isSafeInteger(Number(f.size))&&f.version&&/^[a-f0-9]{32}$/i.test(f.md5Checksum||''));
   const posts=members.filter(f=>f.name==='saved_posts.json').length,collections=members.filter(f=>f.name==='saved_collections.json').length;
   check.posts+=posts;check.collections+=collections;
   check.missingIntegrityMetadata+=posts+collections-files.length;
   for(const f of files){this.listed.set(f.id,f);this.exportRoots.set(f.id,meta.id);}
   if(!this.allExports)return files;
   }
  }
  return [...this.listed.values()];
 }
 async download(file){
  const root=this.exportRoots.get(file?.id);if(!root)throw Error('Export must be listed first');
  const meta=await this.metadata(root);if(meta.id!==root||meta.trashed||meta.mimeType!==FOLDER||!META.test(meta.name)||meta.parents?.length!==1||meta.parents[0]!==this.driveRoot)throw Error('Meta export moved outside dedicated Drive root');
  // Downloads are intentionally sequential; the inherited reader validates each file against its own export root.
  this.folderId=root;return super.download(file);
 }
}

export const ownerExportIds=(env=process.env)=>(env.SIDEBLOOM_DRIVE_EXPORT_IDS||'').split(',').map(x=>x.trim()).filter(Boolean);
