export const highlightStyles=['yellow','blue','pink','underline'];
export function validMarks(marks,text){
 return (Array.isArray(marks)?marks:[]).filter(m=>m&&Number.isInteger(m.start)&&Number.isInteger(m.end)&&m.start>=0&&m.end>m.start&&m.end<=text.length&&highlightStyles.includes(m.style)).slice(0,300);
}
// Replace only the selected interval, preserving annotations on either side.
export function editMarks(marks,start,end,style){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start)return marks;
 const next=marks.flatMap(m=>m.end<=start||m.start>=end?[m]:[...(m.start<start?[{...m,end:start}]:[]),...(m.end>end?[{...m,start:end}]:[])]);
 if(highlightStyles.includes(style))next.push({start,end,style});
 return next.sort((a,b)=>a.start-b.start).reduce((out,m)=>{const last=out.at(-1);if(last&&last.end===m.start&&last.style===m.style)last.end=m.end;else out.push({...m});return out;},[]).slice(0,300);
}
