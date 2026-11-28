const {test}=require('node:test');
const assert=require('node:assert/strict');
test('reading annotations preserve text on either side of an edit',async()=>{
 const {editMarks}=await import('../assets/reading-highlight-model.js');
 assert.deepEqual(editMarks([{start:0,end:20,style:'yellow'}],5,10,'blue'),[{start:0,end:5,style:'yellow'},{start:5,end:10,style:'blue'},{start:10,end:20,style:'yellow'}]);
 assert.deepEqual(editMarks([{start:0,end:20,style:'underline'}],5,10,'remove'),[{start:0,end:5,style:'underline'},{start:10,end:20,style:'underline'}]);
});
test('adjacent annotations merge; other selections remain unchanged',async()=>{
 const {editMarks}=await import('../assets/reading-highlight-model.js');
 assert.deepEqual(editMarks([{start:0,end:5,style:'pink'},{start:20,end:25,style:'blue'}],5,10,'pink'),[{start:0,end:10,style:'pink'},{start:20,end:25,style:'blue'}]);
 assert.deepEqual(editMarks([],3,3,'yellow'),[]);
});
test('invalid saved ranges and unsupported annotation types are ignored',async()=>{
 const {validMarks}=await import('../assets/reading-highlight-model.js');
 assert.deepEqual(validMarks([null,{start:-1,end:2,style:'yellow'},{start:0,end:50,style:'blue'},{start:0,end:2,style:'script'},{start:0,end:3,style:'pink'}],'text'),[{start:0,end:3,style:'pink'}]);
 assert.deepEqual(validMarks(null,'text'),[]);
});
