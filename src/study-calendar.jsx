import React,{useState,useEffect} from 'react';
import {Button,Modal,TextField,Input,Label} from '@heroui/react';
import {nextSAT,studyDays} from '../assets/account-model.js';
import {saveFocusNote} from '../assets/account-store.js';
const readable=key=>new Date(key+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
export function StudyCalendar({account}){
 const [clock,setClock]=useState(()=>new Date()),[selected,setSelected]=useState(null),[label,setLabel]=useState(''),[cache,setCache]=useState({}),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const uid=account.user?.uid,key='friprep-focus:'+uid;
 useEffect(()=>{const timer=setInterval(()=>setClock(new Date()),60000);return ()=>clearInterval(timer);},[]);
 useEffect(()=>{try{const parsed=JSON.parse(localStorage.getItem(key)||'{}');setCache(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{});}catch{setCache({});}setSelected(null);setMessage('');},[uid]);
 const next=nextSAT(clock),days=studyDays(clock,next?.date),months=[...new Set(days.map(day=>day.month))];
 const note=date=>{const local=cache[date],remote=account.planner?.[date];return (local&&(!remote||local.updatedAtMs>remote.updatedAtMs)?local:remote)?.label||'';};
 const save=async value=>{if(busy||!selected)return;setBusy(true);const day=selected,updated={...cache,[day]:{label:value.trim(),updatedAtMs:Date.now()}};setCache(updated);try{localStorage.setItem(key,JSON.stringify(updated));}catch{}
  try{await saveFocusNote(day,value);setMessage(value.trim()?'Focus saved for '+readable(day)+'.':'Focus label cleared.');}catch{setMessage('Saved on this device. Cloud sync is temporarily unavailable; your focus label is safe here.');}finally{setBusy(false);setSelected(null);}
 };
 const planned=days.filter(day=>note(day.key));
 return <section className="sat-countdown study-planner ss-card ss-planner-card" aria-label="SAT countdown and daily focus planner">
  <div className="planner-header">
   <div>
    <p className="account-eyebrow">YOUR NEXT MILESTONE</p>
    <h2>{next?'A little closer, every day.':'Make room for a little progress.'}</h2>
    <p>{next?new Date(next.date+'T12:00:00').toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'})+' · SAT Weekend':'Your next 30 days of practice'}</p>
    <a href="https://satsuite.collegeboard.org/sat/dates-deadlines" target="_blank" rel="noopener">Official dates & registration</a>
   </div>
   {next&&<div className="countdown-number"><strong>{next.days}</strong><span>{next.days===0?'SAT is today':'days until the next SAT'}</span></div>}
  </div>
  <div className="planner-caption">
   <span>YOUR DAILY FOCUS</span>
   <p>Pick a day. Give it a little direction.</p>
   <div className="planner-legend"><span><i/>Unplanned</span><span><i className="planned"/>Focus added</span></div>
  </div>
  <div className="planner-months">{months.map(month=>{const group=days.filter(day=>day.month===month);return <section key={month} className="planner-month" aria-label={month}><h3>{new Date(month+'-01T12:00:00').toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h3><div className="planner-weekdays" aria-hidden="true">{'SMTWTFS'.split('').map((day,i)=><span key={i}>{day}</span>)}</div><div className="planner-days">{Array.from({length:group[0].weekday},(_,i)=><span key={'blank'+i}/>)}{group.map(day=><Button key={day.key} className={'planner-day'+(note(day.key)?' has-focus':'')+(day.today?' is-today':'')+(day.testDay?' is-sat':'')} aria-label={readable(day.key)+(day.testDay?', SAT day':'')+(note(day.key)?': '+note(day.key):', add a focus label')} title={readable(day.key)+(note(day.key)?' · '+note(day.key):' · Add focus')} onPress={()=>{setSelected(day.key);setLabel(note(day.key));}}><span>{day.day}</span>{note(day.key)&&<i aria-hidden="true"/>}</Button>)}</div></section>;})}</div>
  <div className="planner-upcoming-wrap">
   <p className="planner-upcoming-title">UPCOMING FOCUS</p>
   {planned.length>0?<div className="planner-upcoming">{planned.map(day=><button key={day.key} type="button" onClick={()=>{setSelected(day.key);setLabel(note(day.key));}}><span>{new Date(day.key+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span><strong>{note(day.key)}</strong></button>)}</div>:<p className="planner-upcoming-empty">No focus labels yet. Tap any day to add one.</p>}
  </div>
  <p className="planner-save-status" role="status">{message}</p>
  <Modal isOpen={!!selected} onOpenChange={open=>{if(!open&&!busy)setSelected(null);}}><Modal.Backdrop className="account-backdrop" isDismissable={!busy}><Modal.Container size="sm"><Modal.Dialog className="account-modal"><Modal.CloseTrigger isDisabled={busy}/><Modal.Header><p className="account-eyebrow">ONE DAY. ONE FOCUS.</p><Modal.Heading>{selected?readable(selected):'Daily focus'}</Modal.Heading></Modal.Header><Modal.Body><form onSubmit={e=>{e.preventDefault();save(label);}}><TextField className="account-field" value={label} onChange={setLabel}><Label>What would you like to focus on?</Label><Input maxLength={140} placeholder="e.g. Linear equations and 10 practice questions" autoFocus/></TextField><div className="planner-editor-actions"><Button type="button" variant="tertiary" isDisabled={busy||!selected||!note(selected)} onPress={()=>save('')}>Clear label</Button><Button type="submit" className="account-primary" isDisabled={busy}>{busy?'Saving…':'Save focus'}</Button></div></form></Modal.Body></Modal.Dialog></Modal.Container></Modal.Backdrop></Modal>
 </section>;
}
