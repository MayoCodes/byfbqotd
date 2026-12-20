import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {eligibleDailyQuestion} from '../assets/daily-policy.js';
import {dailySelection} from '../assets/daily-model.js';
import {membershipConfig,requireStudentAccess} from '../server/access.js';
import {identity} from '../server/firebase.js';
import {sendError} from '../server/errors.js';
let pool,bank;
export function createDailyHandler({config=membershipConfig,identify=identity,authorize=requireStudentAccess}={}){return async function handler(req,res){res.setHeader('Cache-Control','no-store');if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Use GET.'});}try{const settings=await config();if(settings.enabled)await authorize(await identify(req),settings);pool??=JSON.parse(readFileSync(join(process.cwd(),'data/daily-pool.json'),'utf8'));bank??=new Map(JSON.parse(readFileSync(join(process.cwd(),'private-data/question-bank.json'),'utf8')).questions.map(q=>[q.id,q]));const serverNow=Date.now(),selection=dailySelection(pool,serverNow),question=bank.get(selection.questionId);if(!question||!eligibleDailyQuestion(question)||question.correctAnswer!==selection.correctAnswer)throw Error('Daily question is temporarily unavailable.');return res.status(200).json({...selection,serverNow,question});}catch(error){if(error.status)return sendError(res,error);return res.status(503).json({error:'The daily question is temporarily unavailable.'});}};}
export default createDailyHandler();
