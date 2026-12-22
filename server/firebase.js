import {createPublicKey,verify as verifySignature} from 'node:crypto';
import {firebaseConfig} from '../assets/firebase-config.js';
import {ApiError} from './errors.js';
let admin;
// Billing needs App credentials and Firestore only. Loading the unused Admin
// Auth package also loads a CommonJS/ESM dependency that fails on Vercel Node 22.
const firebase=()=>admin??=Promise.all([import('firebase-admin/app'),import('firebase-admin/firestore')]).then(([app,store])=>({...app,...store}));
const app=(sdk,name,options)=>sdk.getApps().find(a=>a.name===name)||sdk.initializeApp({projectId:firebaseConfig.projectId,...options},name);

// Verify a Firebase ID token with Google's public certificates. This uses only
// the Node.js crypto module, so it works even if the admin package fails to load.
const CERT_URL='https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certCache={keys:null,expires:0};
async function publicKeys(){
 const now=Date.now();
 if(certCache.keys&&certCache.expires>now)return certCache.keys;
 let response;
 try{response=await fetch(CERT_URL,{signal:AbortSignal.timeout(8000),cache:'no-store'});}catch(error){throw Object.assign(new Error('Certificate request failed: '+error.message),{authUnavailable:true});}
 if(!response.ok)throw Object.assign(new Error('Certificate request returned '+response.status),{authUnavailable:true});
 const keys=await response.json(),maxAge=Number((response.headers.get('cache-control')||'').match(/max-age=(\d+)/)?.[1]||3600);
 certCache={keys,expires:now+maxAge*1000};
 return keys;
}
function badToken(reason){return Object.assign(new Error(reason),{code:'invalid-token'});}
async function verifyFirebaseIdToken(token){
 const parts=token.split('.');
 if(parts.length!==3)throw badToken('malformed-token');
 let header,claims;
 try{header=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));claims=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));}catch{throw badToken('malformed-token');}
 if(header.alg!=='RS256'||typeof header.kid!=='string')throw badToken('unsupported-token');
 const keys=await publicKeys(),cert=keys[header.kid];
 if(!cert)throw badToken('unknown-key');
 let valid=false;
 try{valid=verifySignature('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),createPublicKey(cert),Buffer.from(parts[2],'base64url'));}catch{throw badToken('bad-signature');}
 if(!valid)throw badToken('bad-signature');
 const now=Math.floor(Date.now()/1000),aud=firebaseConfig.projectId,iss='https://securetoken.google.com/'+aud;
 if(claims.aud!==aud||claims.iss!==iss||typeof claims.sub!=='string'||!claims.sub||claims.sub.length>128)throw badToken('bad-claims');
 if(typeof claims.exp!=='number'||claims.exp<=now)throw badToken('expired');
 if(typeof claims.iat!=='number'||claims.iat>now+60)throw badToken('bad-issued-at');
 if(typeof claims.auth_time==='number'&&claims.auth_time>now+60)throw badToken('bad-auth-time');
 return {uid:claims.sub,email:claims.email,email_verified:claims.email_verified===true,firebase:{sign_in_provider:claims.firebase?.sign_in_provider}};
}
export async function identity(req,{anonymous=false,optional=false}={}){
 const match=String(req.headers?.authorization||'').match(/^Bearer ([A-Za-z0-9._-]{20,20000})$/);
 if(!match){if(optional)return null;throw new ApiError(401,'Sign in with Google to continue.','sign-in-required');}
 let user;
 try{user=await verifyFirebaseIdToken(match[1]);}catch(error){console.error('Friprep token check:',error?.code||error?.name||'verify-failed',error?.message||'');if(error?.authUnavailable)throw new ApiError(503,'Sign-in could not be checked. Please try again in a moment.','auth-unavailable');throw new ApiError(401,'Your sign-in expired. Please sign in again.','invalid-token');}
 Object.defineProperty(user,'_idToken',{value:match[1],enumerable:false});
 const provider=user.firebase?.sign_in_provider;
 if(anonymous&&provider==='anonymous')return user;
 if(provider!=='google.com'||user.email_verified!==true)throw new ApiError(403,'Use a verified Google account.','google-required');
 return user;
}
async function credential(sdk){
 if(process.env.FIREBASE_SERVICE_ACCOUNT_JSON){let value;try{value=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);}catch{throw new ApiError(503,'Server access needs configuration.','firebase-admin-not-configured');}if(value.project_id!==firebaseConfig.projectId)throw new ApiError(503,'Server access needs configuration.','firebase-project-mismatch');return sdk.cert(value);}
 if(process.env.GCP_WORKLOAD_IDENTITY_POOL_ID&&process.env.GCP_SERVICE_ACCOUNT_EMAIL){
  return (async()=>{const [{ExternalAccountClient},{getVercelOidcToken}]=await Promise.all([import('google-auth-library'),import('@vercel/oidc')]);
  const client=ExternalAccountClient.fromJSON({type:'external_account',audience:`//iam.googleapis.com/projects/${firebaseConfig.messagingSenderId}/locations/global/workloadIdentityPools/${process.env.GCP_WORKLOAD_IDENTITY_POOL_ID}/providers/${process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID||'vercel'}`,subject_token_type:'urn:ietf:params:oauth:token-type:jwt',token_url:'https://sts.googleapis.com/v1/token',service_account_impersonation_url:`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${process.env.GCP_SERVICE_ACCOUNT_EMAIL}:generateAccessToken`,subject_token_supplier:{getSubjectToken:()=>getVercelOidcToken()}});
  client.scopes=['https://www.googleapis.com/auth/datastore'];
  return {getAccessToken:async()=>{const token=await client.getAccessToken();if(!token.token)throw Error('Workload authentication failed');return {access_token:token.token,expires_in:Math.max(1,Math.floor(((client.credentials.expiry_date||Date.now()+300000)-Date.now())/1000))};}};})();
 }
 if(process.env.GOOGLE_APPLICATION_CREDENTIALS||process.env.FIRESTORE_EMULATOR_HOST)return sdk.applicationDefault();
 throw new ApiError(503,'Membership setup is not complete yet.','firebase-admin-not-configured');
}
export async function database(){const sdk=await firebase(),existing=sdk.getApps().find(a=>a.name==='friprep-server-data');return sdk.getFirestore(existing||app(sdk,'friprep-server-data',{credential:await credential(sdk)}));}

// Read a caller's own records under the deployed Firestore rules. This does not
// require a service-account key or give the caller server write privileges.
export async function readUserDocument(user,path){
 if(!user?._idToken)throw new ApiError(401,'Sign in again to check account access.','invalid-token');
 const route=path.split('/').map(encodeURIComponent).join('/');
 const response=await fetch(`https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/${route}`,{headers:{Authorization:'Bearer '+user._idToken},signal:AbortSignal.timeout(10000),cache:'no-store'});
 if(response.status===404)return null;
 if(!response.ok)throw new ApiError(response.status===403?403:503,'These account records are unavailable.','account-record-unavailable');
 const value=(await response.json()).fields||{};
 function decode(v){if('stringValue'in v)return v.stringValue;if('booleanValue'in v)return v.booleanValue;if('integerValue'in v)return Number(v.integerValue);if('doubleValue'in v)return v.doubleValue;if('nullValue'in v)return null;if('timestampValue'in v)return {toMillis:()=>Date.parse(v.timestampValue)};if('arrayValue'in v)return (v.arrayValue.values||[]).map(decode);return Object.fromEntries(Object.entries(v.mapValue?.fields||{}).map(([k,val])=>[k,decode(val)]));}
 return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,decode(v)]));
}
