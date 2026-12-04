const {test}=require('node:test'),assert=require('node:assert/strict');
const {PNG}=require('pngjs');const {pngLayout}=require('../lib/visual-layout.cjs');
function image(label,width=40,height=78,ink={x:10,y:31,width:20,height:26}){return {label,url:'/question-assets/001bb74c/'+label.replace(/\D/g,'')+'-abcdef1234567890.png',width,height,ink};}
const load=()=>import('../assets/content-format.js');
test('captured currency in inline notes cannot consume another bullet',async()=>{
 const {formatQuestionContent}=await load();const html=formatQuestionContent('Notes: • First price is $$45$. • Second price is $$8$.',{subject:'English',options:[],images:[]});
 assert.equal((html.match(/role="listitem"/g)||[]).length,2);assert.match(html,/price is \$45\./);assert.match(html,/price is \$8\./);assert.doesNotMatch(html,/katex-error/);
});
test('research notes become separate hanging bullet items even when source newlines collapsed',async()=>{
 const {formatQuestionContent}=await load();const q={subject:'English',options:[],images:[]};
 for(const separator of ['\n',' ']){
  const html=formatQuestionContent('While researching a topic, a student has taken the following notes:'+separator+'• First research finding that wraps across several lines.'+separator+'• Second finding.'+separator+'• Third finding.',q);
  assert.equal((html.match(/role="listitem"/g)||[]).length,3);assert.match(html,/notes:<span class="question-notes" role="list">/);assert.doesNotMatch(html,/•/);assert.match(html,/Second finding\.<\/span>/);
 }
});
test('notes preserve inline math, figures, escaping, and a separate trailing question',async()=>{
 const {formatQuestionContent}=await load();const q={subject:'English',options:[],images:[image('Figure 1')]};
 const html=formatQuestionContent('The following notes:\n• The model is $x^2$.\n• See [Figure 1] and <script>bad</script>.\n\nWhich finding supports the claim?',q);
 assert.equal((html.match(/role="listitem"/g)||[]).length,2);assert.match(html,/class="katex"/);assert.match(html,/question-visual/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.match(html,/<\/span><br><br>Which finding/);
});
test('list formatting does not reinterpret math bullets, negative lines, or ordinary prose',async()=>{
 const {formatQuestionContent}=await load();const q={subject:'Math',options:[],images:[]};
 for(const text of ['Compare $a • b • c$ with $x$.','- 5\n- 3','A bullet • symbol appears here.','An ordinary paragraph.'])assert.doesNotMatch(formatQuestionContent(text,q),/question-notes/);
});
test('line bullets and captured hyphen note lists render without duplicate markers',async()=>{
 const {formatQuestionContent}=await load();const q={subject:'English',options:[],images:[]};
 for(const text of ['Notes:\n- First note.\n- Second note.','• First note.\n• Second note.'])assert.equal((formatQuestionContent(text,q).match(/role="listitem"/g)||[]).length,2);
});
test('legacy inline variables remain in one sentence without figure cards, captions or forced line breaks',async()=>{const {formatQuestionContent,isMathImage}=await load();const q={subject:'Math',prompt:'The function\n[Figure 1]\nis defined by\n[Figure 2]\n, where\n[Figure 3]\nis positive. What is its value?',options:['[Figure 3]','2','3','4'],images:[image('Figure 1'),image('Figure 2',315,78,{x:10,y:18,width:296,height:43}),image('Figure 3')]};const html=formatQuestionContent(q.prompt,q);assert.equal(q.images.every(i=>isMathImage(i,q)),true);assert.doesNotMatch(html,/question-visual|<br|Figure [123]|\n/);assert.equal((html.match(/class="math-inline"/g)||[]).length,3);assert.match(html,/The function /);assert.match(html,/is defined by/);assert.match(html,/, where/);});
test('numeric image answers are inline rather than figure cards',async()=>{const {formatQuestionContent}=await load();const q={subject:'Math',prompt:'Choose an answer.',options:['[Figure 1]'],images:[image('Figure 1')]};assert.match(formatQuestionContent(q.options[0],q),/math-inline/);assert.doesNotMatch(formatQuestionContent(q.options[0],q),/question-visual|Figure 1/);});
test('actual graph images and English figures retain their diagram layout',async()=>{const {formatQuestionContent,isMathImage}=await load();const graph=image('Figure 1',600,500,{x:5,y:5,width:590,height:490});const q={subject:'Math',prompt:'[Figure 1]\n\nWhich graph is shown?',options:[],images:[graph]};assert.equal(isMathImage(graph,q),false);assert.match(formatQuestionContent(q.prompt,q),/question-visual/);const english={...q,subject:'English',images:[image('Figure 1')]};assert.equal(isMathImage(english.images[0],english),false);});
test('explicit capture metadata takes precedence over legacy image heuristics',async()=>{const {formatQuestionContent,isMathImage}=await load();const diagram={...image('Figure 1'),kind:'diagram'},math={...image('Figure 2'),kind:'math',display:'inline'};const q={subject:'Math',prompt:'Compare [Figure 1] and [Figure 2].',options:[],images:[diagram,math]};assert.equal(isMathImage(diagram,q),false);assert.equal(isMathImage(math,q),true);assert.equal((formatQuestionContent(q.prompt,q).match(/class="question-visual"/g)||[]).length,1);});
test('structured math stays structured and raw question HTML remains escaped',async()=>{const {formatQuestionContent}=await load();const q={subject:'Math',images:[],options:[]};const html=formatQuestionContent(String.raw`For $x_1^2=\frac12$, <script>alert(1)</script>`,q);assert.match(html,/<msubsup>/);assert.match(html,/<mfrac>/);assert.doesNotMatch(html,/<script>/);assert.match(html,/&lt;script&gt;/);});
test('image bounds are measured without altering the PNG bytes',()=>{const png=new PNG({width:30,height:30});png.data.fill(255);for(let y=10;y<20;y++)for(let x=12;x<17;x++){const i=(y*30+x)*4;png.data[i]=png.data[i+1]=png.data[i+2]=0;}const bytes=PNG.sync.write(png),before=Buffer.from(bytes);const measured=pngLayout(bytes);assert.deepEqual(measured.ink,{x:10,y:8,width:9,height:14});assert.deepEqual(bytes,before);});

test('typed prompts lose only the two small response visuals after the completed question',()=>{const {cleanTypedResponsePrompt}=require('../lib/visual-layout.cjs');const q={responseFormat:'student-produced',prompt:'For 300 units, what is R(3)?\n\n[Figure 4]\n\n[Figure 5]',images:[image('Figure 4'),image('Figure 5')]};assert.equal(cleanTypedResponsePrompt(q),true);assert.equal(q.prompt,'For 300 units, what is R(3)?');});
test('response cleanup preserves multiple choice, diagrams and legitimate trailing numeric question content',()=>{const {cleanTypedResponsePrompt}=require('../lib/visual-layout.cjs');for(const q of [{responseFormat:'multiple-choice',prompt:'What?\n\n[Figure 1]\n\n[Figure 2]',images:[image('Figure 1'),image('Figure 2')]},{responseFormat:'student-produced',prompt:'What?\n\n[Figure 1]\n\n[Figure 2]',images:[image('Figure 1',700,500),image('Figure 2')]},{responseFormat:'student-produced',prompt:'Find the sum of 0 and 331.',images:[]}]){const original=q.prompt;assert.equal(cleanTypedResponsePrompt(q),false);assert.equal(q.prompt,original);}});

test('text captures also remove scraped zero and matching official response without exposing the answer',()=>{const {cleanTypedResponsePrompt}=require('../lib/visual-layout.cjs');const q={responseFormat:'student-produced',prompt:'For 300 units, what is R(3)?\n\n$$0$$\n\n$$331$$',officialAnswer:'$331$',images:[]};assert.equal(cleanTypedResponsePrompt(q),true);assert.equal(q.prompt,'For 300 units, what is R(3)?');const valid={...q,prompt:'What?\n\n$$0$$\n\n$$5$$'};assert.equal(cleanTypedResponsePrompt(valid),false);});
test('typed questions ending in an instruction lose scraped response fields too',()=>{
 const fs=require('node:fs'),path=require('node:path'),{cleanTypedResponsePrompt}=require('../lib/visual-layout.cjs');
 const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/captures/346415e2.json'),'utf8'));
 const q={...raw,responseFormat:'student-produced',officialAnswer:raw.correctAnswer,images:[]};
 assert.equal(cleanTypedResponsePrompt(q),true);assert.match(q.prompt,/enter the value of \$k\$\.$/);assert.doesNotMatch(q.prompt,/\$\$0\$\$|\$\$252\$\$/);assert.equal(q.correctAnswer,'$252$');
 for(const last of ['.','!','?']){const q={responseFormat:'student-produced',prompt:'Enter the answer'+last+'\n\n$$0$$\n\n$$12$$',correctAnswer:'$12$'};assert.equal(cleanTypedResponsePrompt(q),true);assert.equal(q.prompt,'Enter the answer'+last);}
 const units={responseFormat:'student-produced',prompt:'How many ounces? $(1 pound = 16 ounces)$\n\n$$0$$\n\n$$448$$',correctAnswer:'$448$'};assert.equal(cleanTypedResponsePrompt(units),true);assert.equal(units.prompt,'How many ounces? $(1 pound = 16 ounces)$');
 const zero={responseFormat:'student-produced',prompt:'What is the difference?\n\n$$0$$',correctAnswer:'$0$'};assert.equal(cleanTypedResponsePrompt(zero),true);assert.equal(zero.prompt,'What is the difference?');
});
