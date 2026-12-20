import Stripe from 'stripe';
import {ApiError} from './errors.js';
let instance;
export function stripeClient(){const key=process.env.STRIPE_SECRET_KEY;if(!key)throw new ApiError(503,'Full membership checkout is not ready yet. You can use a beta code.','stripe-not-configured');return instance??=new Stripe(key,{maxNetworkRetries:2,timeout:12000});}
export function billingReady(){return !!process.env.STRIPE_SECRET_KEY&&!!process.env.STRIPE_PRICE_ID&&!!(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||process.env.GCP_WORKLOAD_IDENTITY_POOL_ID||process.env.GOOGLE_APPLICATION_CREDENTIALS||process.env.FIRESTORE_EMULATOR_HOST);}
