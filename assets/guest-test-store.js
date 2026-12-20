import {firebaseConfig} from './firebase-config.js';
import {validGuestToken,guestProgress,guestError} from './guest-test-model.js';
let sdk,auth,db,boot;
const now=()=>sdk.serverTimestamp();
const linkRef=id=>sdk.doc(db,'friprepGuestTests',id);
const moduleRef=(id,index)=>sdk.doc(db,'friprepGuestTests',id,'modules',String(index));
// Separate persistence keeps a guest session from signing a teacher/student out.
async function connect(){return boot??=(async()=>{
 const base='https://www.gstatic.com/firebasejs/13.2.0/';
 const [app,authSDK,firestore]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
 sdk={...authSDK,...firestore};const instance=app.getApps().find(a=>a.name==='friprep-guest')||app.initializeApp(firebaseConfig,'friprep-guest');
 auth=sdk.getAuth(instance);db=sdk.getFirestore(instance);await sdk.setPersistence(auth,sdk.browserLocalPersistence);await auth.authStateReady();
 if(!auth.currentUser)await sdk.signInAnonymously(auth);
 })().catch(error=>{boot=null;throw Error(guestError(error));});}
const sessionData=snap=>{const v=snap.data();return v?{...v,startedAtMs:v.startedAt.toMillis(),clockAtMs:v.clockAt.toMillis(),deadlineMs:v.startedAt.toMillis()+v.durationSeconds*1000}:null;};
export async function openGuestTest(id){
 if(!validGuestToken(id))throw Error('This guest test link is incomplete. Ask your teacher for the full link.');
 await connect();
 try{
  const snap=await sdk.getDocFromServer(linkRef(id));if(!snap.exists())throw Error('This guest test link was not found.');
  const invite={id,...snap.data(),completedAtMs:snap.data().completedAt?.toMillis?.()||0};
  if(invite.status==='unused'&&invite.expiresAt.toMillis()<=Date.now())throw Error('This unused link has expired. Ask your teacher for a new one.');
  if(invite.status!=='unused'&&invite.claimedBy!==auth.currentUser.uid)throw Error('This link was already started in another browser. Each link allows one attempt.');
  const sessions=invite.status==='unused'?[]:await Promise.all([0,1,2,3].map(async i=>sessionData(await sdk.getDocFromServer(moduleRef(id,i)))));
  return {invite,progress:guestProgress(invite,sessions),uid:auth.currentUser.uid};
 }catch(error){throw Error(guestError(error));}
}
export async function beginGuestModule(id,index,name){
 await connect();const target=moduleRef(id,index);
 await sdk.runTransaction(db,async tx=>{
  const invitation=await tx.get(linkRef(id)),invite=invitation.data();
  if(!invite||invite.status==='completed'||invite.status==='revoked')throw Error('This link cannot start another attempt.');
  // Unclaimed module documents cannot be read until the invitation is claimed.
  const existing=invite.status==='unused'?null:await tx.get(target);
  if(existing?.exists())return;
  if(invite.status==='unused'){
   if(index!==0||!name?.trim())throw Error('Enter your name before starting.');
   tx.update(linkRef(id),{status:'claimed',claimedBy:auth.currentUser.uid,guestName:name.trim().slice(0,80),claimedAt:now()});
  }
  const m=invite.modules[index];if(!m)throw Error('This module is unavailable.');
  tx.set(target,{status:'active',startedAt:now(),clockAt:now(),durationSeconds:m.minutes*60,questionIds:m.questionIds,answers:{},stats:{},marked:[],eliminated:{},events:[],awayCount:0,lastQuestionId:m.questionIds[0],revision:0});
 });
 let snap=await sdk.getDocFromServer(target);
 if(snap.data().status==='active'){await sdk.updateDoc(target,{clockAt:now()});snap=await sdk.getDocFromServer(target);}
 return {session:sessionData(snap),serverNowMs:snap.data().clockAt.toMillis()};
}
export async function saveGuestModule(id,index,checkpoint){
 const target=moduleRef(id,index);
 await sdk.runTransaction(db,async tx=>{const value=(await tx.get(target)).data();if(value.status!=='active')return;tx.update(target,{answers:checkpoint.answers,stats:checkpoint.stats,marked:checkpoint.marked,eliminated:checkpoint.eliminated,events:checkpoint.events,awayCount:checkpoint.awayCount,lastQuestionId:checkpoint.lastQuestionId,revision:value.revision+1,clockAt:now()});});
}
export async function finishGuestModule(id,index,checkpoint,reason){
 const target=moduleRef(id,index);
 await sdk.runTransaction(db,async tx=>{
  const value=(await tx.get(target)).data();if(value.status==='submitted')return;
  tx.update(target,{...(reason==='time-expired'?{}:{answers:checkpoint.answers,marked:checkpoint.marked,eliminated:checkpoint.eliminated}),stats:checkpoint.stats,events:checkpoint.events,awayCount:checkpoint.awayCount,lastQuestionId:checkpoint.lastQuestionId,status:'submitted',submitReason:reason,submittedAt:now(),clockAt:now(),revision:value.revision+1});
  if(index===3)tx.update(linkRef(id),{status:'completed',completedAt:now()});
 });
 return openGuestTest(id);
}

export async function guestQuestionBank(id){await connect();const response=await fetch('/practice-test-questions.json?'+new URLSearchParams({guest:id}),{cache:'no-store',headers:{Authorization:'Bearer '+await auth.currentUser.getIdToken()}});const value=await response.json();if(!response.ok)throw Error(value.error||'Your guest questions could not be loaded.');return value;}
