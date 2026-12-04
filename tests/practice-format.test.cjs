const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),{mergeCaptures}=require('../lib/question-bank.cjs'),{buildTestCatalog}=require('../lib/test-catalog.cjs'),{addVisualLayout}=require('../lib/visual-layout.cjs'),{addReadingUnderlines}=require('../lib/reading-underlines.cjs');
const captures=fs.readdirSync(path.join(root,'data/test-captures')).filter(f=>f.endsWith('.json')).map(f=>JSON.parse(fs.readFileSync(path.join(root,'data/test-captures',f),'utf8')));
const bank=mergeCaptures({questions:[]},captures);addVisualLayout(bank,captures,p=>fs.readFileSync(path.join(root,p)));addReadingUnderlines(bank,JSON.parse(fs.readFileSync(path.join(root,'data/reading-underlines.json'),'utf8')));
const catalog=buildTestCatalog(captures,bank.questions),map=new Map(bank.questions.map(q=>[q.id,q]));
test('all twelve practice tests retain four complete modules and 98 questions',()=>{
 assert.equal(catalog.length,12);assert.equal(bank.questions.length,1176);
 for(const t of catalog){assert.ok(t.complete,t.id);assert.deepEqual(t.modules.map(m=>m.questionIds.length),[27,27,22,22]);}
});
test('every question, option, key and explanation renders without math errors or unresolved visual references',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js');
 for(const q of bank.questions){for(const value of [q.passage,q.prompt,...q.options,q.correctAnswer,q.explanation])assert.doesNotMatch(formatQuestionContent(value,q),/katex-error|\[(?:Figure|Table) \d+\]/,q.id);for(const image of q.images){assert.ok(fs.existsSync(path.join(root,'data/capture-assets',image.url.slice('/question-assets/'.length))),q.id+' image');assert.ok(image.width>0&&image.height>0);}}
});
test('all English completion blanks, note lists, source underlines and line breaks survive rendering',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js');
 for(const q of bank.questions.filter(q=>q.subject==='English')){
  const html=formatQuestionContent(q.passage,q);
  if(/completes the text/.test(q.prompt))assert.match(q.passage,/_{2,}|\[blank\]/i,q.id);
  if(q.passage.includes('•'))assert.equal((html.match(/role="listitem"/g)||[]).length,(q.passage.match(/•/g)||[]).length,q.id);
  if(/underlin/i.test(q.prompt))assert.ok(html.includes('question-source-underline'),q.id);
  if(q.passage.includes('\n')&&!q.passage.includes('•'))assert.ok(html.includes('<br>'),q.id);
 }
});
test('captured cases and arrays become structured systems and tables without changing their values',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js');
 for(const q of bank.questions.filter(q=>/^\$\$cases /.test(q.prompt))){const html=formatQuestionContent(q.prompt,q);assert.match(html,/<mtable/);assert.match(html,/<mtr>/);assert.doesNotMatch(html,/<mi>c<\/mi><mi>a/);}
 const table=map.get('db3bb7d0c1b1c3b71022384380b9f787');assert.equal(table.correctAnswer,'C');const html=formatQuestionContent(table.options[2],table);assert.match(html,/<mtable/);for(const number of ['8','16','32'])assert.match(html,new RegExp('<mn>'+number+'</mn>'));assert.doesNotMatch(html,/katex-error/);
});
test('confirmed exponent repairs retain complete superscripts',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js');
 for(const [id,source] of [['03529741e43535332a2b990bb4d86871','^{4t}'],['a354343df59208b7971bbfb4594931a7','^{2x+1}'],['4bc34460040889ff3d0539d16ae8682b','^{3x+1}']])assert.ok(map.get(id).prompt.includes(source),id);
 const q=map.get('883a235ac876e0005bd3f5224f361da6');assert.ok(q.options[1].includes('^{\\frac{x}{3} - 2}'));assert.doesNotMatch(formatQuestionContent(q.options[1],q),/katex-error/);
});
test('unconfirmed distractors stay unchanged and documented',()=>{
 const report=JSON.parse(fs.readFileSync(path.join(root,'docs/remaining-test-format-repairs.json'),'utf8'));
 assert.equal(report.unconfirmed.length,5);for(const row of report.unconfirmed){const q=captures.find(q=>q.id===row.id);for(const [field,value] of Object.entries(row.capturedFields))assert.equal(q.choices[field.split('.')[1]],value,row.id+' '+field);}
});
