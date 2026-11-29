const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),repairs=JSON.parse(fs.readFileSync(path.join(root,'docs/trig-repair-audit.json'),'utf8'));
test('restored trig operators are supported by the saved explanation, not guessed from an angle',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js');
 assert.equal(new Set(repairs.map(r=>r.id)).size,45);
 for(const repair of repairs){
  const capture=JSON.parse(fs.readFileSync(path.join(root,repair.file),'utf8'));
  assert.ok(capture.explanation.includes(repair.evidence),'Explanation evidence: '+repair.id);
  assert.ok(capture.prompt.includes(repair.after),'Repaired expression: '+repair.id);
  const q={...capture,options:Object.values(capture.choices||{}),images:[]},html=formatQuestionContent(q.prompt,q);
  assert.doesNotMatch(html,/katex-error/,'Renderable trig prompt: '+repair.id);
 }
});
test('all standard trig functions retain visible operator names when rendered',async()=>{
 const {formatMathText}=await import('../assets/math-format.js');
 for(const name of ['sin','cos','tan','sec','csc','cot']){
  const html=formatMathText('$\\'+name+' x$');assert.match(html,new RegExp('>'+name+'<'));assert.doesNotMatch(html,/katex-error/);
 }
});
