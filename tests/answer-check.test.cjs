const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const captures=()=>['captures','test-captures'].flatMap(dir=>fs.readdirSync(path.join(__dirname,'../data',dir)).filter(name=>name.endsWith('.json')).map(name=>JSON.parse(fs.readFileSync(path.join(__dirname,'../data',dir,name),'utf8'))));
test('each documented numeric answer form in the entire captured bank is accepted individually',async()=>{
 const {responseMatches}=await import('../assets/answer-check.js');let questions=0,forms=0;
 for(const q of captures()){
  if(q.published===false||Object.values(q.choices||{}).some(Boolean))continue;questions++;
  const plain=String(q.correctAnswer).replace(/\$/g,'').replace(/[−–]/g,'-').replace(/\\[dt]?frac\{([-+\d.]+)\}\{([-+\d.]+)\}/g,'$1/$2').trim();
  const answers=plain.split(/;|\bor\b/i).flatMap(part=>/^\s*[-+]?\d{1,3}(?:,\d{3})+(?:\.\d*)?\s*$/.test(part)?[part.replace(/,/g,'')]:part.split(','));
  for(const answer of answers){const input=answer.trim();assert.match(input,/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:\/[-+]?(?:\d+(?:\.\d*)?|\.\d+))?$/,'Readable numeric key: '+q.id+' '+input);assert.equal(responseMatches(input,q.correctAnswer),true,'Individual answer: '+q.id+' '+input);forms++;}
 }
 assert.ok(questions>=567);assert.ok(forms>questions);
});
test('one possible solution or x-intercept accepts each valid root without requiring a list',async()=>{
 const {responseMatches}=await import('../assets/answer-check.js'),map=new Map(captures().map(q=>[q.id,q]));
 const examples=[['26efab36',['11','-7','-2']],['58e17172',['11','-7']],['6f89a575',['2','-2']],['752d624c',['3','5']],['97edb192',['6','9']],['98428782',['-3','11']],['b9bb3b0c',['-9','5']],['bbf28566',['2','3']],['e1865e12',['2','3']],['ecef65f9',['-1','5']],['fce31526',['19','-5']],['9d6de82a5e76df513b70441af7bdcd88',['3','5','8']],['d68ee8883f8e3e5de6652ed0fd825933',['1','5']],['f072c8f6a9e8bb25004301dd6ccae327',['2','7','12']]];
 for(const [id,roots] of examples){const key=map.get(id).correctAnswer;for(const root of roots)assert.equal(responseMatches(root,key),true,id+' '+root);assert.equal(responseMatches(roots.join(','),key),false,'Do not require or accept a list: '+id);}
 // A sign restriction and a request for a sum still require their own answers.
 assert.equal(responseMatches('-1',map.get('8bed9e6e').correctAnswer),false);
 assert.equal(responseMatches('6',map.get('8bed9e6e').correctAnswer),true);
 assert.equal(responseMatches('30',map.get('d55d85b7').correctAnswer),true);
 assert.equal(responseMatches('9',map.get('d55d85b7').correctAnswer),false);
});
test('numeric examples explicitly listed in saved explanations also pass the grader',async()=>{
 const {responseMatches}=await import('../assets/answer-check.js');let checked=0;
 for(const q of captures()){
  if(q.published===false||Object.values(q.choices||{}).some(Boolean))continue;
  for(const match of q.explanation.matchAll(/Note that ([\s\S]+?) (?:are|is) (?:all )?(?:acceptable forms|examples of ways)/gi)){
   const tokens=match[1].replace(/\$/g,'').replace(/\\[dt]?frac\{([^}]+)\}\{([^}]+)\}/g,'$1/$2').split(/,|\band\b|\bor\b/).map(s=>s.trim()).filter(s=>/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:\/[-+]?(?:\d+(?:\.\d*)?|\.\d+))?$/.test(s));
   for(const input of tokens){assert.equal(responseMatches(input,q.correctAnswer),true,'Explanation example: '+q.id+' '+input);checked++;}
  }
 }
 assert.ok(checked>=317);
});
test('the reported question accepts each fraction or decimal alternative separately',async()=>{
 const {responseMatches}=await import('../assets/answer-check.js'),q=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/captures/14b2851e.json'),'utf8'));
 for(const value of ['13/16','.8125','0.8125','26/32',' 13 / 16 '])assert.equal(responseMatches(value,q.correctAnswer),true,value);
 for(const value of ['13/16,.8125','13/16 or .8125','.812','13/15','13/0',''])assert.equal(responseMatches(value,q.correctAnswer),false,value);
});
test('commas, semicolons, and or separate accepted answers without widening rounding tolerance',async()=>{
 const {responseMatches}=await import('../assets/answer-check.js');
 for(const key of ['$\\frac{16}{3},5.333$','16/3; 5.333','16/3 or 5.333'])for(const value of ['16/3','5.333'])assert.equal(responseMatches(value,key),true);
 assert.equal(responseMatches('5.334','$\\frac{16}{3},5.333$'),false);
 for(const value of ['11','-7','−2'])assert.equal(responseMatches(value,'$11,-7,-2$'),true);
 assert.equal(responseMatches('0','1,,2'),false);assert.equal(responseMatches('1+1','2'),false);
});
test('previous checked numeric practice is corrected without losing the answer or bookmark',async()=>{
 const {regradePracticeProgress}=await import('../assets/answer-check.js'),q={id:'q',options:[],correctAnswer:'$\\frac{13}{16},.8125$'},progress={q:{selected:'13/16',checked:true,correct:false,bookmarked:true}};
 const changes=regradePracticeProgress([q],progress);assert.equal(changes.length,1);assert.deepEqual(changes[0].progress,{selected:'13/16',checked:true,correct:true,bookmarked:true});assert.equal(progress.q.correct,false);
 assert.deepEqual(regradePracticeProgress([q],{q:changes[0].progress}),[]);assert.deepEqual(regradePracticeProgress([q],{q:{...progress.q,checked:false}}),[]);
});
test('assignment and test reviews use the same alternate-answer grading',async()=>{
 const {assignmentResults}=await import('../assets/assignment-results.js');const q={id:'q',options:[],correctAnswer:'$\\frac{13}{16},.8125$'};
 for(const value of ['13/16','0.8125'])assert.equal(assignmentResults([q],{q:value}).percentage,100);
});
test('a thousands separator does not turn one number into two accepted answers',async()=>{
 const {responseMatches}=await import('../assets/answer-check.js');
 assert.equal(responseMatches('1234','$1,234$'),true);assert.equal(responseMatches('1,234','1234'),true);
 assert.equal(responseMatches('1','$1,234$'),false);assert.equal(responseMatches('234','$1,234$'),false);
 assert.equal(responseMatches('3','3,5,8'),true);assert.equal(responseMatches('8','3,5,8'),true);
});
