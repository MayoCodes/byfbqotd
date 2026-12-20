import {getAccount,startAccount,getIdToken} from './account-store.js';
export async function contentFetch(path,options={}){
 const url=new URL(path,location.origin);if(url.origin!==location.origin)throw Error('Question requests must stay on Friprep.');
 const headers=new Headers(options.headers||{}),user=getAccount().user;
 if(user)headers.set('Authorization','Bearer '+await user.getIdToken());
 return fetch(url.pathname+url.search,{...options,headers});
}
export async function requireRunMembership(){
 const settings=await fetch('/api/billing?action=config',{cache:'no-store'}).then(async r=>{const text=await r.text();let value;try{value=JSON.parse(text);}catch{value={error:'Friprep is temporarily unavailable. Please try again in a moment.'};}if(!r.ok)throw Error(value.error||'Your account access could not be checked.');return value;});
 if(!settings.enabled)return {tier:'open'};
 await startAccount();const token=await getIdToken();
 if(!token){location.replace('/sign-in?'+new URLSearchParams({next:location.pathname+location.search}));throw Error('Sign in to open this practice test.');}
 const response=await fetch('/api/billing?action=status',{headers:{Authorization:'Bearer '+token},cache:'no-store'}),accessText=await response.text();let access;try{access=JSON.parse(accessText);}catch{access={error:'Friprep is temporarily unavailable. Please try again in a moment.'};}
 if(!response.ok)throw Error(access.error||'Your account access could not be checked.');
 if(access.tier==='none'){location.replace('/billing?'+new URLSearchParams({next:location.pathname+location.search}));throw Error('Choose beta or full access to start this test.');}
 return access;
}
