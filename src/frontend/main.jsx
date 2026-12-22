import React from 'react';
import {showMobileNotice} from '../../assets/platform-gate.js';
import {createRoot} from 'react-dom/client';
import '../../assets/heroui.css';
import '../../assets/account.css';
import '../../assets/classroom-insights.css';
import '../../assets/content-format.css';
import '../../assets/reading-highlights.css';
import '../../assets/desmos-panel.css';
import QuestionBank from './question-bank/QuestionBank.jsx';
import StudyPages from './study/StudyPages.jsx';
import SignIn from './study/SignIn.jsx';
import StudySpace from './study/StudySpace.jsx';
import MembershipPage from './study/MembershipPage.jsx';
import {MembershipProvider,UpgradeButton} from './membership.jsx';
import MembershipGate from './MembershipGate.jsx';
import {enterOnboarding} from './navigation.js';
import './frontend.css';
class Boundary extends React.Component{state={error:null};static getDerivedStateFromError(error){return {error};}render(){if(this.state.error)return <main className="frontend-fallback"><h1>Your study space needs a reload.</h1><p>Your saved questions, assignments, and test attempts remain available.</p><button onClick={()=>location.reload()}>Reload page</button><a href="/dashboard">Open study space</a></main>;return this.props.children;}}
const path=location.pathname.replace(/\.html$/,'').replace(/\/$/,'')||'/';
if(!showMobileNotice()&&!enterOnboarding()){
 document.body.classList.add('question-bank-page');
 const noGate=['/billing','/sign-in','/signin','/login','/choose-access'].includes(path);
 const Page=path==='/billing'?<MembershipPage/>:path==='/question-bank'?<QuestionBank/>:['/tests','/daily-challenge'].includes(path)?<StudyPages page={path}/>:noGate?<SignIn/>:<StudySpace/>;
 createRoot(document.getElementById('root')).render(<Boundary><MembershipProvider><MembershipGate required={!noGate} allowNoPlan={path==='/daily-challenge'}>{Page}</MembershipGate>{path!=='/billing'&&!noGate&&<UpgradeButton/>}</MembershipProvider></Boundary>);
}
