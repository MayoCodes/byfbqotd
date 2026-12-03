export function responseMatches(value,answer){
  const clean=text=>String(text).trim().replace(/[−–]/g,'-').replace(/\$/g,'').replace(/\\(?:[dt]?frac)\{([-+\d.]+)\}\{([-+\d.]+)\}/g,'$1/$2').replace(/\s+/g,'');
  function numeric(text){if(!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:\/[-+]?(?:\d+(?:\.\d*)?|\.\d+))?$/.test(text))return null;const pieces=text.split('/').map(Number),n=pieces.length===2?pieces[0]/pieces[1]:pieces[0];return Number.isFinite(n)?n:null;}
  const grouped=/^[-+]?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/;
  const ungroup=text=>grouped.test(text)?text.replace(/,/g,''):text;
  const input=ungroup(clean(value));if(!input)return false;
  const keys=String(answer).split(/\s*(?:;|\bor\b)\s*/i).flatMap(part=>grouped.test(clean(part))?[ungroup(clean(part))]:part.split(','));
  return keys.filter(key=>clean(key)).some(key=>{const expected=clean(key);if(input.toLowerCase()===expected.toLowerCase())return true;const a=numeric(input),b=numeric(expected);return a!==null&&b!==null&&Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(b));});
}
export function regradePracticeProgress(questions,progress){
 const changed=[];
 for(const question of questions){
  const row=progress[question.id];
  if(!row?.checked||question.options?.length||!question.correctAnswer||typeof row.selected!=='string'||!row.selected.trim())continue;
  const correct=responseMatches(row.selected,question.correctAnswer);
  if(row.correct!==correct)changed.push({question,progress:{...row,correct}});
 }
 return changed;
}
