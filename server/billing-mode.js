// Keep Stripe sandbox purchases separate from real paid access when keys change.
export function stripeLivemode(env=process.env){
 const mode=env.STRIPE_SECRET_KEY?.trim().match(/^[sr]k_(test|live)_/)?.[1];
 return mode?mode==='live':null;
}
export const billingModeMatches=(billing,mode)=>typeof mode==='boolean'&&billing?.livemode===mode;
