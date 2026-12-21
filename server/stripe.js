import Stripe from 'stripe';
import {ApiError} from './errors.js';
let instance;
export function stripeClient(){const key=process.env.STRIPE_SECRET_KEY;if(!key)throw new ApiError(503,'Payments are not open yet. Please try again soon.','stripe-not-configured');return instance??=new Stripe(key,{maxNetworkRetries:2,timeout:12000});}
export function billingMissing(env=process.env){
 const missing=['STRIPE_SECRET_KEY','STRIPE_PRICE_ID','STRIPE_WEBHOOK_SECRET'].filter(key=>!env[key]?.trim());
 const admin=env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()||env.GOOGLE_APPLICATION_CREDENTIALS?.trim()||env.FIRESTORE_EMULATOR_HOST?.trim();
 if(!admin){
  if(env.GCP_WORKLOAD_IDENTITY_POOL_ID?.trim()||env.GCP_SERVICE_ACCOUNT_EMAIL?.trim()){
   for(const key of ['GCP_WORKLOAD_IDENTITY_POOL_ID','GCP_SERVICE_ACCOUNT_EMAIL'])if(!env[key]?.trim())missing.push(key);
  }else missing.push('FIREBASE_SERVICE_ACCOUNT_JSON');
 }
 return missing;
}
export function billingReady(){return billingMissing().length===0;}
export function requireCheckoutReady(){if(!billingReady())throw new ApiError(503,'Payments are not open yet. Please try again soon.','billing-not-configured');}
