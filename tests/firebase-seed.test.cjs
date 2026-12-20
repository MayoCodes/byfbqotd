const {test}=require('node:test'),assert=require('node:assert/strict');
const {seedDailyPool}=require('../scripts/seed-daily-pool.cjs');
const pool={configId:'english-hard-v1',questions:[{id:'q1',key:'B'}],dst:{2026:{start:100,end:200}}};
test('daily initialization writes only to the selected Firebase project and requires an absent document',async()=>{
 const writes=[],reads=[],client={get:async path=>{reads.push(path);throw {status:404};},patch:async(...args)=>writes.push(args)};
 await seedDailyPool(client,'friprep',pool);
 assert.equal(reads[0],'/projects/friprep/databases/(default)/documents/byfbDailyConfig/english-hard-v1');
 assert.equal(writes[0][0],reads[0]);assert.equal(writes[0][2].queryParams['currentDocument.exists'],'false');
 assert.equal(writes[0][1].fields.questions.arrayValue.values[0].mapValue.fields.key.stringValue,'B');
 await assert.rejects(seedDailyPool(client,'invalid/project',pool),/project ID/);
});
test('an already initialized daily pool is preserved and a different sequence is rejected without writing',async()=>{
 let writes=0;const document=id=>({body:{fields:{questions:{arrayValue:{values:[{mapValue:{fields:{id:{stringValue:id}}}}]}}}}});
 const client={get:async()=>document('q1'),patch:async()=>writes++};
 await seedDailyPool(client,'friprep',pool);assert.equal(writes,0);
 client.get=async()=>document('different');await assert.rejects(seedDailyPool(client,'friprep',pool),/different sequence/);assert.equal(writes,0);
 client.get=async()=>{throw {status:403,message:'Denied'};};await assert.rejects(seedDailyPool(client,'friprep',pool));assert.equal(writes,0);
});
