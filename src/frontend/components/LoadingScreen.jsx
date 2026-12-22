import React from 'react';
import '../../../assets/site-loader.css';

export default function LoadingScreen(){
 return <div className="friprep-loader" role="status" aria-live="polite" aria-busy="true">
  <div className="friprep-loader-content">
   <div className="friprep-loader-emblem" aria-hidden="true"><span className="friprep-loader-ring"/><img src="/assets/friprep-mark.svg" width="51" height="51" alt=""/></div>
   <span className="friprep-loader-wordmark" aria-hidden="true">friprep</span>
   <span className="friprep-loader-dots" aria-hidden="true"><i/><i/><i/></span>
   <span className="friprep-loader-label">Loading Friprep</span>
  </div>
 </div>;
}
