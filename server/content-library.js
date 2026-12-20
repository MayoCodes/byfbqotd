import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const cache=new Map(),files={bank:'question-bank.json',practice:'practice-test-questions.json'};
export function library(kind){if(!files[kind])throw Error('Unknown question library');if(!cache.has(kind))cache.set(kind,JSON.parse(readFileSync(join(process.cwd(),'private-data',files[kind]),'utf8')));return cache.get(kind);}
export function catalog(){if(!cache.has('catalog'))cache.set('catalog',JSON.parse(readFileSync(join(process.cwd(),'public/practice-tests.json'),'utf8')));return cache.get('catalog');}
export function questionMetadata(q){return {id:q.id,subject:q.subject,domain:q.domain,skill:q.skill,difficulty:q.difficulty,responseFormat:q.responseFormat,correctAnswer:q.correctAnswer,options:q.options?.length?Array(q.options.length).fill(''):[],prompt:'',passage:'',locked:true};}
