import {formatMathText,normalizeCapturedCurrency} from './math-format.js';
import {isQuestionFigureURL} from './figure-viewer.js';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const token=image=>'['+image.label+']';
const mathQuestion=q=>String(q.subject).toLowerCase()==='math';
function validInk(image){const b=image.ink;return b&&['x','y','width','height'].every(key=>Number.isFinite(b[key]))&&b.x>=0&&b.y>=0&&b.width>0&&b.height>0&&b.x+b.width<=image.width&&b.y+b.height<=image.height;}
function hasProse(value,image){const paragraph=String(value||'').split(/\n[ \t]*\n/).find(part=>part.includes(token(image)));return !!paragraph&&/[A-Za-z]{2}/.test(paragraph.replace(/\[(?:Figure|Table) \d+\]/g,''));}
export function isMathImage(image,q){
 if(image.kind==='math')return true;
 if(image.kind==='diagram'||!mathQuestion(q)||!image.label.startsWith('Figure ')||!Number.isFinite(image.height)||image.height>150||(validInk(image)&&image.ink.height>100))return false;
 if([q.prompt,q.passage,q.explanation].some(value=>hasProse(value,image)))return true;
 if((q.options||[]).some(value=>String(value).includes(token(image)))&&image.width<700&&(!validInk(image)||image.ink.height<90))return true;
 // Older captures stored standalone equation lines as figures too. A small
 // image alongside the same capture's tiny numeric answer images is math.
 return (q.images||[]).some(other=>validInk(other)&&other.ink.width<60&&other.ink.height<70&&(q.options||[]).some(value=>String(value).includes(token(other))));
}
function referenceHeight(q){
 const sizes=(q.images||[]).filter(image=>validInk(image)&&image.ink.width<70&&image.ink.height<80&&isMathImage(image,q)).map(image=>image.ink.height).sort((a,b)=>a-b);
 return sizes.length?sizes[Math.floor(sizes.length/2)]:28;
}
function imageMarkup(image,q,inline,interactive){
 if(!isMathImage(image,q)){const figure=`<span class="question-visual"><img src="${escape(image.url)}" alt="${escape(image.label)}" loading="lazy">${mathQuestion(q)?'':`<span>${escape(image.label)}</span>`}</span>`;return interactive?`<a class="question-visual-link" href="${escape(image.url)}" target="_blank" rel="noopener" aria-label="Open ${escape(image.label)} full size">${figure}</a>`:figure;}
 let math;
 if(validInk(image)){
  const b=image.ink,scale=image.kind==='math'&&Number.isFinite(image.emHeight)?image.emHeight/image.height:.85/referenceHeight(q),em=n=>(n*scale).toFixed(4)+'em';
  math=`<span class="math-image" role="img" aria-label="Mathematical expression" style="width:${em(b.width)};height:${em(b.height)}"><img src="${escape(image.url)}" alt="" style="width:${em(image.width)};height:${em(image.height)};left:-${em(b.x)};top:-${em(b.y)}" loading="eager"></span>`;
 }else math=`<img class="math-image-unmeasured" src="${escape(image.url)}" alt="Mathematical expression" style="height:${Number.isFinite(image.emHeight)?Math.min(image.emHeight,5):1.2}em" loading="eager">`;
 return inline?`<span class="math-inline">${math}</span>`:`<span class="math-image-display">${math}</span>`;
}
function formatNoteLists(text,render){
 // Detect source bullets before escaping/rendering, never inside an equation.
 const visible=text.replace(/(?<!\\)(?:\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^\n$]+\$(?!\d))/g,part=>' '.repeat(part.length));
 const markers=[...visible.matchAll(/[•●▪‣][ \t]+/g)].filter(m=>m.index===0||/\s/.test(visible[m.index-1])).map(m=>({start:m.index,end:m.index+m[0].length,line:!visible.slice(visible.lastIndexOf('\n',m.index-1)+1,m.index).trim()}));
 for(const m of visible.matchAll(/^[ \t]*[-*][ \t]+/gm))markers.push({start:m.index,end:m.index+m[0].length,line:true});
 markers.sort((a,b)=>a.start-b.start);
 if(!markers.length)return render(text);
 const intro=text.slice(0,markers[0].start),notesIntro=/\bnotes?\s*:\s*$/i.test(intro);
 if(!notesIntro&&markers.every(m=>!/[•●▪‣]/.test(visible[m.start])))return render(text);
 if(markers.length<2&&!markers[0].line&&!notesIntro)return render(text);
 // A lone minus sign or asterisk is not enough to identify a prose list.
 if(markers.length<2&&!notesIntro&&!/[•●▪‣]/.test(visible[markers[0].start]))return render(text);
 let tail='';
 const items=markers.map((marker,i)=>{let item=text.slice(marker.end,markers[i+1]?.start??text.length);if(i===markers.length-1){const end=item.search(/\n[ \t]*\n/);if(end>=0){tail=item.slice(end);item=item.slice(0,end);}}return item.trim();});
 // Spans keep the formatter valid in existing heading/paragraph containers.
 // List roles and display:list-item provide proper accessible hanging bullets.
 return render(intro.trimEnd())+'<span class="question-notes" role="list">'+items.map(item=>'<span class="question-note" role="listitem">'+render(item)+'</span>').join('')+'</span>'+render(tail);
}
export function formatQuestionContent(value,q){
 let text=normalizeCapturedCurrency(value),images=(q.images||[]).filter(image=>isQuestionFigureURL(image.url)),inline=new Set();
 for(const image of images){
  if(!isMathImage(image,q))continue;
  const inSentence=[q.prompt,q.passage,q.explanation].some(field=>field===value&&hasProse(field,image));
  if(image.display==='inline'||image.display!=='block'&&((q.options||[]).includes(value)||inSentence))inline.add(image.label);
 }
 // Restore the flow that the old screenshot placeholder inserted newlines into.
 for(const image of images)if(inline.has(image.label)){
  const marker=token(image);text=text.split(marker).map((part,index,all)=>{if(index)part=part.replace(/^[ \t]*\n(?!\n)[ \t]*/,' ');if(index<all.length-1)part=part.replace(/(?<!\n)[ \t]*\n[ \t]*$/,' ');return part;}).join(marker);
 }
 text=text.replace(/[ \t]+([,.;:!?])/g,'$1');
 // Preserve inferred source underlines separately from personal highlights.
 // Internal tokens survive safe text/math rendering; source text containing a
 // token is never interpreted as markup.
 const open='\uE000SOURCE_UNDERLINE_OPEN\uE001',close='\uE000SOURCE_UNDERLINE_CLOSE\uE001';
 let annotated=false;
 if(!text.includes(open)&&!text.includes(close)){
  const ranges=[];
  for(const entry of Array.isArray(q.sourceUnderlines)?q.sourceUnderlines:[]){
   if(!['passage','prompt'].includes(entry.field)||value!==q[entry.field]||typeof entry.text!=='string')continue;
   const needle=normalizeCapturedCurrency(entry.text).replace(/[ \t]+([,.;:!?])/g,'$1'),start=text.indexOf(needle);
   if(!needle||start<0||text.indexOf(needle,start+1)>=0)continue;
   ranges.push({start,end:start+needle.length});
  }
  ranges.sort((a,b)=>a.start-b.start);
  if(ranges.length&&!ranges.some((r,i)=>i&&r.start<ranges[i-1].end)){
   for(const range of ranges.reverse())text=text.slice(0,range.start)+open+text.slice(range.start,range.end)+close+text.slice(range.end);
   annotated=true;
  }
 }
 const html=formatNoteLists(text,part=>{
  const pattern=/\[(Table|Figure) (\d+)\]/g;let html='',last=0;
  for(const match of part.matchAll(pattern)){
   html+=formatMathText(part.slice(last,match.index),{paragraphs:mathQuestion(q),preserveLines:!mathQuestion(q)});
   const image=images.find(image=>image.label===match[1]+' '+match[2]);
   html+=image?imageMarkup(image,q,inline.has(image.label),!(q.options||[]).includes(value)):escape(match[0]);last=match.index+match[0].length;
  }
  return html+formatMathText(part.slice(last),{paragraphs:mathQuestion(q),preserveLines:!mathQuestion(q)});
 });
 return annotated?html.split(open).join('<span class="question-source-underline">').split(close).join('</span>'):html;
}
