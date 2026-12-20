// Device detection intentionally does not classify a narrow desktop window as a phone.
export function isMobilePlatform(device=globalThis.navigator){
 if(!device)return false;
 return device.userAgentData?.mobile===true
  || /Android|iPhone|iPad|iPod|IEMobile|Opera Mini/i.test(device.userAgent||'')
  || /Macintosh/i.test(device.userAgent||'')&&Number(device.maxTouchPoints)>1;
}
export function showMobileNotice(){
 if(!isMobilePlatform())return false;
 document.title='Mobile coming soon · Friprep';
 const style=document.createElement('link');style.rel='stylesheet';style.href='/assets/platform.css';document.head.append(style);
 document.documentElement.classList.add('mobile-platform-html');
 document.body.className='mobile-platform-page';
 const screen=document.createElement('main');screen.className='mobile-platform-notice';
 screen.innerHTML='<a class="mobile-platform-brand" href="/" aria-label="Friprep home"><img src="/assets/friprep-mark.svg" width="32" height="32" alt="">friprep</a><section aria-labelledby="mobile-platform-title"><span class="mobile-platform-icon" aria-hidden="true"><img src="/assets/icons/lucide/monitor.svg" width="38" height="38" alt=""></span><p class="mobile-platform-eyebrow">A LITTLE MORE ROOM TO PREPARE</p><h1 id="mobile-platform-title">Mobile platform<br>coming soon.</h1><p>For now, try Friprep on a desktop or laptop.</p><small>Your account and saved progress will be waiting for you there.</small></section><footer>Small steps. Higher places.</footer>';
 document.body.replaceChildren(screen);return true;
}
