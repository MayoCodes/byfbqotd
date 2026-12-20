import React,{useEffect} from 'react';
import {useMembership} from './membership.jsx';
import MembershipPage from './study/MembershipPage.jsx';
export default function MembershipGate({required=true,children}){
 const state=useMembership(),user=state.account.user;
 useEffect(()=>{if(required&&state.enabled&&!state.loading&&!state.account.loading&&!user)location.replace('/sign-in?'+new URLSearchParams({next:location.pathname+location.search}));},[required,state.enabled,state.loading,state.account.loading,user?.uid]);
 if(!required)return children;
 if(state.loading||state.account.loading)return <div className="membership-wait" role="status">Opening Friprep…</div>;
 if(state.error)return <main className="membership-wait"><h1>Your access needs a connection.</h1><p>{state.error}</p><button onClick={()=>state.refresh().catch(()=>{})}>Try again</button></main>;
 if(!state.enabled)return children;
 if(!user)return <div className="membership-wait" role="status">Opening sign-in…</div>;
 if(state.tier==='none')return <MembershipPage next={location.pathname+location.search}/>;
 return children;
}
