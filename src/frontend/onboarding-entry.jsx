import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.jsx';
import './friprep.css';
import {completeOnboarding} from './navigation.js';
document.body.classList.add('onboarding-page');
createRoot(document.getElementById('root')).render(<App onComplete={completeOnboarding}/>);
