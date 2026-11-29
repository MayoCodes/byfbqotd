function addReadingUnderlines(bank,records){
 const byId=new Map(bank.questions.map(q=>[q.id,q]));
 for(const record of records){
  const q=byId.get(record.id);if(!q)continue;
  if(!['passage','prompt'].includes(record.field)||!Array.isArray(record.texts)||!record.texts.length)throw Error('Invalid reading underline: '+record.id);
  const text=q[record.field],ranges=[];
  for(const snippet of record.texts){
   if(typeof snippet!=='string'||!snippet.trim())throw Error('Empty reading underline: '+record.id);
   const start=text.indexOf(snippet);
   if(start<0||text.indexOf(snippet,start+1)>=0)throw Error('Reading underline no longer matches uniquely: '+record.id);
   ranges.push({start,end:start+snippet.length});
  }
  ranges.sort((a,b)=>a.start-b.start);
  if(ranges.some((r,i)=>i&&r.start<ranges[i-1].end))throw Error('Overlapping reading underlines: '+record.id);
  q.sourceUnderlines=record.texts.map(text=>({field:record.field,text}));
 }
 return bank;
}
module.exports={addReadingUnderlines};
