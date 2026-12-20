const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),esbuild=require('esbuild');
const entry=path.join(__dirname,'../assets/account-store.js');
const source=fs.readFileSync(entry,'utf8').replaceAll("import(base+'firebase-app.js')",'Promise.resolve(testSDK.app)').replaceAll("import(base+'firebase-auth.js')",'Promise.resolve(testSDK.auth)').replaceAll("import(base+'firebase-firestore.js')",'Promise.resolve(testSDK.firestore)');
const bundle=esbuild.buildSync({stdin:{contents:source,resolveDir:path.dirname(entry),sourcefile:entry},bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
async function fixture(){
 const records=new Map([['friprepAppConfig/membership',{enabled:false}]]),commits=[],subscriptions=[];let authListener,currentUser=null;
 const ref=(...parts)=>({path:parts.join('/')}),snap=r=>({exists:()=>records.has(r.path),data:()=>records.get(r.path)});
 const auth={currentUser:null,authStateReady:async()=>{}};
 const sdk={app:{getApps:()=>[],initializeApp:()=>({})},auth:{getAuth:()=>auth,browserLocalPersistence:{},setPersistence:async()=>{},onAuthStateChanged:(_,fn)=>{authListener=fn;},GoogleAuthProvider:class{},signOut:async()=>{},signInWithPopup:async()=>{}},firestore:{getFirestore:()=>({}),doc:(_, ...parts)=>ref(...parts),collection:(_, ...parts)=>ref(...parts),serverTimestamp:()=>({serverTime:true}),Timestamp:{fromMillis:value=>({toMillis:()=>value})},getDoc:async r=>snap(r),setDoc:async(r,data)=>records.set(r.path,data),onSnapshot:(r,callback)=>{subscriptions.push(r.path);callback((/\/(progress|planner)$/.test(r.path))?{docs:[]}:snap(r));return ()=>{};},runTransaction:async(_,fn)=>{const staged=[];await fn({get:async r=>snap(r),set:(r,data)=>staged.push([r.path,data]),update:(r,data)=>staged.push([r.path,{...records.get(r.path),...data}])});for(const [key,data] of staged)records.set(key,data);commits.push(staged);}}};
 const context={module:{exports:{}},exports:{},testSDK:sdk,crypto:require('node:crypto').webcrypto,TextEncoder,URL,Date,Event,CustomEvent:class{constructor(type,value){this.type=type;this.detail=value?.detail;}},window:{dispatchEvent:()=>{},addEventListener:()=>{}},console};context.exports=context.module.exports;vm.runInNewContext(bundle,context);const api=context.module.exports;await api.startAccount();
 const login=async(uid,email='student@example.test',activated=false,existing=true,overrides={})=>{currentUser={uid,email,emailVerified:true,displayName:'Test Student',providerData:[{providerId:'google.com'}],...overrides};auth.currentUser=currentUser;if(existing)records.set('friprepUsers/'+uid,{name:'Test Student',email,mode:null,classroomId:null,activated});await authListener(currentUser);};return {api,records,commits,subscriptions,login};
}
test('verified Google students can save practice and sync progress without activation',async()=>{
 const f=await fixture();await f.login('student-one');
 assert.ok(f.subscriptions.includes('friprepUsers/student-one/progress'));
 assert.ok(f.subscriptions.includes('friprepUsers/student-one/planner'));
 await f.api.savePractice({id:'q1',subject:'Math',domain:'Algebra',skill:'Linear equations'},{selected:'B',checked:true,correct:true,bookmarked:true});
 assert.equal(f.records.get('friprepUsers/student-one/progress/q1').selected,'B');
 assert.equal(f.records.get('friprepUsers/student-one').activated,false);
 assert.equal([...f.records.keys()].some(key=>key.startsWith('friprepActivation')),false);
});
test('first-time Google sign-in creates a usable profile without an activation record',async()=>{
 const f=await fixture();await f.login('brand-new',undefined,false,false);
 const profile=f.records.get('friprepUsers/brand-new');assert.equal(profile.mode,null);assert.equal(profile.email,'student@example.test');assert.equal('activated' in profile,false);
 await f.api.saveFocusNote('2026-12-20','Practice algebra');assert.equal(f.records.get('friprepUsers/brand-new/planner/2026-12-20').label,'Practice algebra');
});
test('teacher grade updates replace the same student/assignment grade instead of duplicating it',async()=>{const f=await fixture();await f.login('teacher','ray.r.hossain@gmail.com');await f.api.addGrade('room',{studentId:'student',assignmentId:'assignment',score:5,total:10});await f.api.addGrade('room',{studentId:'student',assignmentId:'assignment',score:8,total:10});assert.equal([...f.records.keys()].filter(k=>k.includes('/grades/')).length,1);assert.equal(f.records.get('friprepClassrooms/room/grades/assignment_student').score,8);await f.login('student');await assert.rejects(f.api.addGrade('room',{studentId:'student',assignmentId:'assignment',score:10,total:10}),/Teacher access/);});

test('focus labels save only under the active account and validate date/length',async()=>{const f=await fixture();await f.login('student-one',undefined,true);await f.api.saveFocusNote('2026-11-12','  Linear equations  ');assert.equal(f.records.get('friprepUsers/student-one/planner/2026-11-12').label,'Linear equations');await assert.rejects(f.api.saveFocusNote('../other','Bad date'),/valid day/);await assert.rejects(f.api.saveFocusNote('2026-11-12','x'.repeat(141)),/140/);await f.login('student-two');await f.api.saveFocusNote('2026-11-12','Private focus');assert.equal(f.records.get('friprepUsers/student-two/planner/2026-11-12').label,'Private focus');assert.equal(f.records.get('friprepUsers/student-one/planner/2026-11-12').label,'Linear equations');});

test('unverified identities cannot sync private practice or focus labels',async()=>{const f=await fixture();await f.login('unverified',undefined,false,true,{emailVerified:false});await f.api.savePractice({id:'q1'},{selected:'A',checked:true});assert.equal(f.records.has('friprepUsers/unverified/progress/q1'),false);await assert.rejects(f.api.saveFocusNote('2026-12-20','Focus'),/Sign in/);});
