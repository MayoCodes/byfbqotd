import {contentFetch} from './content-fetch.js';
const USE_FIREBASE_EMULATORS=false;

import {firebaseConfig} from './firebase-config.js';
import {formatQuestionContent} from './content-format.js';
import {cleanResultExplanation} from './assignment-results.js';
import {responseMatches} from './answer-check.js';
let dailySpec,question;
const content=value=>formatQuestionContent(value,question);

function createQuizStore(sdk, db, user, clockNow = () => Date.now(), daily) {
  const {doc,collection,serverTimestamp,runTransaction,getDoc,getDocs,query,orderBy,limit,where,getCount} = sdk;
  const root=(daily.challengeCollection==='byfbEnglishDailyChallenges'?'byfbEnglishDailyChallenges':'byfbDailyChallenges')+'/'+daily.id;
  const attemptRef=doc(db,root+'/attempts/'+user.uid);
  const scoreRef=doc(db,root+'/leaderboard/'+user.uid);
  const duration=70000;
  const view=data=>{
    if(!data)return null;
    const startedAt=Math.floor(data.startedAt.toMillis());
    const deadline=startedAt+duration;
    const status=data.status==='active'&&clockNow()>=deadline?'expired':data.status;
    return {
      id:user.uid,name:data.name,status,startedAt,deadline,
      ...(data.reason?{reason:data.reason}:{}),
      ...(data.answer?{answer:data.response||data.answer,correct:data.answer===daily.correctAnswer}:{}),
      ...(data.finishedAt?{finishedAt:Math.floor(data.finishedAt.toMillis()),elapsed:data.status==='expired'?duration:Math.floor(data.finishedAt.toMillis())-startedAt}:{})
    };
  };
  async function publish(data){
    if(data?.status!=='answered'||data.answer!==daily.correctAnswer)return;
    await runTransaction(db,async tx=>{
      const existing=await tx.get(scoreRef);
      if(!existing.exists())tx.set(scoreRef,{
        name:data.name,
        elapsed:Math.floor(data.finishedAt.toMillis())-Math.floor(data.startedAt.toMillis()),
        finishedAt:data.finishedAt
      });
    });
  }
  async function readAttempt(){
    const snapshot=await getDoc(attemptRef);
    const data=snapshot.exists()?snapshot.data():null;
    // A lost response or closed tab can interrupt the second write. The immutable
    // attempt still contains both server timestamps; resume publishing on read.
    await publish(data);
    return {attempt:view(data)};
  }
  async function act(data){
    if(data.action==='get')return readAttempt();
    const created=await runTransaction(db,async tx=>{
      const snapshot=await tx.get(attemptRef);
      if(!snapshot.exists()){
        if(data.action==='start'){tx.set(attemptRef,{name:user.displayName||'Reader',status:'active',startedAt:serverTimestamp()});return true;}
        return false;
      }
      const current=snapshot.data();
      if(current.status!=='active'||data.action==='start')return;
      if(data.action==='invalidate'){
        tx.update(attemptRef,{status:'invalid',reason:String(data.reason||'You left the quiz.').slice(0,180),finishedAt:serverTimestamp()});
      }else if(data.action==='answer'){
        if(typeof data.answer!=='string'||!data.answer.trim()||data.answer.length>200)throw new Error('Enter a valid answer.');
        const normalized=question.options.length?data.answer:responseMatches(data.answer,daily.correctAnswer)?daily.correctAnswer:'incorrect:'+data.answer.slice(0,180);
        // Firestore rules check the actual server request time against startedAt.
        // No score or client timestamp is accepted in this write.
        tx.update(attemptRef,{status:'answered',answer:normalized,response:data.answer,finishedAt:serverTimestamp()});
      }else throw new Error('Unknown attempt action.');
    });
    const result=await readAttempt();
    if(created){result.attempt.status='active';result.serverNow=result.attempt.startedAt;}
    return result;
  }
  async function leaderboard(){
    const ownAttempt=await getDoc(attemptRef);
    if(ownAttempt.exists())await publish(ownAttempt.data());
    const scores=collection(db,root+'/leaderboard');
    const [top,own]=await Promise.all([
      getDocs(query(scores,orderBy('elapsed','asc'),limit(100))),getDoc(scoreRef)
    ]);
    let previous=null,rank=0;
    const rows=top.docs.map((row,index)=>{
      const data=row.data();if(data.elapsed!==previous)rank=index+1;previous=data.elapsed;
      return {name:data.name,elapsed:data.elapsed,rank,isYou:row.id===user.uid};
    });
    let ownRank=null;
    if(own.exists()){
      const count=await getCount(query(scores,where('elapsed','<',own.data().elapsed)));
      ownRank=count.data().count+1;
    }
    return {rows,ownRank};
  }
  return async function callDatabase(name,data={}){
    if(name==='byfbAttempt')return act(data);
    if(name==='byfbLeaderboard')return leaderboard();
    throw new Error('Unknown database action.');
  };
}

const DURATION=70000;
const app=document.querySelector('#app'), modal=document.querySelector('#board-dialog');
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=ms=>(ms/1000).toFixed(2)+'s';
let attempt=null, selected=null, ticker, departureTimer, departureReason;
let signedInUser=null, signInGoogle=null;
let connected=false, storageOK=true, connectionError='', callCloud, key, starting=false, submitting=false, reconciling=false, departedDuringStart=false;
let serverAnchor=Date.now(), perfAnchor=performance.now();
const now=()=>serverAnchor+performance.now()-perfAnchor;
function persist(){try{if(key)localStorage.setItem(key,JSON.stringify(attempt));return true;}catch{return false;}}
function rememberDeparture(reason){
  if(starting){departedDuringStart=true;try{localStorage.setItem(key,JSON.stringify({pendingInvalid:true,reason}));}catch{}}
}
function adopt(response){
  const pending=attempt?.pendingInvalid, reason=attempt?.reason;
  attempt=response.attempt;
  if(pending&&attempt?.status==='active')attempt={...attempt,status:'invalid',reason,pendingInvalid:true};
  persist();
}
function displayAttempt(){
  clearInterval(ticker);
  if(!attempt){welcome();return;}
  if(attempt.status==='active')renderQuiz();else renderResult();
}
function friendly(error){
  const code=String(error?.code||'');
  if(code.includes('popup-closed-by-user'))return 'Sign-in was canceled. Try again when you are ready.';
  if(code.includes('popup-blocked'))return 'Allow pop-ups for this site, then tap Sign in with Google again.';
  if(code.includes('cancelled-popup-request'))return 'A sign-in window is already open. Please complete it.';
  if(code.includes('operation-not-allowed'))return 'Google sign-in is not enabled for this quiz yet.';
  if(code.includes('unauthorized-domain'))return 'This website domain has not been authorized in Firebase yet.';
  if(code.includes('invalid-api-key'))return 'The Firebase configuration is not valid yet.';
  if(code.includes('permission-denied'))return 'Firestore denied access. Publish the included firestore.rules in Firebase Console → Firestore Database → Rules, then retry. Late quiz answers are also rejected.';
  if(code.includes('resource-exhausted'))return 'The free database quota has been reached. Please try again later.';
  if(code.includes('unavailable')||code.includes('network-request-failed'))return 'The database request failed. Check your connection or whether a browser extension/VPN is blocking Firestore, then try again.';
  if(code.includes('not-found')||code.includes('failed-precondition'))return 'Create the default Firestore database for this Firebase project, publish firestore.rules, then retry.';
  return 'Could not complete the database request. Please try again.';
}
async function reconnectAttempt(){
  if(!callCloud||reconciling||submitting)return;
  reconciling=true;
  try{
    const response=attempt?.pendingInvalid
      ?await callCloud('byfbAttempt',{action:'invalidate',reason:attempt.reason})
      :await callCloud('byfbAttempt',{action:'get'});
    adopt(response);
    if(attempt?.pendingInvalid)adopt(await callCloud('byfbAttempt',{action:'invalidate',reason:attempt.reason}));
    displayAttempt();
  }catch(error){
    const target=document.querySelector('#submit-error')||document.querySelector('#sync-error');
    if(target)target.textContent=friendly(error)+' Your original deadline is unchanged.';
  }finally{reconciling=false;}
}
function invalidate(reason){
  rememberDeparture(reason);
  if(!attempt||attempt.status!=='active'||submitting)return;
  attempt={...attempt,status:'invalid',reason,pendingInvalid:true};persist();renderResult();
  void reconnectAttempt();
}
async function submitAnswer(){
  if(!selected||submitting||attempt?.status!=='active')return;
  // Attempt the request: navigator.onLine can be false on a working network.
  submitting=true;
  const button=document.querySelector('#submit');button.disabled=true;button.textContent='Checking your answer…';
  document.querySelectorAll('.choice').forEach(b=>b.disabled=true);
  try{adopt(await callCloud('byfbAttempt',{action:'answer',answer:selected}));displayAttempt();}
  catch(error){
    // A lost response may have followed a successful write. Reconcile instead
    // of grading locally, resetting the deadline, or manufacturing a score.
    try{adopt(await callCloud('byfbAttempt',{action:'get'}));displayAttempt();}
    catch{button.textContent='Retry submission';button.disabled=false;document.querySelector('#submit-error').textContent=friendly(error)+' Retrying will not reset the timer.';}
  }finally{submitting=false;}
}
async function start(name,button){
  if(starting||!connected)return;
  if(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now()))!==dailySpec.date){location.reload();return;}
  starting=true;departedDuringStart=false;button.disabled=true;button.textContent='Starting…';
  try{
    const sent=performance.now();
    const response=await callCloud('byfbAttempt',{action:'start',name});
    if(Number.isFinite(response.serverNow)){
      serverAnchor=response.serverNow+(performance.now()-sent)/2;perfAnchor=performance.now();
      localStorage.setItem(key+':clock-offset',String(serverAnchor-Date.now()));
    }
    adopt(response);
    if(attempt?.status==='active'&&(departedDuringStart||document.hidden)){
      attempt={...attempt,status:'invalid',reason:'You left the page while the challenge was starting.',pendingInvalid:true};persist();
      starting=false;await reconnectAttempt();
    }else displayAttempt();
  }catch(error){const target=document.querySelector('#entry-error');if(target)target.textContent=friendly(error);button.disabled=false;button.textContent='Try starting again';}
  finally{starting=false;}
}
function tick(){
  if(attempt?.status!=='active')return;
  const ms=Math.max(0,attempt.deadline-now()), seconds=Math.ceil(ms/1000);
  const clock=document.querySelector('#clock');if(!clock)return;
  clock.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  document.querySelector('.timer').classList.toggle('urgent',seconds<=15);
  document.querySelector('#progress-fill').style.width=(100*ms/DURATION)+'%';
  if(ms===0){
    document.querySelector('#submit').disabled=true;
    // The server decides expiry. Keep the page locked while reconciling.
    clearInterval(ticker);
    document.querySelector('#submit-error').innerHTML='Time has ended. <button class="text-btn" id="check-status">Check saved result</button>';
    document.querySelector('#check-status').onclick=reconnectAttempt;
    void reconnectAttempt();
  }
}
async function fetchLeaderboard(target,updateResult=false){
  target.innerHTML='<p class="board-loading">Loading shared rankings…</p>';
  try{
    const result=await callCloud('byfbLeaderboard');
    target.innerHTML=result.rows.length?result.rows.map(row=>`<div class="board-row ${row.isYou?'you':''}"><span>#${row.rank}</span><strong>${escape(row.name)}${row.isYou?' · you':''}</strong><time>${time(row.elapsed)}</time></div>`).join(''):'<div class="board-empty"><span class="board-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M9 20h6M9 17h6"/></svg></span><p>Be the first!</p></div>';
    if(result.ownRank && !result.rows.some(r=>r.isYou) && attempt?.correct)target.innerHTML+=`<div class="board-row you"><span>#${result.ownRank}</span><strong>${escape(attempt.name)} · you</strong><time>${time(attempt.elapsed)}</time></div>`;
    if(updateResult){const rank=document.querySelector('#own-rank');if(rank)rank.textContent=result.ownRank?'#'+result.ownRank:'—';}
  }catch(error){target.innerHTML=`<p class="error">${escape(friendly(error))}</p><button class="text-btn" id="retry-board">Retry rankings</button>`;target.querySelector('#retry-board').onclick=()=>fetchLeaderboard(target,updateResult);if(updateResult){const rank=document.querySelector('#own-rank');if(rank)rank.textContent='—';}}
}
function board(){
  if(!connected)return;
  if(attempt?.status==='active'||starting)invalidate('You opened the leaderboard during the challenge.');
  if(!modal.open)modal.showModal();
  void fetchLeaderboard(document.querySelector('#board-content'));
}
function renderResult(){
 clearInterval(ticker);const valid=attempt.status==='answered',correct=valid&&attempt.correct;
 const title=correct?'Good thinking, '+escape(attempt.name)+'.':attempt.status==='invalid'?'Your attempt is invalid.':attempt.status==='expired'?'Time’s up, '+escape(attempt.name)+'.':'A little off this time.';
 const key=question.correctAnswer,explanation=cleanResultExplanation(question.explanation);
 app.innerHTML=`<section class="result"><p class="eyebrow">${escape(dailySpec.date)} · DAILY CHALLENGE</p><h1>${title}</h1><p class="muted">${correct?'Your answer is correct.':valid?'Your answer: '+escape(attempt.answer)+'.':attempt.status==='expired'?'The 70-second window has ended.':escape(attempt.reason||'You left the challenge page.')}</p><div class="score-ring"><strong id="own-rank">${correct?'…':'—'}</strong><span>${correct?'on today’s leaderboard':'not ranked'}</span></div>${valid?`<div class="result-stats"><div><b>${time(attempt.elapsed)}</b><span>Your answer time</span></div><div><b>${correct?'Correct':'Incorrect'}</b><span>Your result</span></div></div>`:''}<div class="answer-box"><h3>Correct answer: ${content(key)}</h3>${question.options.length?`<p>${content(question.options['ABCD'.indexOf(key)])}</p>`:''}<div style="margin-top:14px">${explanation?content(explanation):'An explanation is not available for this question.'}</div></div><button class="primary" id="view-board">See today’s leaderboard</button><p class="lock-note">Your attempt for today is saved. A new question and attempt open at midnight Eastern time.</p><p id="sync-error" class="error" role="alert">${attempt.pendingInvalid?'Saving the invalidation. It will retry when you reconnect.':''}</p><button class="text-btn" id="retry-sync" ${attempt.pendingInvalid?'':'hidden'}>Retry saving invalidation</button><div id="result-board"></div><p class="local-note">Today’s rankings · Correct answers ranked by server-recorded time. Equal times share a place.</p></section>`;
 document.querySelector('#view-board').onclick=board;document.querySelector('#retry-sync').onclick=reconnectAttempt;if(correct)void fetchLeaderboard(document.querySelector('#result-board'),true);window.scrollTo({top:0,behavior:'instant'});
}
function welcome(){
  if(!signedInUser){
    app.innerHTML=`<section class="signin-screen"><div class="signin-content"><button class="primary google-signin" id="google-login" ${signInGoogle&&storageOK?'':'disabled'}><span class="google-icon" aria-hidden="true"><svg viewBox="0 0 48 48" width="20" height="20"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65Z"/><path fill="#FBBC05" d="M10.53 28.59A14.41 14.41 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.87 23.87 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg></span>Sign in with Google <span class="signin-arrow" aria-hidden="true"><svg class="icon icon-arrow-right removed-arrow" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></span></button><p id="signin-error" class="error" role="alert">${escape(connectionError)}</p></div></section>`;
    document.querySelector('#google-login').onclick=async()=>{
      const button=document.querySelector('#google-login');button.disabled=true;
      document.querySelector('#signin-error').textContent='';
      try{await signInGoogle();}catch(error){const target=document.querySelector('#signin-error');if(target)target.textContent=friendly(error);if(document.contains(button))button.disabled=false;}
    };
    return;
  }
  app.innerHTML=`<section class="rules-screen"><form class="entry" id="entry"><div class="spark" aria-hidden="true"><svg class="icon icon-sparkle" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3c1 5.5 3.5 8 9 9-5.5 1-8 3.5-9 9-1-5.5-3.5-8-9-9 5.5-1 8-3.5 9-9Z"/></svg></div><h2>Ready, ${escape(signedInUser.displayName||'reader')}?</h2><p class="muted">${escape(dailySpec.date)} · A Hard English question every day at midnight Eastern.</p><div class="rules"><div class="rules-title">Before the clock starts</div><div class="rule"><span><svg class="icon icon-clock" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span><div>You have <b>1 minute, 10 seconds.</b> Reloading does not reset the timer.</div></div><div class="rule"><div>Stay on this page. Switching tabs, hiding the page, or leaving this window invalidates your attempt.</div></div><div class="rule"><span><svg class="icon icon-no-camera" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="m8 6 2-3h4l2 3M3 3l18 18"/></svg></span><div>No screenshots or screen recording.</div></div></div><label class="consent"><input id="agree" type="checkbox" required><span>I understand. My Google name and correct answer time will appear on the leaderboard.</span></label><button class="primary" type="submit" ${connected&&storageOK?'':'disabled'}>Start my 70 seconds <span aria-hidden="true"><svg class="icon icon-arrow-right removed-arrow" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></span></button><p id="entry-error" class="error" role="alert">${escape(connectionError)}</p></form></section>`;
  document.querySelector('#entry').onsubmit=e=>{e.preventDefault();void start((signedInUser.displayName||'Reader').slice(0,40),document.querySelector('#entry button[type=submit]'));};
}
function renderQuiz(){
 const typed=!question.options.length;
 app.innerHTML=`<div class="quiz-top"><div class="progress"><div class="progress-label"><span>${escape(dailySpec.date)}</span><b>1 / 1</b></div><div class="track"><div id="progress-fill"></div></div></div><div class="timer" role="timer" aria-label="Time remaining"><strong id="clock">01:10</strong></div></div><section class="quiz-grid"><article class="passage"><p class="eyebrow">${escape([question.subject,question.skill].filter(Boolean).join(' · '))}</p><h1>Today’s English challenge.</h1><div class="passage-text">${content(question.passage||question.prompt)}</div><p class="source">FROM THE FRIPREP QUESTION BANK</p></article><section class="question"><p class="eyebrow">QUESTION 01</p>${question.passage?`<h2 id="question-label">${content(question.prompt)}</h2>`:'<h2 id="question-label">Your answer</h2>'}${typed?'<label for="daily-response">Enter a number or fraction</label><input type="text" id="daily-response" inputmode="decimal" maxlength="200" autocomplete="off" placeholder="Your answer">':`<div class="choices" role="radiogroup" aria-labelledby="question-label">${question.options.map((value,i)=>`<button class="choice" role="radio" aria-checked="false" data-value="${'ABCD'[i]}"><span class="letter">${'ABCD'[i]}</span><span>${content(value)}</span><span class="choice-check" aria-hidden="true"></span></button>`).join('')}</div>`}<div class="submit-row"><button class="primary" id="submit" disabled>Lock in my answer</button></div><p id="submit-error" class="error" role="alert"></p><p class="quiz-fine">One answer. Make it yours.</p></section></section>`;
 selected=null;if(typed)document.querySelector('#daily-response').oninput=event=>{selected=event.target.value.trim();document.querySelector('#submit').disabled=!selected;};
 document.querySelectorAll('.choice').forEach((button,i,list)=>{button.onclick=()=>{if(attempt?.status!=='active'||submitting)return;if(now()>=attempt.deadline){tick();return;}selected=button.dataset.value;list.forEach(b=>{b.classList.toggle('selected',b===button);b.setAttribute('aria-checked',String(b===button));});document.querySelector('#submit').disabled=false;};button.onkeydown=e=>{if(['ArrowDown','ArrowRight','ArrowUp','ArrowLeft'].includes(e.key)){e.preventDefault();const n=(i+(['ArrowDown','ArrowRight'].includes(e.key)?1:-1)+list.length)%list.length;list[n].focus();list[n].click();}};});document.querySelector('#submit').onclick=submitAnswer;clearInterval(ticker);tick();if(attempt?.status==='active'&&now()<attempt.deadline)ticker=setInterval(tick,100);
}


document.querySelector('#board-link').onclick=board;
document.querySelector('#question-bank-link').onclick=()=>invalidate('You left the quiz for the question bank.');
document.querySelector('#close-board').onclick=()=>modal.close();
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();}});
function scheduleDeparture(reason){
  if(submitting)return;
  if(attempt?.status!=='active'&&!starting)return;
  departureReason=reason;clearTimeout(departureTimer);
  departureTimer=setTimeout(()=>{const reason=departureReason;departureReason=null;invalidate(reason);},150);
}
function finishDeparture(){if(departureReason){clearTimeout(departureTimer);const reason=departureReason;departureReason=null;invalidate(reason);}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)scheduleDeparture('You switched tabs or hid the challenge page.');else finishDeparture();});
window.addEventListener('blur',()=>scheduleDeparture('You left the challenge window.'));
window.addEventListener('focus',finishDeparture);
window.addEventListener('pagehide',()=>{clearTimeout(departureTimer);departureReason=null;rememberDeparture('You left while starting the challenge.');if(attempt?.status==='active'){attempt.leftAt=Date.now();persist();}});
window.addEventListener('pageshow',e=>{if(e.persisted)invalidate('You left and reopened the challenge page.');});
window.addEventListener('online',()=>void reconnectAttempt());
window.addEventListener('storage',e=>{if(e.key===key&&attempt?.status==='active'&&!submitting){try{const other=JSON.parse(e.newValue);if(other?.pendingInvalid)invalidate(other.reason);else if(other?.status!=='active')void reconnectAttempt();}catch{}}});
let channel;
async function initialize(){
  app.innerHTML='<section class="result"><p class="eyebrow">Friprep</p><h2>Getting your challenge ready…</h2></section>';
  document.querySelector('#board-link').disabled=true;
  try{
    localStorage.setItem('byfb:probe','1');localStorage.removeItem('byfb:probe');
  }catch{storageOK=false;connectionError='Enable browser storage to preserve your attempt.';welcome();return;}
  if(!firebaseConfig.apiKey||!firebaseConfig.projectId||!firebaseConfig.appId){connectionError='This quiz is not connected yet. Please check back once the host has finished setup.';welcome();return;}
  try{
    const dailyResponse=await contentFetch('/api/daily',{cache:'no-store'});if(!dailyResponse.ok)throw Error('The daily question could not be loaded.');dailySpec=await dailyResponse.json();question=dailySpec.question;serverAnchor=dailySpec.serverNow;perfAnchor=performance.now();
    const base='https://www.gstatic.com/firebasejs/13.2.0/';
    const [{initializeApp},{getAuth,setPersistence,browserLocalPersistence,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,connectAuthEmulator},firestore]=await Promise.all([
      import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore-lite.js')
    ]);
    const firebaseApp=initializeApp(firebaseConfig),auth=getAuth(firebaseApp);
    const db=firestore.getFirestore(firebaseApp);
    if(USE_FIREBASE_EMULATORS&&['localhost','127.0.0.1'].includes(location.hostname)){
      connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
      firestore.connectFirestoreEmulator(db,'127.0.0.1',8080);
    }
    await setPersistence(auth,browserLocalPersistence);await auth.authStateReady();
    async function loadAccount(user){
    signedInUser=user;
    key='byfb:'+firebaseConfig.projectId+':daily:'+(dailySpec.poolId||'main')+':'+dailySpec.id+':'+user.uid;
    callCloud=createQuizStore(firestore,db,user,now,dailySpec);
    // No clock document or preflight write is needed for sign-in.
    const offset=Number(localStorage.getItem(key+':clock-offset')||0);
    const calibrated=now();serverAnchor=localStorage.getItem(key+':clock-offset')!==null?Date.now()+(Number.isFinite(offset)?offset:0):calibrated;perfAnchor=performance.now();
    const saved=JSON.parse(localStorage.getItem(key)||'null');
    const left=saved?.leftAt&&performance.getEntriesByType('navigation')[0]?.type!=='reload';
    if(saved?.pendingInvalid||left){
      adopt(await callCloud('byfbAttempt',{action:'invalidate',reason:saved.reason||'You left and reopened the challenge page.'}));
    }else adopt(await callCloud('byfbAttempt',{action:'get'}));
    connected=true;document.querySelector('#board-link').disabled=false;
    if('BroadcastChannel' in window){
      channel=new BroadcastChannel(key);
      channel.onmessage=e=>{if(e.data==='hello'&&(attempt?.status==='active'||starting))invalidate('The challenge was opened in another tab.');};
      channel.postMessage('hello');
    }
    displayAttempt();
    }
    signInGoogle=async()=>{
      const provider=new GoogleAuthProvider();
      provider.setCustomParameters({prompt:'select_account'});
      const result=await signInWithPopup(auth,provider);
      await loadAccount(result.user);
    };
    if(auth.currentUser?.providerData.some(provider=>provider.providerId==='google.com'))await loadAccount(auth.currentUser);
    else welcome();
    const initialAccount=auth.currentUser?.uid||null;
    onAuthStateChanged(auth,user=>{if((user?.uid||null)!==initialAccount)location.reload();});
  }catch(error){
    console.error('Friprep connection failed:',error.code||error.message);
    app.innerHTML=`<section class="result"><p class="eyebrow">CONNECTION NEEDED</p><h2>We couldn’t load your challenge.</h2><p class="error">${escape(friendly(error))}</p><p class="muted">No new attempt was started. A previous attempt, if any, keeps its original deadline.</p><button class="primary" id="retry-connect">Try again</button></section>`;
    document.querySelector('#retry-connect').onclick=()=>location.reload();
  }
}
void initialize();

