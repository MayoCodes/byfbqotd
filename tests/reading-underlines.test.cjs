const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {addReadingUnderlines}=require('../lib/reading-underlines.cjs');
const root=path.join(__dirname,'..'),records=JSON.parse(fs.readFileSync(path.join(root,'data/reading-underlines.json'),'utf8'));
function captures(){return ['captures','test-captures'].flatMap(dir=>fs.readdirSync(path.join(root,'data',dir)).filter(f=>f.endsWith('.json')).map(f=>JSON.parse(fs.readFileSync(path.join(root,'data',dir,f),'utf8'))));}
test('every captured question referring to an underline has a reviewed, uniquely anchored span',()=>{
 const questions=captures().filter(q=>q.published!==false&&/underlin/i.test(q.prompt)),bank={questions};
 assert.equal(records.length,141);assert.equal(new Set(records.map(r=>r.id)).size,141);
 addReadingUnderlines(bank,records);
 for(const q of questions){assert.ok(q.sourceUnderlines?.length,'Missing underline: '+q.id);for(const span of q.sourceUnderlines){assert.ok(span.text.length<q[span.field].length,'Avoid whole-passage underlining: '+q.id);assert.ok(q[span.field].includes(span.text));}}
 assert.equal(questions.length,records.length);
});
test('multiple underlined portions are retained independently',()=>{
 const bank={questions:captures()};addReadingUnderlines(bank,records);
 assert.equal(bank.questions.find(q=>q.id==='18bf5ecb').sourceUnderlines.length,3);
 assert.equal(bank.questions.find(q=>q.id==='db788d3e').sourceUnderlines.length,2);
 const reported=bank.questions.find(q=>q.id==='02373062');assert.match(reported.sourceUnderlines[0].text,/^To conclude/);assert.doesNotMatch(reported.sourceUnderlines[0].text,/Hana Oyelaran/);
});
test('source underlines use escaped, semantic inline markup and stay out of answer choices',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js');
 const q={subject:'English',passage:'The <script>bad</script> phrase is important.',prompt:'Which statement?',options:['One','Two'],sourceUnderlines:[{field:'passage',text:'<script>bad</script> phrase'}]};
 const html=formatQuestionContent(q.passage,q);assert.match(html,/<span class="question-source-underline">&lt;script&gt;bad&lt;\/script&gt; phrase<\/span>/);assert.doesNotMatch(html,/<script>/);
 assert.doesNotMatch(formatQuestionContent(q.prompt,q),/question-source-underline/);assert.doesNotMatch(formatQuestionContent(q.options[0],q),/question-source-underline/);
});
test('changed or ambiguous source passages fail validation instead of underlining guessed words',()=>{
 for(const passage of ['A different passage.','Same phrase. Same phrase.'])assert.throws(()=>addReadingUnderlines({questions:[{id:'q',passage}]},[{id:'q',field:'passage',texts:['Same phrase.']}]),/uniquely/);
 assert.throws(()=>addReadingUnderlines({questions:[{id:'q',passage:'abcdef'}]},[{id:'q',field:'passage',texts:['abcd','cdef']}]),/Overlapping/);
});
