import React,{useEffect,useRef} from 'react';
import {safeDestination} from '../navigation.js';
export function replayOnboarding(){const next=safeDestination(location.pathname+location.search+location.hash);location.assign('/onboarding?'+new URLSearchParams({next,replay:'1'}));}
// Delay the home navigation just enough to recognize a second click.
export function LogoLink({children,onSingle,onReplay=replayOnboarding,as:Tag='a',...props}){
 const pending=useRef(null);
 useEffect(()=>()=>clearTimeout(pending.current),[]);
 const click=event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  if(pending.current){clearTimeout(pending.current);pending.current=null;onReplay();return;}
  const single=()=>{pending.current=null;if(onSingle)onSingle();else if(Tag==='a')location.assign(props.href||'/');};
  if(event.detail===0){single();return;}
  pending.current=setTimeout(single,350);
 };
 return <Tag {...props} onClick={click} onDoubleClick={event=>event.preventDefault()}>{children}</Tag>;
}
