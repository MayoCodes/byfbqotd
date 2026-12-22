import React,{createContext,useContext,useEffect,useRef,useState} from 'react';
import {useAccount,store} from './account.js';
import {MEMBERSHIP} from '../../assets/membership-model.js';
const Context=createContext(null);
export async function membershipRequest(action,{body,method=body?'POST':'GET'}={}){
 const headers={'Content-Type':'application/json'},token=await store.getIdToken(true);if(token)headers.Authorization='Bearer '+token;
 const response=await fetch('/api/billing?action='+action,{method,cache:'no-store',headers,...(body?{body:JSON.stringify(body)}:{})}),text=await response.text();let value;try{value=JSON.parse(text);}catch{value={error:'Friprep is temporarily unavailable. Please try again in a moment.',code:'server-error'};}
 if(!response.ok){const error=Error(value.error||'Membership could not be checked.');error.code=value.code;throw error;}return value;
}
export function MembershipProvider({children}){
 const account=useAccount(),[state,setState]=useState({loading:true,enabled:false,tier:'none',checkoutReady:false,error:''}),ticket=useRef(0),settledFor=useRef(undefined);
 const accountKey=account.user?.uid||null;
 const refresh=async()=>{const id=++ticket.current;setState(s=>({...s,loading:settledFor.current!==accountKey,error:''}));try{
  const response=await fetch('/api/billing?action=config',{cache:'no-store'}),text=await response.text();let config;try{config=JSON.parse(text);}catch{config={error:'Friprep is temporarily unavailable. Please try again in a moment.'};}if(!response.ok)throw Error(config.error||'Membership could not be checked.');
  const access=account.user?await membershipRequest('status'):{tier:config.enabled?'none':'open'};
  if(id===ticket.current){settledFor.current=accountKey;setState({...config,...access,forAccount:accountKey,loading:false,error:''});}return {...config,...access};
 }catch(error){if(id===ticket.current)setState(s=>({...s,forAccount:accountKey,loading:false,error:error.message}));throw error;}};
 useEffect(()=>{if(account.loading)return;void refresh().catch(()=>{});const timer=setInterval(()=>{if(!document.hidden)void refresh().catch(()=>{});},120000),online=()=>refresh().catch(()=>{});window.addEventListener('online',online);return()=>{ticket.current++;clearInterval(timer);window.removeEventListener('online',online);};},[account.loading,account.user?.uid]);
 return <Context.Provider value={{...state,loading:account.loading||state.forAccount!==accountKey||state.loading,refresh,account}}>{children}</Context.Provider>;
}
export const useMembership=()=>useContext(Context);
export function BetaNotice(){const membership=useMembership();return membership?.tier==='beta'?<div className="beta-access-notice"><span>Beta access · Tests 4–9 and up to 20 hard questions per subcategory</span><a href="/billing">Unlock full access · {MEMBERSHIP.label}/month</a></div>:null;}
export function UpgradeButton(){const membership=useMembership();if(!membership?.enabled||!['beta','none'].includes(membership.tier))return null;return <a className="upgrade-fab" href="/billing" aria-label={`Ready to upgrade? Unlock full access for ${MEMBERSHIP.label} per month`}><img src="/assets/friprep-mark.svg" width="28" height="28" alt=""/><span><strong>Ready to pay?</strong><small>Unlock full access · {MEMBERSHIP.label}/month</small></span></a>;}
