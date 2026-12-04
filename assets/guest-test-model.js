// A link grants one full test, never a new attempt after completion.
export const validGuestToken = value => /^[a-f0-9]{64}$/.test(value || '');
export function guestManifest(test) {
 if (!test || test.modules?.length !== 4 || test.modules.some((m,i) => m.number !== i+1 || !m.complete || !m.questionIds?.length)) throw Error('Choose a fully published practice test.');
 return {testId:test.id,title:test.title,modules:test.modules.map(m=>({number:m.number,title:m.title,minutes:m.minutes,questionIds:[...m.questionIds]}))};
}
export function guestProgress(invite,sessions) {
 const completed=[]; let draft=null;
 for(let i=0;i<4;i++) {
  const session=sessions[i];
  if(!session)break;
  if(session.status==='submitted')completed.push({answers:session.answers,stats:session.stats,events:session.events,awayCount:session.awayCount,reason:session.submitReason});
  else {draft=session;break;}
 }
 return {completed,draft,done:completed.length===4,attemptId:invite.id,completedAtMs:invite.completedAtMs||0};
}
export function guestError(error) {
 if(error?.code==='auth/operation-not-allowed'||error?.code==='auth/admin-restricted-operation')return 'Guest access is not enabled yet. Ask your teacher to enable Anonymous sign-in in Firebase Authentication.';
 if(String(error?.code).includes('permission-denied'))return 'This link has already been used in another browser, has expired, or is unavailable. If you started it, return to that same browser. Otherwise ask your teacher for a new link.';
 if(/network|unavailable/.test(error?.code||''))return 'Reconnect to the internet and try again. Your saved attempt will resume.';
 return error?.message||'The guest test could not be opened.';
}
