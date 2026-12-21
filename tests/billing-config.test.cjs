const {test}=require('node:test'),assert=require('node:assert/strict');
test('checkout setup requires the price, payment secret, webhook secret and Firebase write access',async()=>{
 const {billingMissing}=await import('../server/stripe.js');
 assert.deepEqual(billingMissing({}),['STRIPE_SECRET_KEY','STRIPE_PRICE_ID','STRIPE_WEBHOOK_SECRET','FIREBASE_SERVICE_ACCOUNT_JSON']);
 const stripe={STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_PRICE_ID:'price_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture'};
 assert.deepEqual(billingMissing({...stripe,FIREBASE_SERVICE_ACCOUNT_JSON:'{}'}),[]);
 assert.deepEqual(billingMissing({...stripe,GCP_WORKLOAD_IDENTITY_POOL_ID:'pool'}),['GCP_SERVICE_ACCOUNT_EMAIL']);
 assert.deepEqual(billingMissing({...stripe,GCP_SERVICE_ACCOUNT_EMAIL:'server@example.com'}),['GCP_WORKLOAD_IDENTITY_POOL_ID']);
 assert.deepEqual(billingMissing({...stripe,GCP_WORKLOAD_IDENTITY_POOL_ID:'pool',GCP_SERVICE_ACCOUNT_EMAIL:'server@example.com'}),[]);
 assert.deepEqual(billingMissing({...stripe,STRIPE_WEBHOOK_SECRET:'  ',FIREBASE_SERVICE_ACCOUNT_JSON:'{}'}),['STRIPE_WEBHOOK_SECRET']);
});

test('sandbox purchases do not count as live paid access and unconfigured keys grant neither',async()=>{
 const {stripeLivemode,billingModeMatches}=await import('../server/billing-mode.js');
 assert.equal(stripeLivemode({STRIPE_SECRET_KEY:'sk_live_fixture'}),true);assert.equal(stripeLivemode({STRIPE_SECRET_KEY:'rk_test_fixture'}),false);assert.equal(stripeLivemode({}),null);
 assert.equal(billingModeMatches({livemode:false},true),false);assert.equal(billingModeMatches({livemode:true},true),true);assert.equal(billingModeMatches({livemode:false},null),false);assert.equal(billingModeMatches({},true),false);
});
