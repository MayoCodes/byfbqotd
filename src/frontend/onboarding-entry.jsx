import {showMobileNotice} from '../../assets/platform-gate.js';
import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.jsx';
import './friprep.css';
import {completeOnboarding} from './navigation.js';
if(!showMobileNotice()){
document.body.classList.add('onboarding-page');
createRoot(document.getElementById('root')).render(<App onComplete={completeOnboarding}/>);

}
