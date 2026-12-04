const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),{mergeCaptures}=require('../lib/question-bank.cjs'),{buildTestCatalog}=require('../lib/test-catalog.cjs'),{addVisualLayout}=require('../lib/visual-layout.cjs'),{addReadingUnderlines}=require('../lib/reading-underlines.cjs');
const captures=fs.readdirSync(path.join(root,'data/test-captures')).filter(f=>f.endsWith('.json')).map(f=>JSON.parse(fs.readFileSync(path.join(root,'data/test-captures',f),'utf8'))).filter(q=>q.testModule?.testId==='9');
const bank=mergeCaptures({questions:[]},captures);addVisualLayout(bank,captures,p=>fs.readFileSync(path.join(root,p)));addReadingUnderlines(bank,JSON.parse(fs.readFileSync(path.join(root,'data/reading-underlines.json'),'utf8')));
const catalog=buildTestCatalog(captures,bank.questions)[0],map=new Map(bank.questions.map(q=>[q.id,q])),at=(module,number)=>map.get(catalog.modules[module-1].questionIds[number-1]);
test('all 98 Test 9 questions and answer fields render without math errors or unresolved visuals',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js');assert.equal(bank.questions.length,98);assert.deepEqual(catalog.modules.map(m=>m.questionIds.length),[27,27,22,22]);assert.ok(catalog.complete);
 for(const q of bank.questions)for(const value of [q.passage,q.prompt,...q.options,q.correctAnswer,q.explanation]){const html=formatQuestionContent(value,q);assert.doesNotMatch(html,/katex-error|\[(?:Figure|Table) \d+\]/,q.id);}
 const images=bank.questions.flatMap(q=>q.images);assert.equal(images.length,10);for(const image of images){const file=path.join(root,'data/capture-assets',image.url.slice('/question-assets/'.length));assert.ok(fs.existsSync(file),file);assert.ok(image.width>0&&image.height>0);}
});
test('English poems, paired texts, research notes, blanks, and underlined spans retain their structure',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js');
 for(const number of [3,7]){const q=at(1,number),html=formatQuestionContent(q.passage,q);assert.equal((html.match(/<br>/g)||[]).length,(q.passage.match(/\n/g)||[]).length);}
 const paired=at(2,10),html=formatQuestionContent(paired.passage,paired);assert.match(html,/<strong class="question-text-label">Text 1<\/strong><br>/);assert.match(html,/<br><br><strong class="question-text-label">Text 2<\/strong><br>/);
 for(const q of bank.questions.filter(q=>q.subject==='English')){if(q.passage.includes('•'))assert.equal((formatQuestionContent(q.passage,q).match(/role="listitem"/g)||[]).length,(q.passage.match(/•/g)||[]).length);if(/underlin/i.test(q.prompt))assert.ok(formatQuestionContent(q.passage,q).includes('question-source-underline'));if(/completes the text/.test(q.prompt))assert.match(q.passage,/_{2,}/);}
});
test('negative exponents and the confirmed growth-rate exponent retain their structure',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js');
 const negative=at(3,5);for(const i of [0,2])assert.match(formatQuestionContent(negative.options[i],negative),/<mrow><mo>−<\/mo><mi>x<\/mi><\/mrow><\/msup>/);
 const growth=at(3,18);assert.match(formatQuestionContent(growth.options[2],growth),/<mfrac><mi>x<\/mi><mn>2<\/mn><\/mfrac>/);assert.equal(growth.correctAnswer,'C');
 assert.ok(formatQuestionContent(at(4,19).prompt,at(4,19)).includes('>tan<'));
});
test('missing mixture equation, radical fractions and algebraic quotient are explicit',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js'),mixture=at(3,19);assert.match(mixture.prompt,/^\$\$0\.15x \+ 0\.25y = 0\.23\(x \+ y\)\$\$/);assert.match(formatQuestionContent(mixture.prompt,mixture),/katex-display/);assert.equal(mixture.correctAnswer,'$$120$$');
 for(const value of at(3,14).options)assert.match(formatQuestionContent(value,at(3,14)),/<mfrac>/);assert.match(formatQuestionContent(at(4,10).prompt,at(4,10)),/<mfrac>/);
 for(const q of bank.questions.filter(q=>!q.options.length))assert.doesNotMatch(q.prompt,/\n\n\$\$0\$\$/);
});
