import {firebaseConfig} from '../assets/firebase-config.js';
import {TEACHER_EMAIL} from '../assets/account-model.js';
import {tierFor} from '../assets/membership-model.js';
import {readUserDocument} from './firebase.js';
import {ApiError} from './errors.js';
import {billingModeMatches,stripeLivemode} from './billing-mode.js';
let cached;
export async function membershipConfig(){
 if(cached&&cached.until>Date.now())return cached.value;
 const url=`https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/friprepAppConfig/membership`;
 const response=await fetch(url,{signal:AbortSignal.timeout(8000)});
 if(response.status===404){const value={enabled:true};cached={until:Date.now()+10000,value};return value;}
 if(!response.ok)throw new ApiError(503,'Account access could not be checked. Try again.','access-unavailable');
 const value={enabled:(await response.json()).fields?.enabled?.booleanValue!==false};cached={until:Date.now()+10000,value};return value;
}
export const teacher=user=>user?.email_verified===true&&user.firebase?.sign_in_provider==='google.com'&&user.email?.toLowerCase()===TEACHER_EMAIL;
export async function accountAccess(user,config){
 const settings=config||await membershipConfig();if(teacher(user))return {tier:'teacher',enabled:settings.enabled};
 if(!user)return {tier:settings.enabled?'none':'open',enabled:settings.enabled};
 if(!settings.enabled)return {tier:'open',enabled:false};
 const [bill,beta]=await Promise.all([readUserDocument(user,'friprepBilling/'+user.uid),readUserDocument(user,'friprepBetaClaims/'+user.uid)]);
 const billing=billingModeMatches(bill,stripeLivemode())?bill:{},claim=beta||{};
 return {tier:tierFor({billing,beta:claim,enabled:true}),enabled:true,billing:{status:billing.status||'inactive',active:billing.active===true,accessUntilMs:billing.accessUntilMs||0,cancelAtPeriodEnd:!!billing.cancelAtPeriodEnd}};
}
export async function requireStudentAccess(user,config){const access=await accountAccess(user,config);if(access.tier==='none')throw new ApiError(402,'Choose a plan to continue.','membership-required');return access;}
// The daily challenge stays open to every signed-in account, even before a plan is chosen.
export function requireDailyAccess(user){if(!user?.uid)throw new ApiError(401,'Sign in with Google to continue.','sign-in-required');return {tier:'member'};}
