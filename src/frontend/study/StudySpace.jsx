import React from 'react';
import {StudyHeader,StudyFooter} from './StudyShell.jsx';
import {AccountPage} from '../../account-app.jsx';
import {useAccount} from '../account.js';
import SignIn from './SignIn.jsx';
export default function StudySpace(){
 const account=useAccount();
 if(!account.loading&&!account.user)return <SignIn/>;
 return <div className="qb"><StudyHeader active="/dashboard"/><main className="frontend-dashboard legacy-account">{account.loading?<p role="status">Opening your study space…</p>:<AccountPage/>}</main><StudyFooter/></div>;
}
