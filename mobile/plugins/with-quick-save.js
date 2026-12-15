const {withAndroidManifest,withDangerousMod,withMainApplication}=require('@expo/config-plugins');
const fs=require('node:fs'),path=require('node:path');
module.exports=function withQuickSave(config){
 config=withAndroidManifest(config,c=>{
  const app=c.modResults.manifest.application[0];app.activity=app.activity||[];
  const name='.QuickSaveActivity';
  app.activity=app.activity.filter(a=>a.$['android:name']!==name);
  app.activity.push({$:{'android:name':name,'android:exported':'true','android:label':'SideBloom','android:icon':'@mipmap/ic_launcher','android:theme':'@android:style/Theme.NoDisplay','android:noHistory':'true','android:excludeFromRecents':'true','android:taskAffinity':''},'intent-filter':[{action:[{$:{'android:name':'android.intent.action.SEND'}}],category:[{$:{'android:name':'android.intent.category.DEFAULT'}}],data:[{$:{'android:mimeType':'text/plain'}}]}]});
  app.service=(app.service||[]).filter(s=>s.$['android:name']!=='.IntakeJobService');
  app.service.push({$:{'android:name':'.IntakeJobService','android:exported':'true','android:permission':'android.permission.BIND_JOB_SERVICE'}});
  const m=c.modResults.manifest;m['uses-permission']=m['uses-permission']||[];
  for(const permission of ['android.permission.RECEIVE_BOOT_COMPLETED','android.permission.ACCESS_NETWORK_STATE'])if(!m['uses-permission'].some(p=>p.$['android:name']===permission))m['uses-permission'].push({$:{'android:name':permission}});
  return c;
 });
 config=withMainApplication(config,c=>{
  if(!c.modResults.contents.includes('add(IntakePackage())')){
   const anchor='PackageList(this).packages.apply {';
   if(!c.modResults.contents.includes(anchor))throw Error('Cannot register SideBloom intake package');
   c.modResults.contents=c.modResults.contents.replace(anchor,anchor+'\n              add(IntakePackage())');
  }
  return c;
 });
 return withDangerousMod(config,['android',async c=>{
  const pkg=c.android.package,dir=path.join(c.modRequest.platformProjectRoot,'app','src','main','java',...pkg.split('.'));
  fs.mkdirSync(dir,{recursive:true});
  for(const name of ['QuickSaveActivity.java','IntakeJobs.java','IntakeJobService.java','IntakePackage.java']){
   const source=fs.readFileSync(path.join(__dirname,name),'utf8').replace('package com.randomreel.app;','package '+pkg+';');
   fs.writeFileSync(path.join(dir,name),source);
  }
  return c;
 }]);
};
