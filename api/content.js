import {identity,readUserDocument} from '../server/firebase.js';
import {membershipConfig,requireStudentAccess} from '../server/access.js';
import {ApiError,sendError} from '../server/errors.js';
import {library,catalog,questionMetadata} from '../server/content-library.js';
import {betaQuestions,betaTestAllowed} from '../assets/membership-model.js';
import {assignmentVisibleTo} from '../assets/assignment-audience.js';
export function createContentHandler({configFor=membershipConfig,identify=identity,authorize=requireStudentAccess,readFor=readUserDocument,loadLibrary=library,loadCatalog=catalog}={}){return async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Authorization');if(req.method!=='GET')return res.status(405).json({error:'Use GET.'});
 try{
  const params=new URL(req.url,'http://local').searchParams,kind=params.get('dataset');if(!['bank','practice'].includes(kind))throw new ApiError(400,'Choose a question library.');
  const config=await configFor(),data=loadLibrary(kind);if(!config.enabled)return res.status(200).json(data);
  const guestId=params.get('guest'),user=await identify(req,{anonymous:!!guestId});
  if(guestId){
   if(kind!=='practice'||!/^[a-f0-9]{64}$/.test(guestId))throw new ApiError(400,'Invalid guest test link.');
   const invite=await readFor(user,'friprepGuestTests/'+guestId);
   if(!invite||invite.status==='revoked'||invite.status==='unused'&&invite.expiresAt.toMillis()<=Date.now())throw new ApiError(410,'This guest link is unavailable.');
   if(invite.status!=='unused'&&invite.claimedBy!==user.uid)throw new ApiError(403,'This guest test was started in another browser.');
   const ids=new Set(invite.modules.flatMap(m=>m.questionIds)),complete=invite.status==='completed';
   const questions=data.questions.filter(q=>ids.has(q.id)).map(q=>{if(complete)return q;const {correctAnswer,explanation,...question}=q;return question;});
   return res.status(200).json({...data,questions});
  }
  const access=await authorize(user,config);
  if(kind==='bank'&&params.get('assignment')&&params.get('classroom')){
   const classroom=params.get('classroom'),assignment=params.get('assignment');if(!/^[A-Za-z0-9_-]{1,100}$/.test(classroom)||!/^[A-Za-z0-9_-]{1,100}$/.test(assignment))throw new ApiError(400,'Invalid assignment.');
   const [task,member]=await Promise.all([readFor(user,`friprepClassrooms/${classroom}/assignments/${assignment}`),readFor(user,`friprepClassrooms/${classroom}/members/${user.uid}`)]);
   if(!task||access.tier!=='teacher'&&(!member||!assignmentVisibleTo(task,user.uid)))throw new ApiError(403,'This assignment is not available to your account.');
   const ids=new Set(task.questionIds);return res.status(200).json({...data,questions:data.questions.filter(q=>ids.has(q.id))});
  }
  if(access.tier!=='beta'){
   const test=params.get('test');if(kind==='practice'&&test){const value=loadCatalog().find(t=>t.id===test);if(!value)throw new ApiError(404,'This test is unavailable.');const ids=new Set(value.modules.flatMap(m=>m.questionIds));return res.status(200).json({...data,questions:data.questions.filter(q=>ids.has(q.id))});}
   return res.status(200).json(data);
  }
  if(kind==='bank'){
   const selected=betaQuestions(data.questions,data.betaQuestionIds),ids=new Set(selected.map(q=>q.id));
   return res.status(200).json({...data,questions:params.get('purpose')==='analytics'?data.questions.map(q=>ids.has(q.id)?q:questionMetadata(q)):selected});
  }
  const testId=params.get('test');if(testId&&!betaTestAllowed(testId))throw new ApiError(403,'Beta includes Tests 4–9. Full access unlocks this test.','full-access-required');
  const allowed=loadCatalog().filter(t=>betaTestAllowed(t.id)&&(!testId||t.id===testId)),ids=new Set(allowed.flatMap(t=>t.modules.flatMap(m=>m.questionIds)));
  return res.status(200).json({...data,questions:params.get('purpose')==='analytics'?data.questions.map(q=>ids.has(q.id)?q:questionMetadata(q)):data.questions.filter(q=>ids.has(q.id))});
 }catch(error){return sendError(res,error);}
};}
export default createContentHandler();
