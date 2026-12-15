package com.randomreel.app;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import android.util.Base64;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class IntakeJobs {
 static final String ENDPOINT="https://sidebloom-intake-twsh.onrender.com";
 static final int JOB_ID=48251;
 private static final String ALIAS="sidebloom-intake-beta-v2", PREFS="sidebloom-intake-encrypted";
 static boolean valid(String code){return code!=null&&code.matches("[A-Za-z0-9_-]{1,64}");}
 static File receipt(Context c,String code){return new File(new File(c.getFilesDir(),"sidebloom-intake"),code+".json");}
 static File result(Context c,String code){return new File(new File(c.getFilesDir(),"sidebloom-intake-results"),code+".json");}
 static File queue(Context c){return new File(c.getFilesDir(),"sidebloom-intake-jobs");}
 static File marker(Context c,String code){return new File(queue(c),code+".job");}
 static File[] jobs(Context c){File[] f=queue(c).listFiles((dir,name)->name.matches("[A-Za-z0-9_-]{1,64}\\.job"));return f==null?new File[0]:f;}
 private static SecretKey key(boolean create)throws Exception{
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);SecretKey k=(SecretKey)ks.getKey(ALIAS,null);if(k!=null||!create)return k;
  KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
  gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());return gen.generateKey();
 }
 static synchronized void setToken(Context c,String token)throws Exception{
  if(token==null||!token.matches("[a-f0-9]{64}\\.[a-f0-9]{64}"))throw new IOException("Invalid beta credential");
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key(true));
  String value=Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(cipher.doFinal(token.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
  if(!c.getSharedPreferences(PREFS,Context.MODE_PRIVATE).edit().putString("credential",value).commit())throw new IOException("Credential storage failed");schedule(c);
 }
 static synchronized String token(Context c){
  try{String value=c.getSharedPreferences(PREFS,Context.MODE_PRIVATE).getString("credential",null);if(value==null)return null;String[] p=value.split(":");SecretKey k=key(false);if(k==null||p.length!=2)return null;
   Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,k,new GCMParameterSpec(128,Base64.decode(p[0],Base64.NO_WRAP)));return new String(cipher.doFinal(Base64.decode(p[1],Base64.NO_WRAP)),StandardCharsets.UTF_8);
  }catch(Exception e){return null;}
 }
 static synchronized void clearToken(Context c){c.getSharedPreferences(PREFS,Context.MODE_PRIVATE).edit().remove("credential").commit();JobScheduler j=c.getSystemService(JobScheduler.class);if(j!=null)j.cancel(JOB_ID);}
 static String read(File f,int max)throws IOException{try(InputStream in=new FileInputStream(f)){return read(in,max);}}
 static String read(InputStream in,int max)throws IOException{ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(out.size()+n>max)throw new IOException("Payload too large");out.write(buf,0,n);}return out.toString("UTF-8");}
 static void atomic(File f,String value)throws IOException{File parent=f.getParentFile();if(!parent.isDirectory()&&!parent.mkdirs())throw new IOException("Storage unavailable");AtomicFile a=new AtomicFile(f);FileOutputStream out=null;try{out=a.startWrite();out.write(value.getBytes(StandardCharsets.UTF_8));a.finishWrite(out);out=null;}finally{if(out!=null)a.failWrite(out);}}
 static synchronized void enqueue(Context c,String code)throws IOException{if(!valid(code)||token(c)==null||!receipt(c,code).isFile()||result(c,code).isFile())return;File f=marker(c,code);if(!f.isFile())atomic(f,UUID.randomUUID().toString());schedule(c);}
 static synchronized void cancel(Context c,String code){if(valid(code))marker(c,code).delete();}
 static synchronized void schedule(Context c){if(jobs(c).length==0||token(c)==null)return;JobScheduler j=c.getSystemService(JobScheduler.class);if(j==null||j.getPendingJob(JOB_ID)!=null)return;JobInfo info=new JobInfo.Builder(JOB_ID,new ComponentName(c,IntakeJobService.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setBackoffCriteria(30000,JobInfo.BACKOFF_POLICY_EXPONENTIAL).build();j.schedule(info);}
 static synchronized boolean complete(Context c,String code,String mark,String original,String output)throws IOException{File f=marker(c,code),receipt=receipt(c,code);if(!f.isFile()||!receipt.isFile()||!mark.equals(read(f,128))||!original.equals(read(receipt,20000)))return false;atomic(result(c,code),output);f.delete();return true;}
}
