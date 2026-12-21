import {identity,database} from '../server/firebase.js';
import {membershipConfig,accountAccess,teacher} from '../server/access.js';
import {billingService} from '../server/billing-service.js';
import {stripeClient,billingReady,billingMissing,requireCheckoutReady} from '../server/stripe.js';
import {ApiError,sendError,assertSameOrigin,requestOrigin,requirePost} from '../server/errors.js';
import {MEMBERSHIP} from '../assets/membership-model.js';
import {stripeLivemode} from '../server/billing-mode.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 try{
  const action=new URL(req.url,'http://local').searchParams.get('action')||'status',config=await membershipConfig();
  if(action==='config'){if(req.method!=='GET')throw new ApiError(405,'Use GET.');return res.status(200).json({...config,...MEMBERSHIP,checkoutReady:billingReady(),checkoutMissing:billingMissing()});}
  const user=await identity(req);
  if(action==='status'){if(req.method!=='GET')throw new ApiError(405,'Use GET.');return res.status(200).json({...await accountAccess(user,config),checkoutReady:billingReady()});}
  requirePost(req);assertSameOrigin(req);
  if(teacher(user))throw new ApiError(400,'Your teacher account already has unrestricted access.','teacher-access');
  if(action==='checkout')requireCheckoutReady();
  const service=billingService({stripe:stripeClient(),db:await database(),priceId:process.env.STRIPE_PRICE_ID,origin:requestOrigin(),livemode:stripeLivemode()});
  if(action==='checkout'){
   if(!config.enabled&&!/^([sr]k)_test_/.test(process.env.STRIPE_SECRET_KEY))throw new ApiError(503,'Membership payments are not open yet.','membership-not-enabled');
   return res.status(200).json(await service.checkout(user));
  }
  if(action==='portal')return res.status(200).json(await service.portal(user));
  if(action==='confirm'){const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};await service.confirm(user,body.sessionId);return res.status(200).json(await accountAccess(user,config));}
  throw new ApiError(404,'Billing action not found.');
 }catch(error){return sendError(res,error);}
}
