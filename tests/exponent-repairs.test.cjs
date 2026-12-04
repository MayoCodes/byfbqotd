const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),audit=JSON.parse(fs.readFileSync(path.join(root,'docs/exponent-repair-audit.json'),'utf8'));
const capture=id=>JSON.parse(fs.readFileSync(path.join(root,'data',id.length===8?'captures':'test-captures',id+'.json'),'utf8'));
test('reported exponential maxima retain full exponents and both domain inequalities',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js'),q=capture('3762881f'),html=formatQuestionContent(q.prompt,q);
 assert.match(q.prompt,/45\(0\.5\)\^\{x\+2\}/);assert.match(q.prompt,/45\(0\.25\)\(0\.5\)\^\{x-2\}/);assert.equal((q.prompt.match(/\\ge 0/g)||[]).length,2);assert.equal(q.correctAnswer,'B');
 assert.match(html,/<mrow><mi>x<\/mi><mo>\+<\/mo><mn>2<\/mn><\/mrow><\/msup>/);assert.match(html,/<mrow><mi>x<\/mi><mo>−<\/mo><mn>2<\/mn><\/mrow><\/msup>/);assert.equal((html.match(/<mo>≥<\/mo>/g)||[]).length,2);
 assert.equal(45*.5**(0+2),11.25);assert.equal(45*.25*.5**(0-2),45);
 const minimum=capture('016db269006064beb2e856cfd1e14215');assert.match(minimum.prompt,/where \$t \\ge 0\$/);assert.doesNotMatch(minimum.prompt,/\$t > 0\$/);
});
test('every recorded exponent repair retains its explanation evidence and renders safely',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js');assert.equal(new Set(audit.map(r=>r.id)).size,17);
 for(const repair of audit){const q=capture(repair.id),value=repair.field.split('.').reduce((value,key)=>value[key],q);assert.ok(value.includes(repair.after),repair.id+' '+repair.field);assert.ok(q.explanation.includes(repair.evidence),repair.id+' evidence');assert.doesNotMatch(formatQuestionContent(value,q),/katex-error/,repair.id+' renders');}
});
test('horizontal translations are distinguished from genuine vertical shifts',()=>{
 const q=capture('9d5bd4c3ef2eaf4c53472bb695ce3cf4');assert.equal(q.choices.A,'$y = 2^{x-5}$');assert.equal(q.choices.B,'$y = 2^{x+5}$');assert.equal(q.choices.C,'$y = 2^x - 5$');assert.equal(q.choices.D,'$y = 2^x + 5$');
 const vertical=capture('bb497ae8');assert.match(vertical.prompt,/\(1\.4\)\^x \+ 8/);assert.match(vertical.prompt,/\(1\.4\)\^x \+ 2/);assert.equal(vertical.correctAnswer,'D');assert.equal(25*1.4**0+8,33);assert.equal(25*1.06*1.4**0+2,28.5);
});
test('restored equivalent-form families agree at multiple input values',()=>{
 const families=[{id:'7cbbeb84',base:2,terms:[[20,1],[40,0],[80,-1],[160,-2]]},{id:'9e500452',base:3,terms:[[288,-1],[96,0],[32,1],[864,-2]]},{id:'e4fb9c4f',base:3,terms:[[2,1],[6,0],[54,-2],[162,-3]]},{id:'62c0bc3e3d273cf21a5016b8910272f5',base:1.5,terms:[[40,1],[60,0],[90,-1],[135,-2]]}];
 for(const f of families){const q=capture(f.id);for(const x of [-2,0,1,2,4]){const values=f.terms.map(([a,shift])=>a*f.base**(x+shift));for(const value of values)assert.ok(Math.abs(value-values[0])<1e-8,q.id+' equivalent at '+x);}}
});
test('fractional powers stay superscript fractions rather than baseline quotients',async()=>{
 const {formatQuestionContent}=await import('../assets/content-format.js');
 for(const [id,base] of [['56a8f747','a'],['22a5b0e2','k'],['5290336c','Q'],['9b7d018a2c59d6321aad2f57e8f9cf0e','Q']]){const q=capture(id),html=formatQuestionContent(q.choices[q.correctAnswer],q);assert.match(html,new RegExp('<msup><mi>'+base+'</mi><mfrac>'),id);}
});
