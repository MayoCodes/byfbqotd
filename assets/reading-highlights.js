import {editMarks,validMarks,highlightStyles} from './reading-highlight-model.js';
let current;
const icon=name=>`<img src="/assets/icons/lucide/${name}.svg" width="18" height="18" alt="" aria-hidden="true">`;
export function clearReadingTools(){current?.();current=null;}
export function mountReadingTools({host,targets,key}){
 clearReadingTools();
 const areas=[...targets].filter(Boolean);if(!areas.length)return;
 const abort=new AbortController(),signal=abort.signal,storageKey='friprep-reading-marks:v1:'+key;
 let enabled=false,pending=null,stored=[],selectionTimer;
 try{enabled=localStorage.getItem('friprep-reading-tools')==='on';stored=JSON.parse(localStorage.getItem(storageKey)||'[]');}catch{}
 if(!Array.isArray(stored))stored=[];
 const regions=areas.map((element,i)=>{const text=element.textContent;return {element,text,marks:stored[i]?.text===text?validMarks(stored[i].marks,text):[]};});
 const bar=document.createElement('div');bar.className='reading-tools';
 bar.innerHTML=`<button type="button" class="reading-toggle" aria-pressed="${enabled}">${icon('highlighter')}<span>Highlight</span></button><span class="reading-hint">Select text to highlight or underline.</span><button type="button" class="reading-clear" title="Clear highlights for this question" aria-label="Clear all highlights for this question">${icon('trash-2')}</button><span class="reading-status" role="status" aria-live="polite"></span>`;
 host.prepend(bar);
 const popup=document.createElement('div');popup.className='reading-palette';popup.hidden=true;popup.setAttribute('role','toolbar');popup.setAttribute('aria-label','Selected text annotations');
 popup.innerHTML=`${['yellow','blue','pink'].map(color=>`<button type="button" data-style="${color}" class="reading-swatch ${color}" aria-label="Highlight ${color}" title="Highlight ${color}"></button>`).join('')}<button type="button" data-style="underline" aria-label="Underline selected text" title="Underline">${icon('underline')}</button><button type="button" data-style="remove" aria-label="Remove annotation from selected text" title="Remove">${icon('trash-2')}</button>`;
 document.body.append(popup);
 const toggle=bar.querySelector('.reading-toggle'),clear=bar.querySelector('.reading-clear'),status=bar.querySelector('.reading-status');
 const native=!!(globalThis.CSS?.highlights&&globalThis.Highlight);
 const nodes=element=>{const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT);const list=[];let node,offset=0;while((node=walker.nextNode())){list.push({node,start:offset,end:offset+node.length});offset+=node.length;}return list;};
 const unwrap=()=>areas.forEach(area=>{area.querySelectorAll('mark[data-reading-mark]').forEach(mark=>mark.replaceWith(...mark.childNodes));area.normalize();});
 const makeRange=(region,start,end)=>{const list=nodes(region.element),a=list.find(n=>n.end>start),b=list.find(n=>n.end>=end);if(!a||!b)return null;const range=document.createRange();range.setStart(a.node,start-a.start);range.setEnd(b.node,end-b.start);return range;};
 function paint(){
  if(native){for(const style of highlightStyles){const ranges=regions.flatMap(r=>r.marks.filter(m=>m.style===style).map(m=>makeRange(r,m.start,m.end)).filter(Boolean));CSS.highlights.set('friprep-'+style,new Highlight(...ranges));}}
  else{unwrap();for(const r of regions){const list=nodes(r.element);for(const {node,start,end} of list){const marks=r.marks.filter(m=>m.start<end&&m.end>start);if(!marks.length||node.parentElement.closest('.katex,svg,math'))continue;const fragment=document.createDocumentFragment();let at=0;for(const m of marks){const a=Math.max(0,m.start-start),b=Math.min(node.length,m.end-start);fragment.append(node.data.slice(at,a));const mark=document.createElement('mark');mark.dataset.readingMark=m.style;mark.textContent=node.data.slice(a,b);fragment.append(mark);at=b;}fragment.append(node.data.slice(at));node.replaceWith(fragment);}}}
  clear.disabled=!regions.some(r=>r.marks.length);
 }
 function save(){try{localStorage.setItem(storageKey,JSON.stringify(regions.map(({text,marks})=>({text,marks}))));status.textContent='Saved on this device.';}catch{status.textContent='Highlights could not be saved on this device.';}}
 function hide(){popup.hidden=true;pending=null;}
 function position(){if(!pending)return;const rect=pending.range.getBoundingClientRect();if(!rect.width&&!rect.height){hide();return;}const width=popup.offsetWidth,height=popup.offsetHeight;popup.style.left=Math.max(8,Math.min(innerWidth-width-8,rect.left+(rect.width-width)/2))+'px';popup.style.top=Math.max(8,Math.min(innerHeight-height-8,rect.top>height+16?rect.top-height-10:rect.bottom+10))+'px';}
 function selection(){
  if(!enabled)return hide();const selected=window.getSelection();if(!selected||selected.isCollapsed||!selected.rangeCount)return hide();const range=selected.getRangeAt(0);
  const region=regions.find(r=>r.element.contains(range.startContainer)&&r.element.contains(range.endContainer));if(!region)return hide();
  // Math is rendered separately; never wrap or rewrite KaTeX's internal DOM.
  if(range.startContainer.parentElement?.closest('.katex,svg,math')||range.endContainer.parentElement?.closest('.katex,svg,math'))return hide();
  const before=document.createRange();before.selectNodeContents(region.element);before.setEnd(range.startContainer,range.startOffset);const start=before.toString().length,end=start+range.toString().length;if(start===end)return hide();
  pending={region,start,end,range:range.cloneRange()};popup.hidden=false;position();
 }
 function sync(){toggle.setAttribute('aria-pressed',String(enabled));bar.classList.toggle('is-enabled',enabled);areas.forEach(a=>a.classList.toggle('reading-selectable',enabled));if(!enabled)hide();}
 toggle.onclick=()=>{enabled=!enabled;try{localStorage.setItem('friprep-reading-tools',enabled?'on':'off');}catch{}sync();if(enabled){status.textContent='Highlighting on. Select text in the passage or question.';selection();}else status.textContent='Highlighting off.';};
 clear.onclick=()=>{regions.forEach(r=>r.marks=[]);hide();paint();save();status.textContent='Highlights cleared for this question.';};
 popup.addEventListener('pointerdown',event=>event.preventDefault(),{signal});
 popup.addEventListener('click',event=>{const button=event.target.closest('[data-style]');if(!button||!pending)return;const {region,start,end}=pending;region.marks=editMarks(region.marks,start,end,button.dataset.style);window.getSelection()?.removeAllRanges();hide();paint();save();},{signal});
 document.addEventListener('selectionchange',()=>{clearTimeout(selectionTimer);selectionTimer=setTimeout(selection,100);},{signal});
 document.addEventListener('keydown',event=>{if(event.key==='Escape')hide();if(event.key==='Tab'&&pending&&!popup.contains(document.activeElement)){event.preventDefault();popup.querySelector('button').focus();}},{signal});
 document.addEventListener('pointerdown',event=>{if(!popup.contains(event.target)&&!areas.some(a=>a.contains(event.target)))hide();},{signal});
 window.addEventListener('resize',position,{signal});document.addEventListener('scroll',position,{signal,capture:true});
 sync();paint();
 current=()=>{abort.abort();clearTimeout(selectionTimer);bar.remove();popup.remove();areas.forEach(a=>a.classList.remove('reading-selectable'));if(native)highlightStyles.forEach(s=>CSS.highlights.delete('friprep-'+s));else unwrap();};
}
