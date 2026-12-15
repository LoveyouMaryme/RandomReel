const {withAndroidManifest,withDangerousMod}=require('@expo/config-plugins');
const fs=require('node:fs'),path=require('node:path');
module.exports=function withQuickSave(config){
 config=withAndroidManifest(config,c=>{
  const app=c.modResults.manifest.application[0];app.activity=app.activity||[];
  const name='.QuickSaveActivity';
  app.activity=app.activity.filter(a=>a.$['android:name']!==name);
  app.activity.push({$:{'android:name':name,'android:exported':'true','android:label':'SideBloom','android:icon':'@mipmap/ic_launcher','android:theme':'@android:style/Theme.NoDisplay','android:noHistory':'true','android:excludeFromRecents':'true','android:taskAffinity':''},'intent-filter':[{action:[{$:{'android:name':'android.intent.action.SEND'}}],category:[{$:{'android:name':'android.intent.category.DEFAULT'}}],data:[{$:{'android:mimeType':'text/plain'}}]}]});
  return c;
 });
 return withDangerousMod(config,['android',async c=>{
  const pkg=c.android.package,dir=path.join(c.modRequest.platformProjectRoot,'app','src','main','java',...pkg.split('.'));
  fs.mkdirSync(dir,{recursive:true});
  const source=fs.readFileSync(path.join(__dirname,'QuickSaveActivity.java'),'utf8').replace('package com.randomreel.app;','package '+pkg+';');
  fs.writeFileSync(path.join(dir,'QuickSaveActivity.java'),source);
  return c;
 }]);
};
