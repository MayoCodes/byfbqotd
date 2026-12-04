import React,{useEffect,useState} from 'react';
import {Button,Card,Dropdown,Label,TextField,Input} from '@heroui/react';
import {generateGuestTest,listGuestTests,revokeGuestTest} from '../assets/account-store.js';
import {friendlyAccountError} from '../assets/account-model.js';
const link=id=>location.origin+'/assignment#guest='+id;
export function GuestTestLinks(){
 const [tests,setTests]=useState([]),[testId,setTestId]=useState(''),[label,setLabel]=useState(''),[rows,setRows]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const refresh=async()=>setRows(await listGuestTests());
 useEffect(()=>{let active=true;Promise.all([fetch('/practice-tests.json').then(r=>{if(!r.ok)throw Error('Tests could not be loaded.');return r.json();}),listGuestTests()]).then(([catalog,links])=>{if(!active)return;setTests(catalog.filter(t=>t.modules?.length===4&&t.modules.every(m=>m.complete)));setRows(links);}).catch(e=>{if(active)setError(friendlyAccountError(e));});return ()=>{active=false;};},[]);
 const action=async fn=>{if(busy)return;setBusy(true);setError('');setNotice('');try{await fn();}catch(e){setError(friendlyAccountError(e));}finally{setBusy(false);}};
 const selected=tests.find(t=>t.id===testId);
 const copy=id=>action(async()=>{await navigator.clipboard.writeText(link(id));setNotice('Guest link copied. Share it with one person.');});
 return <Card className="dashboard-card guest-links-card"><Card.Header><Card.Title>One-use test links</Card.Title><Card.Description>One person. One full practice test. No Google account or activation code needed.</Card.Description></Card.Header><Card.Content>
  <form className="guest-link-form" onSubmit={e=>{e.preventDefault();action(async()=>{const id=await generateGuestTest(selected,label);await refresh();setNotice('Link created. Copy it below and send it to one person.');setLabel('');});}}>
   <div className="guest-test-select"><span id="guest-test-label">Practice test</span><Dropdown><Dropdown.Trigger className="guest-test-trigger" aria-labelledby="guest-test-label">{selected?.title||'Choose a practice test'}</Dropdown.Trigger><Dropdown.Popover className="account-dropdown"><Dropdown.Menu aria-label="Practice test" selectionMode="single" selectedKeys={testId?[testId]:[]} onAction={id=>setTestId(String(id))}>{tests.map(t=><Dropdown.Item key={t.id} id={t.id} textValue={t.title}><Label>{t.title}</Label></Dropdown.Item>)}</Dropdown.Menu></Dropdown.Popover></Dropdown></div>
   <TextField className="account-field" value={label} onChange={setLabel}><Label>Recipient label (optional)</Label><Input placeholder="For your reference" maxLength={100}/></TextField>
   <Button type="submit" className="account-primary" isDisabled={busy||!selected}>{busy?'Working…':'Create guest link'}</Button>
  </form><p className="guest-link-help">Unused links expire after 30 days. Opening a link does not use it; starting the first module does. Guests must return in the same browser to resume or review results. Clearing browser data removes their access.</p>
  {error&&<p className="account-error" role="alert">{error}</p>}{notice&&<p role="status" className="guest-link-notice">{notice}</p>}
  <div className="guest-links-heading"><h3>Recent links</h3><Button variant="tertiary" isDisabled={busy} onPress={()=>action(refresh)}>Refresh links</Button></div>
  {rows.length?<div className="account-table-wrap"><table><thead><tr><th>Test / recipient</th><th>Status</th><th>Link</th></tr></thead><tbody>{rows.map(r=>{const expired=r.status==='unused'&&r.expiresAt.toMillis()<Date.now(),state=expired?'Expired':r.status==='unused'?'Ready':r.status==='claimed'?'In progress':r.status==='completed'?'Completed':'Revoked';return <tr key={r.id}><td><strong>{r.title}</strong><small className="guest-recipient">{r.label||r.guestName||'Guest'}</small></td><td>{state}</td><td><div className="guest-link-actions"><Button variant="tertiary" isDisabled={busy||expired||r.status==='revoked'} onPress={()=>copy(r.id)}>Copy link</Button>{r.status==='unused'&&!expired&&<Button variant="tertiary" isDisabled={busy} onPress={()=>action(async()=>{await revokeGuestTest(r.id);await refresh();})}>Revoke</Button>}</div></td></tr>;})}</tbody></table></div>:<p className="account-empty">Create a link for any published practice test.</p>}
 </Card.Content></Card>;
}
