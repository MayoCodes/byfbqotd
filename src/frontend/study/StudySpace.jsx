import React from 'react';
import {StudyHeader,StudyFooter} from './StudyShell.jsx';
import {AccountPage} from '../../account-app.jsx';
export default function StudySpace(){return <div className="qb"><StudyHeader active="/dashboard"/><main className="frontend-dashboard legacy-account"><AccountPage/></main><StudyFooter/></div>;}
