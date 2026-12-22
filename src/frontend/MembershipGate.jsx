import React,{useEffect} from 'react';
import {useMembership} from './membership.jsx';
import MembershipPage from './study/MembershipPage.jsx';
import LoadingScreen from './components/LoadingScreen.jsx';
export default function MembershipGate({required=true,allowNoPlan=false,children}){
 const state=useMembership(),user=state.account.user;
 useEffect(()=>{if(required&&state.enabled&&!state.loading&&!state.account.loading&&!user)location.replace('/sign-in?'+new URLSearchParams({next:location.pathname+location.search}));},[required,state.enabled,state.loading,state.account.loading,user?.uid]);
 if(!required)return children;
 if(state.loading||state.account.loading)return <LoadingScreen/>;
 if(state.error)return <main className="membership-wait"><h1>Your access needs a connection.</h1><p>{state.error}</p><button onClick={()=>state.refresh().catch(()=>{})}>Try again</button></main>;
 if(!state.enabled)return children;
 if(!user)return <LoadingScreen/>;
 if(state.tier==='none'&&!allowNoPlan)return <MembershipPage next={location.pathname+location.search}/>;
 return children;
}
