const {test}=require('node:test'),assert=require('node:assert/strict');
async function fixture(){
 const {billingService}=await import('../server/billing-service.js');
 const records=new Map(),sessions=new Map();
 const doc=path=>({path,get:async()=>({data:()=>structuredClone(records.get(path))}),set:async(value,{merge}={})=>records.set(path,merge?{...records.get(path),...structuredClone(value)}:structuredClone(value))});
 let transaction=Promise.resolve();
 const db={doc,runTransaction(fn){const pending=transaction.then(()=>fn({get:ref=>ref.get(),set:(ref,value,options)=>ref.set(value,options)}));transaction=pending.catch(()=>{});return pending;}};
 const user={uid:'student',email:'student@example.com'},calls={customers:0,checkouts:[],portals:[]};
 let subscriptions=[];
 const price={id:'price_full',active:true,type:'recurring',currency:'usd',unit_amount:899,recurring:{interval:'month',interval_count:1,usage_type:'licensed'}};
 const stripe={
  prices:{retrieve:async()=>price},
  customers:{create:async()=>{calls.customers++;return {id:'cus_student'};},retrieve:async()=>({id:'cus_student',metadata:{firebaseUid:user.uid}})},
  subscriptions:{list:async({status})=>({data:subscriptions.filter(s=>status==='all'||s.status===status)})},
  checkout:{sessions:{retrieve:async id=>sessions.get(id),create:async(params,options)=>{calls.checkouts.push({params,options});const value={id:'cs_test_fixture12345',url:'https://checkout.stripe.com/fixture',status:'open',expires_at:5000,...params};sessions.set(value.id,value);return value;}}},
  billingPortal:{sessions:{create:async params=>{calls.portals.push(params);return {url:'https://billing.stripe.com/fixture'};}}}
 };
 const service=billingService({stripe,db,priceId:price.id,origin:'https://www.friprep.com',now:()=>1000000});
 const subscription=(patch={})=>({id:'sub_student',status:'active',items:{data:[{price,current_period_end:2000}]},latest_invoice:{status:'paid'},...patch});
 return {service,records,sessions,user,calls,price,subscription,setSubscriptions:value=>{subscriptions=value;}};
}
test('checkout validates the monthly price, binds the student and reuses an open session',async()=>{
 const f=await fixture(),first=await f.service.checkout(f.user),second=await f.service.checkout(f.user);
 assert.equal(first.url,second.url);assert.equal(f.calls.customers,1);assert.equal(f.calls.checkouts.length,1);
 const {params,options}=f.calls.checkouts[0];assert.equal(params.mode,'subscription');assert.equal('allowed_payment_method_types' in params,false);assert.equal('payment_method_types' in params,false);assert.equal('managed_payments' in params,false);assert.equal(params.client_reference_id,f.user.uid);assert.equal(params.customer,'cus_student');assert.deepEqual(params.line_items,[{price:'price_full',quantity:1}]);assert.equal(params.success_url,'https://www.friprep.com/billing?session_id={CHECKOUT_SESSION_ID}');assert.ok(options.idempotencyKey);
});
test('an incorrect price never creates a customer or checkout',async()=>{
 const f=await fixture();f.price.unit_amount=1199;await assert.rejects(()=>f.service.checkout(f.user),{code:'invalid-membership-price'});assert.equal(f.calls.customers,0);assert.equal(f.calls.checkouts.length,0);
});
test('an active subscription blocks duplicate checkout and a checkout lease blocks concurrent creation',async()=>{
 const f=await fixture();f.records.set('friprepBilling/student',{customerId:'cus_student',livemode:false});f.setSubscriptions([f.subscription()]);await assert.rejects(()=>f.service.checkout(f.user),{code:'already-subscribed'});assert.equal(f.calls.checkouts.length,0);
 f.setSubscriptions([]);f.records.set('friprepBilling/student',{customerId:'cus_student',livemode:false,checkoutLockUntilMs:1100000});await assert.rejects(()=>f.service.checkout(f.user),{code:'checkout-in-progress'});assert.equal(f.calls.checkouts.length,0);
});
test('payment confirmation requires the same student, same customer and a completed paid session',async()=>{
 const f=await fixture();await f.service.checkout(f.user);const session=f.sessions.get('cs_test_fixture12345');
 await assert.rejects(()=>f.service.confirm(f.user,session.id),{code:'payment-pending'});
 session.status='complete';session.payment_status='paid';f.setSubscriptions([f.subscription()]);
 await assert.rejects(()=>f.service.confirm({uid:'other'},session.id),{code:'session-owner-mismatch'});
 const access=await f.service.confirm(f.user,session.id);assert.equal(access.active,true);assert.equal(f.records.get('friprepBilling/student').active,true);
});
test('webhook replays use current Stripe state for renewals, cancellation and failed payment',async()=>{
 const f=await fixture();f.records.set('friprepBilling/student',{customerId:'cus_student',livemode:false});
 const event={type:'invoice.paid',data:{object:{customer:'cus_student'}}};
 f.setSubscriptions([f.subscription({cancel_at_period_end:true})]);await f.service.webhook(event);assert.equal(f.records.get('friprepBilling/student').active,true);assert.equal(f.records.get('friprepBilling/student').cancelAtPeriodEnd,true);
 f.setSubscriptions([f.subscription({status:'canceled'})]);await f.service.webhook(event);assert.equal(f.records.get('friprepBilling/student').active,false);
 f.setSubscriptions([f.subscription({latest_invoice:{status:'open'}})]);await f.service.webhook(event);assert.equal(f.records.get('friprepBilling/student').active,false);
});
test('billing portal is scoped to the signed-in student’s stored customer',async()=>{
 const f=await fixture();await assert.rejects(()=>f.service.portal(f.user),{code:'no-billing-account'});f.records.set('friprepBilling/student',{customerId:'cus_student',livemode:false});await f.service.portal(f.user);assert.equal(f.calls.portals[0].customer,'cus_student');assert.equal(f.calls.portals[0].return_url,'https://www.friprep.com/billing');
});

test('switching Stripe modes creates a new customer and discards the sandbox checkout',async()=>{
 const f=await fixture();f.records.set('friprepBilling/student',{customerId:'cus_test',livemode:true,active:true,checkoutSessionId:'cs_wrong_mode',accessUntilMs:9000000});
 await f.service.checkout(f.user);assert.equal(f.calls.customers,1);assert.equal(f.calls.checkouts.length,1);assert.equal(f.records.get('friprepBilling/student').customerId,'cus_student');assert.equal(f.records.get('friprepBilling/student').livemode,false);assert.equal(f.records.get('friprepBilling/student').active,false);
});
