import React from 'react';
import {LogoLink} from '../components/LogoLink.jsx';
import {useAccount,store} from '../account.js';
import {useMembership} from '../membership.jsx';
import {isTeacher} from '../../../assets/account-model.js';
import {Dropdown,Label} from '@heroui/react';
import { friprepStarPath } from '../brand.js';
import '../question-bank/question-bank.css';
import '../question-bank/glass.css';
import './account-header.css';

export function Icon({name,...props}){const paths={shield:<><path d="M12 3 4 6v6c0 4 8 9 8 9s8-5 8-9V6z"/><path d="M12 8v5M12 16h.01"/></>,'camera-off':<><path d="M3 3l18 18M4 7H3v12h18V9h-3l-2-4h-5M9 9a4 4 0 0 0 6 6"/></>,search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></>,bookmark:<path d="M6 3h12v18l-6-4-6 4z"/>,shuffle:<><path d="M3 6h3c5 0 7 12 12 12h3M3 18h3c2 0 3-2 5-5M14 8c1-1 3-2 4-2h3M18 3l3 3-3 3M18 15l3 3-3 3"/></>,close:<path d="m6 6 12 12M18 6 6 18"/>,check:<path d="m5 12 4 4L19 6"/>,sliders:<><path d="M4 7h16M4 17h16M9 4v6M15 14v6"/></>,chevron:<path d="m9 5 7 7-7 7"/>,graph:<><path d="M4 3v17h17M6 15c3 0 3-8 6-8s3 8 8 4"/></>};return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name]}</svg>}
export function HeroMark(){return <div className="qb-hero-mark" aria-hidden="true"><svg viewBox="-1.4 -1.4 2.8 2.8"><defs><linearGradient id="hero-mark-face" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#bccba9"/><stop offset=".48" stopColor="#94aa88"/><stop offset="1" stopColor="#617d61"/></linearGradient><linearGradient id="hero-orbit" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#b8cda6"/><stop offset=".45" stopColor="#8ca581"/><stop offset="1" stopColor="#56745e"/></linearGradient></defs><g transform="rotate(12)">{Array.from({length:17},(_,i)=><ellipse key={i} rx={1.22-i*.018} ry={.43+i*.025} transform={`rotate(${i*7-25})`} fill="none" stroke="url(#hero-orbit)" strokeWidth={i%4===0?.012:.007} opacity=".82"/>)}</g><g transform="scale(.66)"><path d={friprepStarPath()} transform="translate(.03 .04)" fill="#718567"/><path d={friprepStarPath()} fill="url(#hero-mark-face)"/></g></svg></div>}

export function StudyHeader({active}){
 const account=useAccount(),user=account.user,membership=useMembership();
 const needsPlan=!!user&&!!membership&&!membership.loading&&membership.enabled&&membership.tier==='none';
 const accountAction=async key=>{
  if(key==='signout'){await store.signOut();location.assign('/sign-in');return;}
  location.assign(key==='billing'?'/billing':'/dashboard');
 };
 return <header className="qb-header">
  <LogoLink className="qb-brand" href="/" aria-label="Friprep home"><svg viewBox="-1.1 -1.1 2.2 2.2"><path d={friprepStarPath()} fill="currentColor"/></svg>friprep<span>®</span></LogoLink>
  <nav aria-label="Main navigation">{(needsPlan?[['Daily challenge','/daily-challenge']]:[['Daily challenge','/daily-challenge'],['Question bank','/question-bank'],['Study space','/dashboard'],['Tests','/tests']]).map(([label,href])=><a key={href} href={href} aria-current={active===href?'page':undefined}>{label}</a>)}</nav>
  <div className="qb-header-account">{user?<>
   {needsPlan&&<a className="qb-choose-plan" href="/billing">Choose your plan</a>}
   <Dropdown>
    <Dropdown.Trigger className="qb-account qb-account-menu-trigger" aria-label="My account">{user.displayName?.split(' ')[0]||'My account'}<span className="qb-account-icon">{(user.displayName||'F')[0]}</span></Dropdown.Trigger>
    <Dropdown.Popover className="account-dropdown">
     <div className="qb-account-details"><strong>{user.displayName||'Signed in'}</strong><span>{user.email}</span></div>
     <Dropdown.Menu aria-label="Account actions" onAction={key=>{void accountAction(key);}}>
      <Dropdown.Item id="dashboard" textValue="Study space"><Label>{isTeacher(user)?'Teacher workspace':'My study space'}</Label></Dropdown.Item>
      {!isTeacher(user)&&<Dropdown.Item id="billing" textValue="Membership"><Label>Membership & billing</Label></Dropdown.Item>}
      <Dropdown.Item id="signout" textValue="Sign out"><Label>Sign out</Label></Dropdown.Item>
     </Dropdown.Menu>
    </Dropdown.Popover>
   </Dropdown>
  </>:<a className="qb-account" href="/sign-in">Sign in<span className="qb-account-icon">F</span></a>}</div>
 </header>;
}
export function StudyHero({eyebrow,line1,line2,children}){return <section className="qb-hero"><div className="qb-hero-copy"><p className="qb-eyebrow">{eyebrow}</p><h1>{line1}<br/><span>{line2}</span></h1><p className="qb-hero-description">{children}</p></div><HeroMark/></section>}
export function StudyFooter(){return <footer className="qb-footer"><LogoLink className="qb-brand" href="/">friprep<span>®</span></LogoLink><span>Small steps. Higher places.</span><span>YOUR PRACTICE. YOUR PROGRESS.</span><small className="legal-note">SAT® is a registered trademark of the College Board. Friprep is an independent test-preparation platform and is not affiliated with, endorsed by, or sponsored by the College Board.</small></footer>}
