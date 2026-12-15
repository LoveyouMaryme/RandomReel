package com.randomreel.app;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.uimanager.ViewManager;
import java.util.Collections;
import java.util.List;
public final class IntakePackage implements ReactPackage{
 @Override public List<NativeModule> createNativeModules(ReactApplicationContext c){return Collections.singletonList(new Module(c));}
 @Override public List<ViewManager> createViewManagers(ReactApplicationContext c){return Collections.emptyList();}
 static final class Module extends ReactContextBaseJavaModule{
  private final ReactApplicationContext context;Module(ReactApplicationContext c){super(c);context=c;}
  @Override public String getName(){return "SideBloomIntake";}
  @ReactMethod public void setToken(String token,Promise p){try{IntakeJobs.setToken(context,token);p.resolve(null);}catch(Exception e){p.reject("INTAKE_STORAGE","Unable to securely activate background adventures");}}
  @ReactMethod public void clearToken(Promise p){try{IntakeJobs.clearToken(context);p.resolve(null);}catch(Exception e){p.reject("INTAKE_STORAGE","Unable to clear beta access");}}
  @ReactMethod public void enqueue(String code,Promise p){try{IntakeJobs.enqueue(context,code);p.resolve(null);}catch(Exception e){p.reject("INTAKE_QUEUE","Unable to schedule adventure");}}
  @ReactMethod public void cancel(String code,Promise p){IntakeJobs.cancel(context,code);p.resolve(null);}
 }
}
