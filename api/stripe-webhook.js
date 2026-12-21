import {stripeClient} from '../server/stripe.js';
import {billingService} from '../server/billing-service.js';
import {database} from '../server/firebase.js';
import {ApiError,sendError,requestOrigin} from '../server/errors.js';
import {stripeLivemode} from '../server/billing-mode.js';
export const config={api:{bodyParser:false}};
export async function rawBody(req){const chunks=[];let size=0;for await(const chunk of req){const value=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);size+=value.length;if(size>1048576)throw new ApiError(413,'Webhook payload is too large.');chunks.push(value);}return Buffer.concat(chunks);}
export function createWebhookHandler({getStripe=stripeClient,getDb=database,serviceFor=billingService,secret=()=>process.env.STRIPE_WEBHOOK_SECRET,origin=requestOrigin,price=()=>process.env.STRIPE_PRICE_ID}={}){return async function handler(req,res){
 res.setHeader('Cache-Control','no-store');if(req.method!=='POST')return res.status(405).json({error:'Use POST.'});
 try{
  if(!secret())throw new ApiError(503,'The webhook is not configured.','webhook-not-configured');
  const stripe=getStripe(),body=await rawBody(req);let event;try{event=stripe.webhooks.constructEvent(body,req.headers['stripe-signature'],secret());}catch{throw new ApiError(400,'Invalid Stripe signature.','invalid-signature');}
  await serviceFor({stripe,db:await getDb(),priceId:price(),origin:origin(),livemode:stripeLivemode()}).webhook(event);
  return res.status(200).json({received:true});
 }catch(error){return sendError(res,error);}
};}
export default createWebhookHandler();
