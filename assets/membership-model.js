import {metadata} from './bank-model.js';
export const MEMBERSHIP={amount:899,currency:'usd',interval:'month',label:'$8.99',betaTests:[4,5,6,7,8,9],betaQuestionsPerSkill:20};
// One shared code lets any signed-in Google user claim the limited beta access.
export const SHARED_BETA_CODE='SAT2027';
export const SHARED_BETA_HASH='4a2f8b3e5675660b0c58f685fc082e4f5015e12148451695a2719850beaa9f97';
export const isSharedBetaCode=value=>String(value||'').toUpperCase().replace(/[\s-]/g,'')===SHARED_BETA_CODE;
export const betaTestAllowed=id=>MEMBERSHIP.betaTests.includes(Number(id));
// The same fixed questions are returned on every request; refreshes cannot expand beta access.
export function betaQuestions(questions,fixedIds=[]){
 const fixed=new Set(fixedIds);
 const groups=new Map(),selected=new Set();
 for(const q of questions){const m=metadata(q);if(m.difficulty.toLowerCase()!=='hard')continue;const key=[m.subject,m.domain,m.skill].map(s=>s.trim().toLowerCase()).join('|');if(!m.skill)continue;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(q);}
 for(const group of groups.values()){group.sort((a,b)=>Number(fixed.has(b.id))-Number(fixed.has(a.id))||a.id.localeCompare(b.id));for(const q of group.slice(0,MEMBERSHIP.betaQuestionsPerSkill))selected.add(q.id);}
 return questions.filter(q=>selected.has(q.id));
}
export function fullMembership(billing,now=Date.now()){return billing?.active===true&&Number(billing.accessUntilMs)>now;}
export function tierFor({teacher=false,billing=null,beta=null,enabled=true},now=Date.now()){
 if(teacher)return 'teacher';if(fullMembership(billing,now))return 'full';if(beta?.enabled===true)return 'beta';return enabled?'none':'open';
}
export function subscriptionEntitlement(subscription,priceId,now=Date.now()){
 const items=subscription?.items?.data||[],item=items.find(i=>(typeof i.price==='string'?i.price:i.price?.id)===priceId);
 const end=Number(item?.current_period_end||subscription?.current_period_end||0)*1000;
 const invoice=subscription?.latest_invoice;
 const paid=typeof invoice==='object'&&invoice?.status==='paid';
 return {active:subscription?.status==='active'&&!!item&&paid&&end>now,status:subscription?.status||'inactive',subscriptionId:subscription?.id||null,priceId:item?priceId:null,accessUntilMs:end,cancelAtPeriodEnd:!!subscription?.cancel_at_period_end};
}
export function validMonthlyPrice(price){return !!price?.active&&price.type==='recurring'&&price.currency==='usd'&&price.unit_amount===MEMBERSHIP.amount&&price.recurring?.interval==='month'&&price.recurring.interval_count===1&&price.recurring.usage_type!=='metered';}
