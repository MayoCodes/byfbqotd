import {contentFetch} from '../assets/content-fetch.js';
import React,{useState,useRef,useEffect} from 'react';
import {Button,Card} from '@heroui/react';
import {TeacherQuestionPreview} from './teacher-question-preview.jsx';
let bankPromise;
function loadQuestions(){
 if(!bankPromise)bankPromise=contentFetch('/question-bank.json',{cache:'no-store'}).then(async response=>{if(!response.ok)throw Error('Could not load the questions. Please try again.');const bank=await response.json();return new Map(bank.questions.map(q=>[q.id,q]));}).catch(error=>{bankPromise=null;throw error;});
 return bankPromise;
}
export const teacherPracticeLink=(classroomId,assignmentId)=>'/assignment?'+new URLSearchParams({classroom:classroomId,assignment:assignmentId});
export function useAssignmentPreview(classroomId){
 const [view,setView]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),request=useRef(0);
 useEffect(()=>()=>{request.current++;},[classroomId]);
 async function open(assignment,ids=assignment.questionIds,position=0){
  const token=++request.current;setLoading(true);setError('');
  try{const map=await loadQuestions();if(token!==request.current)return;const questions=ids.map(id=>map.get(id));if(!questions.length||questions.some(q=>!q))throw Error('Some assigned questions are unavailable. The practice set has not been changed.');setView({assignment,questions,position:Math.max(0,Math.min(position,questions.length-1))});}
  catch(e){if(token===request.current)setError(e.message);}finally{if(token===request.current)setLoading(false);}
 }
 const preview=view&&<TeacherQuestionPreview question={view.questions[view.position]} number={view.position+1} position={view.position} total={view.questions.length} readOnly practiceHref={teacherPracticeLink(classroomId,view.assignment.id)} onClose={()=>setView(null)} onMove={step=>setView(v=>({...v,position:Math.max(0,Math.min(v.questions.length-1,v.position+step))}))}/>;
 return {open,preview,loading,error};
}
export function TeacherAssignments({classroomId,assignments}){
 const tools=useAssignmentPreview(classroomId);
 return <Card className="dashboard-card teacher-assignment-library"><Card.Header><Card.Title>Assigned practice sets</Card.Title><Card.Description>Preview the exact questions or work through the same set your students receive.</Card.Description></Card.Header><Card.Content>{tools.loading&&<p role="status">Loading question preview…</p>}{tools.error&&<p className="account-error" role="alert">{tools.error}</p>}{assignments.length?<div className="teacher-assignment-list">{assignments.slice().reverse().map(a=><article className="teacher-assignment-row" key={a.id}><div><h3>{a.title}</h3><p>{a.questionIds.length} questions · {a.timingMode==='timed'?Math.round(a.timeLimitSeconds/60)+' minutes':'Untimed'} · {a.audience==='students'?'Selected students':'Classroom assignment'}</p></div><div className="teacher-assignment-actions"><Button className="account-secondary" isDisabled={tools.loading} onPress={()=>tools.open(a)}>Preview questions</Button><a className="account-link-button" href={teacherPracticeLink(classroomId,a.id)}>Try practice set</a></div></article>)}</div>:<p className="account-empty">Your published assignments will appear here.</p>}<p className="activity-note">Your teacher practice is separate from students’ submissions and grades.</p>{tools.preview}</Card.Content></Card>;
}
