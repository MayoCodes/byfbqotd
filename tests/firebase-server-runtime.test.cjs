const {test}=require('node:test'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),path=require('node:path');

test('billing Firestore starts when the runtime cannot require ES modules',()=>{
 const source=`import assert from 'node:assert/strict';import {database} from './server/firebase.js';const db=await database();assert.equal(db.projectId,'friprep');await db.terminate();`;
 const result=spawnSync(process.execPath,['--no-experimental-require-module','--input-type=module','-e',source],{
  cwd:path.resolve(__dirname,'..'),encoding:'utf8',timeout:15000,
  env:{...process.env,FIREBASE_SERVICE_ACCOUNT_JSON:'',GOOGLE_APPLICATION_CREDENTIALS:'',GCP_WORKLOAD_IDENTITY_POOL_ID:'',GCP_SERVICE_ACCOUNT_EMAIL:'',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080'}
 });
 assert.equal(result.status,0,result.stderr||result.error?.message||result.stdout);
});
