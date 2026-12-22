import React, { useEffect, useState } from 'react';
import { StudyHeader, StudyFooter } from './StudyShell.jsx';
import { friprepStarPath } from '../brand.js';
import { useAccount, store } from '../account.js';
import { friendlyAccountError } from '../../../assets/account-model.js';
import { safeDestination } from '../navigation.js';
import { ErrorMessage } from '../shared.jsx';
import './sign-in.css';
import {LogoLink} from '../components/LogoLink.jsx';
import LoadingScreen from '../components/LoadingScreen.jsx';

function GoogleMark(){return <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.2h6.7c3.9-3.6 6-8.9 6-15.1Z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.6-5l-6.7-5.2A12.3 12.3 0 0 1 24 36c-5.3 0-9.8-3.6-11.4-8.4H5.7V33A20.5 20.5 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.6 27.6A12.3 12.3 0 0 1 12 24c0-1.3.2-2.5.6-3.6V15H5.7A20 20 0 0 0 3.5 24c0 3.2.8 6.3 2.2 9l6.9-5.4Z"/><path fill="#EA4335" d="M24 12c3 0 5.6 1 7.7 3l5.8-5.7A19.7 19.7 0 0 0 24 4 20.5 20.5 0 0 0 5.7 15l6.9 5.4C14.2 15.6 18.7 12 24 12Z"/></svg>}
function BrandMark(){return <svg viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true"><path d={friprepStarPath()} fill="currentColor"/></svg>}

export default function SignIn(){
 const account=useAccount();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const next=safeDestination(new URLSearchParams(location.search).get('next')||'/dashboard');
 useEffect(()=>{document.title='Sign in — Friprep';document.body.classList.add('question-bank-page');return()=>document.body.classList.remove('question-bank-page')},[]);
 useEffect(()=>{if(account.loading||!account.user||!account.profile)return;location.replace(next);},[account.loading,account.user,account.profile,next]);
 const signIn=async()=>{if(busy)return;setBusy(true);setError('');try{await store.signIn();}catch(e){setError(friendlyAccountError(e));}finally{setBusy(false);}};
 if(account.loading)return <LoadingScreen/>;
 return <div className="qb account-page"><StudyHeader/><main className="account-signin"><section className="account-login-card" aria-labelledby="account-title"><LogoLink className="account-login-brand" href="/" aria-label="Friprep home"><BrandMark/><span>friprep</span></LogoLink><h1 id="account-title">Sign in to Friprep</h1><p>Your practice and progress,<br/>together in one account.</p><button className="account-google" type="button" disabled={busy||account.loading} onClick={signIn}><GoogleMark/><span>{busy?'Connecting…':'Continue with Google'}</span></button><ErrorMessage>{error||account.error}</ErrorMessage><div className="account-login-divider"/><p className="account-login-detail">Sign in to choose your plan and start practicing.</p><a className="account-preview-link" href="/billing">View plans</a></section><div className="account-login-bottom"><a href="/question-bank">Back to question bank</a><span>Friprep account</span></div></main><StudyFooter/></div>;
}
