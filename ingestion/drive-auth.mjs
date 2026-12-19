import {GoogleAuth,OAuth2Client} from 'google-auth-library';
// A dedicated non-delegated service account, not the owner's personal OAuth grant.
export function driveTokenProvider(env=process.env,{oauthFactory=(id,secret)=>new OAuth2Client(id,secret)}={}){
 if(env.SIDEBLOOM_DRIVE_OAUTH_JSON){
  if(env.SIDEBLOOM_DRIVE_SERVICE_ACCOUNT_JSON)throw Error('Choose only one Drive credential type');
  let c;try{c=JSON.parse(env.SIDEBLOOM_DRIVE_OAUTH_JSON)}catch{throw Error('Invalid Drive OAuth JSON')}
  if(!c||!['client_id','client_secret','refresh_token'].every(k=>typeof c[k]==='string'&&c[k].trim()))throw Error('Expected OAuth client ID, secret and refresh token');
  const client=oauthFactory(c.client_id,c.client_secret);client.setCredentials({refresh_token:c.refresh_token});
  return async()=>{try{const {token}=await client.getAccessToken();if(!token)throw Error();return token}catch{throw Error('Google Drive OAuth authorization failed; check expiry or reauthorize')}};
 }
 let credentials;
 if(env.SIDEBLOOM_DRIVE_SERVICE_ACCOUNT_JSON){try{credentials=JSON.parse(env.SIDEBLOOM_DRIVE_SERVICE_ACCOUNT_JSON)}catch{throw Error('Invalid service-account JSON')}}
 else throw Error('Set SIDEBLOOM_DRIVE_SERVICE_ACCOUNT_JSON securely');
 if(credentials?.type!=='service_account'||!credentials.client_email||!credentials.private_key)throw Error('Expected dedicated service-account credentials');
 const auth=new GoogleAuth({credentials:{client_email:credentials.client_email,private_key:credentials.private_key},scopes:['https://www.googleapis.com/auth/drive.readonly']});
 let client;
 return async()=>{try{client??=await auth.getClient();const {token}=await client.getAccessToken();if(!token)throw Error();return token}catch{throw Error('Google service-account authentication failed; check configuration')}};
}

// Keep the existing backup credential and its app-owned storage untouched.
export function exportDriveTokenProvider(env=process.env,options){
 const credentials=env.SIDEBLOOM_EXPORT_DRIVE_OAUTH_JSON;
 if(!credentials)return driveTokenProvider(env,options);
 return driveTokenProvider({SIDEBLOOM_DRIVE_OAUTH_JSON:credentials},options);
}
