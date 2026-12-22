import {randomUUID} from 'node:crypto';
import {subscriptionEntitlement,validMonthlyPrice} from '../assets/membership-model.js';
import {ApiError} from './errors.js';
const customerId=value=>typeof value==='string'?value:value?.id;
export function billingService({stripe,db,priceId,origin,livemode=false,now=()=>Date.now()}){
 const ref=uid=>db.doc('friprepBilling/'+uid);
 async function validPrice(){const p=await stripe.prices.retrieve(priceId);if(!validMonthlyPrice(p)||typeof livemode!=='boolean'||(typeof p.livemode==='boolean'&&p.livemode!==livemode))throw new ApiError(503,'The monthly membership price needs configuration.','invalid-membership-price');return p;}
 async function customer(user){
  const target=ref(user.uid),saved=(await target.get()).data();if(saved?.customerId&&saved.livemode===livemode)return saved.customerId;
  const created=await stripe.customers.create({email:user.email,metadata:{firebaseUid:user.uid,app:'friprep'}},{idempotencyKey:'friprep-customer-'+user.uid});
  return db.runTransaction(async tx=>{const current=(await tx.get(target)).data();if(current?.customerId&&current.livemode===livemode)return current.customerId;tx.set(target,{customerId:created.id,livemode,active:false,status:'inactive',accessUntilMs:0,subscriptionId:null,priceId:null,cancelAtPeriodEnd:false,checkoutSessionId:null,checkoutLockUntilMs:0,lastSyncStartedAtMs:0,updatedAtMs:now()},{merge:true});return created.id;});
 }
 async function sync(uid,cus){
  const started=now(),target=ref(uid),saved=(await target.get()).data();if(saved?.customerId!==cus||saved.livemode!==livemode)throw new ApiError(403,'This payment belongs to a different account.','customer-mismatch');
  const active=await stripe.subscriptions.list({customer:cus,status:'active',limit:100,expand:['data.latest_invoice']});
  const eligible=active.data.map(s=>({s,value:subscriptionEntitlement(s,priceId,now())})).filter(x=>x.value.active).sort((a,b)=>b.value.accessUntilMs-a.value.accessUntilMs);
  const latest=eligible[0]?.s||(await stripe.subscriptions.list({customer:cus,status:'all',limit:1,expand:['data.latest_invoice']})).data[0];
  const value=subscriptionEntitlement(latest,priceId,now());
  await db.runTransaction(async tx=>{const current=(await tx.get(target)).data();if(current?.customerId!==cus||current.livemode!==livemode)throw new ApiError(403,'This payment belongs to a different account.','customer-mismatch');if((current.lastSyncStartedAtMs||0)>started)return;tx.set(target,{...value,livemode,updatedAtMs:now(),lastSyncStartedAtMs:started},{merge:true});});
  return value;
 }
 async function checkout(user){
  await validPrice();const cus=await customer(user),access=await sync(user.uid,cus);if(access.active)throw new ApiError(409,'You already have full access. Use Manage billing to update your subscription.','already-subscribed');
  const target=ref(user.uid),saved=(await target.get()).data();
  if(saved?.checkoutSessionId){const session=await stripe.checkout.sessions.retrieve(saved.checkoutSessionId);if(session.status==='open'&&session.expires_at*1000>now())return {url:session.url};}
  const operation=randomUUID();await db.runTransaction(async tx=>{const value=(await tx.get(target)).data();if(value?.checkoutLockUntilMs>now())throw new ApiError(409,'Checkout is opening. Please try again in a moment.','checkout-in-progress');tx.set(target,{checkoutOperation:operation,checkoutLockUntilMs:now()+60000},{merge:true});});
  try{
   const session=await stripe.checkout.sessions.create({mode:'subscription',customer:cus,client_reference_id:user.uid,line_items:[{price:priceId,quantity:1}],allowed_payment_method_types:['card'],subscription_data:{metadata:{firebaseUid:user.uid,app:'friprep'}},metadata:{firebaseUid:user.uid,app:'friprep'},success_url:origin+'/billing?session_id={CHECKOUT_SESSION_ID}',cancel_url:origin+'/billing?canceled=1'},{idempotencyKey:'friprep-checkout-'+operation});
   await target.set({checkoutSessionId:session.id,checkoutLockUntilMs:0},{merge:true});return {url:session.url};
  }catch(error){await target.set({checkoutLockUntilMs:0},{merge:true});throw error;}
 }
 async function confirm(user,sessionId){
  if(!/^cs_[A-Za-z0-9_]{10,240}$/.test(sessionId||''))throw new ApiError(400,'The payment reference is invalid.','invalid-session');
  const session=await stripe.checkout.sessions.retrieve(sessionId),saved=(await ref(user.uid).get()).data();
  if(saved?.livemode!==livemode||session.client_reference_id!==user.uid||session.mode!=='subscription'||customerId(session.customer)!==saved?.customerId)throw new ApiError(403,'This payment belongs to another account.','session-owner-mismatch');
  if(session.status!=='complete'||session.payment_status!=='paid')throw new ApiError(409,'Stripe is still confirming your payment. Try again shortly.','payment-pending');
  return sync(user.uid,saved.customerId);
 }
 async function portal(user){const billing=(await ref(user.uid).get()).data();if(!billing?.customerId||billing.livemode!==livemode)throw new ApiError(404,'There is no billing account to manage yet.','no-billing-account');const session=await stripe.billingPortal.sessions.create({customer:billing.customerId,return_url:origin+'/billing',...(process.env.STRIPE_PORTAL_CONFIGURATION_ID?{configuration:process.env.STRIPE_PORTAL_CONFIGURATION_ID}:{})});return {url:session.url};}
 async function webhook(event){
  const object=event.data?.object,allowed=['checkout.session.completed','checkout.session.async_payment_succeeded','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed','invoice.paid','invoice.payment_failed','invoice.payment_action_required','customer.deleted'];
  if(!allowed.includes(event.type))return;
  const cus=event.type==='customer.deleted'?object.id:customerId(object.customer);if(!cus)return;
  const value=event.type==='customer.deleted'?object:await stripe.customers.retrieve(cus);
  const uid=value.metadata?.firebaseUid;if(!uid)return;
  const saved=(await ref(uid).get()).data();if(saved?.customerId!==cus||saved.livemode!==livemode)throw new ApiError(409,'The billing account is not linked yet.','customer-not-linked');
  if(event.type==='customer.deleted'){await ref(uid).set({active:false,status:'canceled',accessUntilMs:0,updatedAtMs:now()},{merge:true});return;}
  // Retrieve Stripe's current state instead of granting access from an old event payload.
  await sync(uid,cus);
 }
 return {checkout,confirm,portal,webhook,sync};
}
