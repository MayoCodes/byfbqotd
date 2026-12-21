import Stripe from 'stripe';
import {ApiError} from './errors.js';
let instance;
export function stripeClient(){const key=process.env.STRIPE_SECRET_KEY;if(!key)throw new ApiError(503,'Payments are not open yet. Please try again soon.','stripe-not-configured');return instance??=new Stripe(key,{maxNetworkRetries:2,timeout:12000});}
export function billingMissing(){const missing=[];if(!process.env.STRIPE_SECRET_KEY)missing.push('STRIPE_SECRET_KEY');if(!process.env.STRIPE_PRICE_ID)missing.push('STRIPE_PRICE_ID');if(!(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||process.env.GCP_WORKLOAD_IDENTITY_POOL_ID||process.env.GOOGLE_APPLICATION_CREDENTIALS||process.env.FIRESTORE_EMULATOR_HOST))missing.push('FIREBASE_SERVICE_ACCOUNT_JSON');return missing;}
export function billingReady(){return billingMissing().length===0;}
