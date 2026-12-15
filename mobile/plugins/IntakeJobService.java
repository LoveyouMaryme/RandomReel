package com.randomreel.app;
import android.app.job.JobParameters;
import android.app.job.JobService;
import android.os.Handler;
import android.os.Looper;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;
import org.json.JSONArray;

/** Best-effort OS background processing; never blocks the share activity. */
public final class IntakeJobService extends JobService {
 private AtomicBoolean cancelled;private Thread worker;private static final Object WORK_LOCK=new Object();
 @Override public boolean onStartJob(JobParameters params){
  AtomicBoolean stop=new AtomicBoolean(false);cancelled=stop;worker=new Thread(()->{boolean retry; synchronized(WORK_LOCK){retry=!stop.get()&&runPending(stop);}final boolean more=retry;new Handler(Looper.getMainLooper()).post(()->{if(!stop.get())jobFinished(params,more);});},"sidebloom-intake");worker.start();return true;
 }
 @Override public boolean onStopJob(JobParameters params){if(cancelled!=null)cancelled.set(true);if(worker!=null)worker.interrupt();return true;}
 private boolean runPending(AtomicBoolean stop){
  String token=IntakeJobs.token(this);if(token==null)return false;int count=0;
  for(File f:IntakeJobs.jobs(this)){
   if(stop.get()||count>=2)return true;String code=f.getName().substring(0,f.getName().length()-4);File receipt=IntakeJobs.receipt(this,code);
   if(!receipt.isFile()||IntakeJobs.result(this,code).isFile()){IntakeJobs.cancel(this,code);continue;}
   String mark,original;JSONObject item;
   try{mark=IntakeJobs.read(f,128);original=IntakeJobs.read(receipt,20000);item=new JSONObject(original);}catch(Exception e){IntakeJobs.cancel(this,code);continue;}
   String url="https://www.instagram.com/reel/"+code+"/";if(!url.equals(item.optString("url"))){IntakeJobs.cancel(this,code);continue;}
   try{Response health=request("/health",null,null,100000);if(health.status!=200||!"sidebloom-intake".equals(new JSONObject(health.body).optString("service")))return true;}catch(Exception e){return true;}
   if(stop.get()||!f.isFile()||!receipt.isFile())return true;
   String output;
   try{
    JSONObject body=new JSONObject().put("url",url).put("text",item.optString("text","")).put("taxonomy",new JSONArray());Response response=request("/classify",token,body.toString(),130000);
    JSONObject data;try{data=new JSONObject(response.body);}catch(Exception e){data=new JSONObject();}
    if(response.status==429&&"busy".equals(data.optString("code")))return true;
    if(response.status==200&&url.equals(data.optString("url"))&&("classified".equals(data.optString("status"))||"needs_context".equals(data.optString("status"))))output=data.toString();
    else if(response.status==401)output=error(url,"Your beta invitation is no longer active. Rejoin the beta.",true);
    else if(response.status==429)output=error(url,"Daily adventure import limit reached. Try again later.",false);
    else output=error(url,"Adventure processing is unavailable. Try again later.",false);
   }catch(Exception e){output=error(url,"Adventure processing was interrupted. Try again later.",false);}
   if(stop.get())return true;
   try{IntakeJobs.complete(this,code,mark,original,output);}catch(Exception e){return true;}
   count++;
  }
  return IntakeJobs.jobs(this).length>0;
 }
 private static String error(String url,String reason,boolean auth){try{return new JSONObject().put("status","error").put("url",url).put("reason",reason).put("authRequired",auth).toString();}catch(Exception e){return "{}";}}
 private static final class Response{final int status;final String body;Response(int status,String body){this.status=status;this.body=body;}}
 private static Response request(String path,String token,String body,int timeout)throws Exception{
  HttpURLConnection conn=(HttpURLConnection)new URL(IntakeJobs.ENDPOINT+path).openConnection();
  try{conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(15000);conn.setReadTimeout(timeout);conn.setRequestProperty("Accept","application/json");
   if(token!=null)conn.setRequestProperty("Authorization","Bearer "+token);
   if(body!=null){conn.setRequestMethod("POST");conn.setDoOutput(true);conn.setRequestProperty("Content-Type","application/json");byte[] bytes=body.getBytes(StandardCharsets.UTF_8);conn.setFixedLengthStreamingMode(bytes.length);try(OutputStream out=conn.getOutputStream()){out.write(bytes);}}
   int status=conn.getResponseCode();InputStream in=status<400?conn.getInputStream():conn.getErrorStream();String text="";if(in!=null)try(InputStream stream=in){text=IntakeJobs.read(stream,256000);}return new Response(status,text);
  }finally{conn.disconnect();}
 }
}
