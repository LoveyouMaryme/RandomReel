import {GoogleAuth} from 'google-auth-library';
// A dedicated non-delegated service account, not the owner's personal OAuth grant.
export function driveTokenProvider(env=process.env){
 let credentials;
 if(env.SIDEBLOOM_DRIVE_SERVICE_ACCOUNT_JSON){try{credentials=JSON.parse(env.SIDEBLOOM_DRIVE_SERVICE_ACCOUNT_JSON)}catch{throw Error('Invalid service-account JSON')}}
 else throw Error('Set SIDEBLOOM_DRIVE_SERVICE_ACCOUNT_JSON securely');
 if(credentials?.type!=='service_account'||!credentials.client_email||!credentials.private_key)throw Error('Expected dedicated service-account credentials');
 const auth=new GoogleAuth({credentials:{client_email:credentials.client_email,private_key:credentials.private_key},scopes:['https://www.googleapis.com/auth/drive.readonly']});
 let client;
 return async()=>{try{client??=await auth.getClient();const {token}=await client.getAccessToken();if(!token)throw Error();return token}catch{throw Error('Google service-account authentication failed; check configuration')}};
}
