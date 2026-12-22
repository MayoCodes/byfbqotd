import {TeacherAssignments} from './teacher-assignment-preview.jsx';
import {GuestTestLinks} from './guest-test-links.jsx';
import {BetaInvites} from './beta-invites.jsx';
import {ClassroomInsights} from './classroom-insights.jsx';
import {TeacherActivity} from './teacher-activity.jsx';
import {StudyCalendar} from './study-calendar.jsx';
import {TeacherPicker} from './teacher-picker.jsx';
import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {Button,Modal,Dropdown,Label,Card,TextField,Input} from '@heroui/react';
import * as store from '../assets/account-store.js';
import {isTeacher,gradeSummary,practiceSummary,friendlyAccountError} from '../assets/account-model.js';
const go=()=>location.assign('/dashboard');
function Icon({type='arrow'}){return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{type==='book'?<><path d="M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3z"/><path d="M12 6v15"/></>:type==='cap'?<><path d="m2 9 10-5 10 5-10 5zM6 11v6c4 3 8 3 12 0v-6M22 9v7"/></>:type==='check'?<path d="m5 12 4 4L19 6"/>:<path d="M5 12h14m-5-5 5 5-5 5"/>}</svg>;}
function GoogleIcon(){return <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285f4" d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.3 3-7.4Z"/><path fill="#34a853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1a6 6 0 0 1-5.6-4.2H3.1v2.6A10 10 0 0 0 12 22Z"/><path fill="#fbbc05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.5H3.1a10 10 0 0 0 0 9l3.3-2.6Z"/><path fill="#ea4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.8A9.5 9.5 0 0 0 12 2a10 10 0 0 0-8.9 5.5l3.3 2.6A6 6 0 0 1 12 5.9Z"/></svg>;}
function useAccount(){const [account,setAccount]=useState(store.getAccount);useEffect(()=>{const off=store.subscribeAccount(setAccount);store.startAccount().catch(()=>{});return off;},[]);return account;}
function Field({label,value,onChange,...props}){return <TextField className="account-field" value={value} onChange={onChange} isRequired={props.required}><Label>{label}</Label><Input {...props}/></TextField>;}
function Notice({children}){return children?<p className="account-error" role="alert">{children}</p>:null;}
function useAction(){const [busy,setBusy]=useState(false),[error,setError]=useState('');const run=async fn=>{if(busy)return;setBusy(true);setError('');try{await fn();}catch(error){setError(friendlyAccountError(error));}finally{setBusy(false);}};return {busy,error,run};}
function SignInButton(){const {busy,error,run}=useAction();return <><Button className="account-google" isDisabled={busy} onPress={()=>run(async()=>{await store.signIn();if(!document.getElementById('account-root'))go();})}><GoogleIcon/>{busy?'Connecting…':'Sign in with Google'}</Button><Notice>{error}</Notice></>;}
function AccountMenu(){const a=useAccount(),[open,setOpen]=useState(false),action=useAction();return <>
 {a.user?<Dropdown><Dropdown.Trigger className="account-avatar-button" aria-label="Open account menu"><span className="account-avatar">{(a.user.displayName||'S')[0].toUpperCase()}</span><span className="account-name">{a.user.displayName?.split(' ')[0]||'My account'}</span><span aria-hidden="true">⌄</span></Dropdown.Trigger><Dropdown.Popover placement="bottom end" className="account-dropdown"><Dropdown.Menu aria-label="Your account" onAction={key=>{if(key==='signout')action.run(store.signOut);else go();}}><Dropdown.Item id="dashboard" textValue="My dashboard"><Label>{isTeacher(a.user)?'Teacher dashboard':'My dashboard'}</Label></Dropdown.Item><Dropdown.Item id="signout" textValue="Sign out"><Label>Sign out</Label></Dropdown.Item></Dropdown.Menu></Dropdown.Popover></Dropdown>:<Button className="account-google" isDisabled={a.loading} onPress={()=>setOpen(true)}><GoogleIcon/>{a.loading?'Connecting…':'Sign in'}</Button>}
 <Modal isOpen={open} onOpenChange={setOpen}><Modal.Backdrop className="account-backdrop"><Modal.Container size="sm"><Modal.Dialog className="account-modal"><Modal.CloseTrigger/><Modal.Header><p className="account-eyebrow">YOUR NEXT CHAPTER</p><Modal.Heading>Make progress yours.</Modal.Heading></Modal.Header><Modal.Body><p>Save your practice, track your progress, and keep your next goal in sight.</p>{a.user?<Button className="account-primary" onPress={go}>Continue to your account <Icon/></Button>:<SignInButton/>}<Notice>{a.error||action.error}</Notice></Modal.Body></Modal.Dialog></Modal.Container></Modal.Backdrop></Modal>
 </>;}
function ChooseMode(){const action=useAction();useEffect(()=>{void action.run(store.chooseSelfStudy);},[]);return <div className="account-onboarding" role="status"><p>{action.error?action.error:'Opening your study space…'}</p>{action.error&&<Button onPress={()=>location.reload()}>Try again</Button>}</div>;}
function Countdown(){const account=useAccount();return <StudyCalendar account={account}/>;}

function Metric({label,value,caption}){return <Card className="metric-card"><Card.Content><span>{label}</span><strong>{value}</strong><p>{caption}</p></Card.Content></Card>;}
function CategoryAverages({categories,title='Category averages',empty='Your averages will appear after your teacher posts grades.'}){return <Card className="dashboard-card"><Card.Header><Card.Title>{title}</Card.Title><Card.Description>A clearer picture of your progress.</Card.Description></Card.Header><Card.Content>{categories.length?categories.map(category=><div className="category-row" key={category.name}><div><span>{category.name}</span><strong>{category.average}%</strong></div><progress max="100" value={category.average} aria-label={category.name}/></div>):<p className="account-empty">{empty}</p>}</Card.Content></Card>;}
const percent=value=>value==null?'—':value+'%';
const assignmentLink=(classroom,id)=>'/assignment?'+new URLSearchParams({classroom,assignment:id});
const timingLabel=a=>a.timingMode==='timed'?Math.round(a.timeLimitSeconds/60)+' min timed':'Untimed';
const dateLabel=value=>value?.toDate?value.toDate().toLocaleDateString(undefined,{month:'short',day:'numeric'}):value?new Date(value+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}):'No due date';
function ClassroomMemberships({classroomId}){const [rooms,setRooms]=useState([]),[joining,setJoining]=useState(false),[code,setCode]=useState(''),action=useAction();useEffect(()=>{let active=true;store.joinedClassrooms().then(rows=>{if(active)setRooms(rows);}).catch(()=>{});return ()=>{active=false;};},[classroomId]);return <section className="dashboard-join"><div><h2>Your classrooms</h2><p>Choose the classroom whose work and insights you want to see.</p></div>{rooms.length>0&&<label className="account-native-label">Classroom<select value={classroomId||''} onChange={e=>action.run(()=>store.selectClassroom(e.target.value))}>{rooms.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>}<Button className="account-secondary" onPress={()=>setJoining(!joining)}>Join another classroom</Button>{joining&&<form className="join-form" onSubmit={e=>{e.preventDefault();action.run(async()=>{await store.joinClass(code);setCode('');setJoining(false);});}}><Field label="Classroom code" value={code} onChange={setCode} required/><Button type="submit" className="account-primary" isDisabled={action.busy}>Join classroom</Button></form>}<Notice>{action.error}</Notice></section>;}
function CategoryBars({categories}){
 const [shown,setShown]=useState(false);
 useEffect(()=>{const timer=setTimeout(()=>setShown(true),80);return ()=>clearTimeout(timer);},[]);
 if(!categories.length)return <div className="ss-bars-empty"><h3>Your category chart is waiting.</h3><p>Answer and check practice questions. Your accuracy for each category will rise here.</p><a className="ss-secondary" href="/question-bank">Practice a question</a></div>;
 const colors=['#234e37','#7fa36d','#c7dcb3','#e6efdc'];
 return <div className="ss-bars">{categories.slice(0,6).map((c,i)=>{const value=Math.max(0,Math.min(100,c.average));return <a key={c.name} className="ss-bar" href="/question-bank" title={c.name+': '+value+'% accuracy'} style={{'--bar-color':colors[i%colors.length]}}><span className="ss-bar-value">{value}%</span><span className="ss-bar-track"><span className="ss-bar-fill" style={{height:shown?value+'%':'0%'}}/></span><span className="ss-bar-label">{c.name}</span></a>;})}</div>;
}
function AccuracyGauge({accuracy,attempted}){
 const [shown,setShown]=useState(0);
 useEffect(()=>{const timer=setTimeout(()=>setShown(accuracy||0),80);return ()=>clearTimeout(timer);},[accuracy]);
 const value=Math.max(0,Math.min(100,shown)),fraction=value/100,angle=Math.PI*(1-fraction),x=120+100*Math.cos(angle),y=120-100*Math.sin(angle),length=Math.PI*100;
 return <article className="ss-card ss-gauge-card">
  <header className="ss-card-head"><div><span className="ss-kicker">ACCURACY SCORE</span><h2>Your accuracy gauge</h2></div><a className="ss-round-link" href="/question-bank" aria-label="Practice questions"><Icon/></a></header>
  <div className="ss-gauge">
   <svg viewBox="0 0 240 140" role="img" aria-label={(accuracy==null?0:Math.round(accuracy))+' out of 100 accuracy score'}>
    <defs><linearGradient id="ss-gauge-grad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8fb37c"/><stop offset="1" stopColor="#234e37"/></linearGradient></defs>
    <path d="M20 120 A100 100 0 0 1 220 120" className="ss-gauge-track"/>
    <path d="M20 120 A100 100 0 0 1 220 120" className="ss-gauge-fill" style={{strokeDasharray:length,strokeDashoffset:length*(1-fraction)}}/>
    <line x1="120" y1="120" x2={x} y2={y} className="ss-gauge-needle"/>
    <circle cx={x} cy={y} r="8" className="ss-gauge-knob"/>
   </svg>
   <div className="ss-gauge-number"><strong>{accuracy==null?0:Math.round(accuracy)}</strong><span>/100</span></div>
  </div>
  <p className="ss-gauge-caption">{accuracy==null?'Check your first practice answer to start your score.':'Based on '+attempted+' checked question'+(attempted===1?'':'s')+'. Keep it rising.'}</p>
 </article>;
}
function StudyInsight({categories,accuracy,attempted}){
 const strongest=categories.slice().sort((a,b)=>b.average-a.average)[0],weakest=categories.slice().sort((a,b)=>a.average-b.average)[0];
 let text;
 if(!attempted)text='Check your first practice answer. Friprep starts your accuracy score and your category chart right away.';
 else if(accuracy>=80)text='You are at '+accuracy+'% accuracy across '+attempted+' checked question'+(attempted===1?'':'s')+'. '+(strongest?strongest.name+' is your strongest category. ':'')+'Try a daily challenge to keep the streak going.';
 else if(weakest)text='You are at '+accuracy+'% accuracy across '+attempted+' checked question'+(attempted===1?'':'s')+'. '+weakest.name+' is your lowest category at '+weakest.average+'%. A short focused set there will lift your score.';
 else text='You are at '+accuracy+'% accuracy across '+attempted+' checked question'+(attempted===1?'':'s')+'. Practice tests and timed modules are ready when you are.';
 const chips=[['Daily','#daily','Daily challenge','/daily-challenge'],['Bank','#bank','Question bank','/question-bank'],['Tests','#tests','Practice tests','/tests'],['Planner','#planner','Your focus planner','#student-planner']];
 return <article className="ss-card ss-insight-card">
  <header className="ss-card-head"><div><span className="ss-kicker">STUDY INSIGHT</span><h2>What to do next</h2></div><a className="ss-round-link" href="/question-bank" aria-label="Open question bank"><Icon/></a></header>
  <p className="ss-insight-text">{text}</p>
  <nav className="ss-chips" aria-label="Quick links">{chips.map(([short,glyph,label,href])=><a key={label} href={href} title={label} aria-label={label}><span aria-hidden="true">{short}</span></a>)}</nav>
 </article>;
}
function StudentDashboard({account}){
 const practice=practiceSummary(account.progress),categories=practice.categories||[],name=account.user.displayName?.split(' ')[0]||'student';
 return <div className="student-space">
  <section className="ss-hero">
   <div className="ss-hero-copy">
    <p className="ss-kicker">YOUR STUDY SPACE</p>
    <h1>A little focus, {name}.</h1>
    <p className="ss-lede">Your practice is saved as you go. Pick up right where you left off.</p>
   </div>
   <div className="ss-hero-actions">
    <a className="ss-primary" href="/question-bank">Practice questions <Icon/></a>
    <a className="ss-secondary" href="/tests">Practice tests</a>
   </div>
  </section>
  <Notice>{account.error}</Notice>
  <section className="ss-stats" aria-label="Your progress">
   <article className="ss-stat"><span>Questions practiced</span><strong>{practice.attempted}</strong><p>Saved to your account</p></article>
   <article className="ss-stat"><span>Accuracy</span><strong>{percent(practice.accuracy)}</strong><p>Across checked questions</p></article>
   <a className="ss-stat ss-stat-link" href="/daily-challenge"><span>Daily challenge</span><strong>70s</strong><p>One hard English question <Icon/></p></a>
  </section>
  <section className="ss-card ss-performance-card">
   <header className="ss-card-head"><div><span className="ss-kicker">CATEGORY PERFORMANCE</span><h2>Practice by category</h2></div><a className="ss-pill-link" href="/question-bank">Practice bank <Icon/></a></header>
   <CategoryBars categories={categories}/>
  </section>
  <div className="ss-duo">
   <AccuracyGauge accuracy={practice.accuracy} attempted={practice.attempted}/>
   <StudyInsight categories={categories} accuracy={practice.accuracy} attempted={practice.attempted}/>
  </div>
  <div id="student-planner"><Countdown/></div>
 </div>;
}
function TeacherDashboard(){const [classes,setClasses]=useState([]),[cid,setCid]=useState(''),[data,setData]=useState({members:[],assignments:[],grades:[],submissions:[]}),[title,setTitle]=useState(''),[grade,setGrade]=useState({studentId:'',assignmentId:'',score:'',total:'',feedback:''}),[codes,setCodes]=useState([]),action=useAction();const reload=async()=>{const all=await store.loadDashboard(null);setClasses(all.classes);if(cid)setData(await store.loadDashboard(cid));};useEffect(()=>{action.run(reload);},[cid]);const count=data.grades.length;return <>
 <div className="dashboard-heading"><div><p className="account-eyebrow">TEACHER WORKSPACE</p><h1>A little guidance. A big difference.</h1><p>Your classrooms, student access, and feedback in one place.</p></div><Button variant="tertiary" isDisabled={action.busy} onPress={()=>action.run(reload)}>Refresh data</Button></div><Notice>{action.error}</Notice><Countdown/>
 <div className="teacher-classroom-access"><Card className="dashboard-card"><Card.Header><Card.Title>Your classrooms</Card.Title><Card.Description>A welcoming space for every group.</Card.Description></Card.Header><Card.Content><label className="account-native-label">Active classroom<select value={cid} onChange={e=>setCid(e.target.value)}><option value="">Choose a classroom</option>{classes.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label><form onSubmit={e=>{e.preventDefault();action.run(async()=>{const created=await store.createClass(title);setCodes(old=>[...old,{id:created.id,code:created.code}]);setCid(created.id);setTitle('');});}}><Field label="New classroom name" value={title} onChange={setTitle} required maxLength={100} placeholder="e.g. Saturday SAT group"/><Button type="submit" className="account-secondary" isDisabled={action.busy}>Create classroom</Button></form>{cid&&<Button variant="tertiary" isDisabled={action.busy} onPress={()=>action.run(async()=>{const code=await store.makeClassInvite(cid);setCodes(old=>[...old,{id:cid,code}]);})}>Generate classroom join code</Button>}{codes.filter(c=>c.id===cid).map((c,i)=><div className="generated-code" key={i}><label>Classroom join code · share with your group</label><code>{c.code}</code><Button variant="tertiary" onPress={()=>action.run(()=>navigator.clipboard.writeText(c.code))}>Copy join code</Button></div>)}</Card.Content></Card></div>
 <BetaInvites/>
 <GuestTestLinks/>
 {cid&&<><div className="metric-grid"><Metric label="Classroom students" value={data.members.length} caption="Classroom members"/><Metric label="Assignments" value={data.assignments.length} caption="Published to this classroom"/><Metric label="Submissions" value={data.submissions.length} caption="Student work handed in"/><Metric label="Grades posted" value={count} caption="Visible to their individual students"/></div><TeacherAssignments key={"sets:"+cid} classroomId={cid} assignments={data.assignments}/><div className="dashboard-grid"><Card className="dashboard-card"><Card.Header><Card.Title>Build an assignment</Card.Title><Card.Description>Choose questions visually, right in the question bank.</Card.Description></Card.Header><Card.Content><p className="teacher-picker-intro">Filter by domain, skill, or difficulty. Select your questions, review the full set, then publish it to this classroom.</p><a className="account-link-button" href={'/question-bank?select=1&classroom='+encodeURIComponent(cid)}>Choose questions <Icon/></a><div className="teacher-recent-assignments">{data.assignments.slice(-5).map(a=><a key={a.id} href={assignmentLink(cid,a.id)}><span>{a.title}</span><small>{a.questionIds.length} questions · {timingLabel(a)} · {dateLabel(a.dueDate)}</small></a>)}</div></Card.Content></Card><Card className="dashboard-card"><Card.Header><Card.Title>Post a grade</Card.Title><Card.Description>Post a new grade or update the score for an existing assignment.</Card.Description></Card.Header><Card.Content><form onSubmit={e=>{e.preventDefault();action.run(async()=>{const score=Number(grade.score),total=Number(grade.total),a=data.assignments.find(a=>a.id===grade.assignmentId);if(!a||!grade.studentId||!Number.isFinite(score)||!Number.isFinite(total)||score<0||total<=0||score>total)throw Error('Choose a student and assignment, with a valid score and total.');await store.addGrade(cid,{...grade,score,total,category:a.category});await reload();});}}><label className="account-native-label">Student<select value={grade.studentId} required onChange={e=>setGrade(g=>({...g,studentId:e.target.value}))}><option value="">Choose a student</option>{data.members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label className="account-native-label">Assignment<select value={grade.assignmentId} required onChange={e=>setGrade(g=>({...g,assignmentId:e.target.value}))}><option value="">Choose an assignment</option>{data.assignments.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label><div className="grade-inputs">{[['score','Points earned'],['total','Points possible']].map(([key,label])=><Field key={key} label={label} value={grade[key]} onChange={value=>setGrade(g=>({...g,[key]:value}))} type="number" min={key==='total'?1:0} required/>)}</div><Field label="Feedback" value={grade.feedback} onChange={value=>setGrade(g=>({...g,feedback:value}))} maxLength={2000}/><Button type="submit" className="account-primary" isDisabled={action.busy||!data.members.length||!data.assignments.length}>Post grade <Icon type="check"/></Button></form></Card.Content></Card></div><Card className="dashboard-card"><Card.Header><Card.Title>Classroom roster</Card.Title></Card.Header><Card.Content>{data.members.length?<div className="account-table-wrap"><table><thead><tr><th>Student</th><th>Email</th><th>Submissions</th><th>Average</th></tr></thead><tbody>{data.members.map(m=><tr key={m.id}><td>{m.name}</td><td>{m.email}</td><td>{data.submissions.filter(s=>s.studentId===m.id).length}</td><td>{percent(gradeSummary(data.grades.filter(g=>g.studentId===m.id)).average)}</td></tr>)}</tbody></table></div>:<p className="account-empty">Share your classroom join code to invite your first student.</p>}</Card.Content></Card><ClassroomInsights key={"insights:"+cid} classroomId={cid} submissions={data.submissions} assignments={data.assignments} members={data.members} teacher/><TeacherActivity key={cid} classroomId={cid} assignments={data.assignments} members={data.members}/></>}
 </>;}
export function AccountPage(){const account=useAccount();if(account.loading)return <div className="account-onboarding" role="status"><p>Opening your study space…</p></div>;if(!account.user)return <section className="account-onboarding"><span className="account-step">WELCOME TO FRIPREP</span><h1>Your progress has a home.</h1><p>Sign in to save your practice and track your progress.</p><SignInButton/><Notice>{account.error}</Notice></section>;if(!account.profile)return <section className="account-onboarding"><h1>We couldn’t open your account.</h1><Notice>{account.error}</Notice><Button onPress={()=>location.reload()}>Try again</Button></section>;if(isTeacher(account.user))return <TeacherDashboard/>;if(!account.profile.mode)return <ChooseMode/>;return <StudentDashboard account={account}/>;}
if(document.getElementById('account-menu'))createRoot(document.getElementById('account-menu')).render(<AccountMenu/>);
if(document.getElementById('account-root'))createRoot(document.getElementById('account-root')).render(<AccountPage/>);

function TeacherTools(){const account=useAccount();return <TeacherPicker account={account}/>;}
if(document.getElementById('teacher-tools'))createRoot(document.getElementById('teacher-tools')).render(<TeacherTools/>);
