/* In-app PDF viewer (pdf.js, loaded on first use). Resolves after page 1 is drawn; rejects on any failure so the caller can fall back. */
window.PdfViewer=(()=>{
 const BASE='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/';
 let lib=null;
 function load(){
  if(window.pdfjsLib)return Promise.resolve(window.pdfjsLib);
  if(lib)return lib;
  lib=new Promise((resolve,reject)=>{
   const s=document.createElement('script');s.src=BASE+'pdf.min.js';
   const t=setTimeout(()=>{lib=null;reject(Error('PDF 뷰어 로드 시간 초과'));},15000);
   s.onload=()=>{clearTimeout(t);if(window.pdfjsLib){window.pdfjsLib.GlobalWorkerOptions.workerSrc=BASE+'pdf.worker.min.js';resolve(window.pdfjsLib);}else{lib=null;reject(Error('PDF 뷰어 초기화 실패'));}};
   s.onerror=()=>{clearTimeout(t);lib=null;reject(Error('PDF 뷰어를 불러오지 못했습니다'));};
   document.head.appendChild(s);
  });
  return lib;
 }
 const toBytes=b64=>{const bin=atob(b64);const a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return a;};

 /* ---- 쉬운 보기: reads the report text from the PDF itself (nothing is stored). Any failure => caller shows the PDF only. ---- */
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const GRADES=['매우위험','위험','주의','보통','양호'];
 function toLines(items){
  const a=items.filter(i=>i&&typeof i.str==='string'&&i.transform).map(i=>({s:i.str,x:i.transform[4],y:i.transform[5]})).sort((p,q)=>q.y-p.y||p.x-q.x);
  const lines=[];let cur=null;
  for(const it of a){if(!cur||cur.y-it.y>3){cur={y:it.y,items:[]};lines.push(cur);}cur.items.push(it);}
  return lines.map(l=>l.items.sort((p,q)=>p.x-q.x).map(i=>i.s).join('').replace(/\s+/g,' ').trim()).filter(Boolean);
 }
 function joinWrapped(parts,wordWrap){
  let out='';
  for(const p of parts){
   if(!out){out=p;continue;}
   const lastTok=out.split(' ').pop();
   const sp=/[.,)!?]$/.test(out)||/^(것|수 |등 |및 |또한|또는|때문|때 |뿐|바 )/.test(p)||(wordWrap&&lastTok.length>1);
   out+=(sp?' ':'')+p;
  }
  return out;
 }
 function parseReport(pages,producer){
  const wordWrap=/itext/i.test(producer||'');
  const flat=pages.flat().join(' ');
  const g=/(\S+?)님의 안전운전\s*수준은\s*"([^"]+)"/.exec(flat);
  if(!g||!GRADES.includes(g[2].replace(/\s/g,'')))return null;
  const r={name:'',grade:g[2].replace(/\s/g,''),period:'',top:[],diag:[],recs:[]};
  const pm=/분석기간\s*:?\s*(\d{4}년\s*\d{1,2}월)/.exec(flat);if(pm)r.period=pm[1];
  const tm=/업종대비\s*위험운전행동이\s*((?:\[[^\]]+\]\s*,?\s*)+)순으로/.exec(flat);
  if(tm)r.top=[...tm[1].matchAll(/\[([^\]]+)\]/g)].map(x=>x[1].trim());
  r.diag=pages.flat().filter(l=>l.startsWith('⊙')).map(l=>l.replace(/^⊙\s*/,''));
  const nm=r.diag.map(l=>/^(\S+?)님의/.exec(l)).find(Boolean);r.name=nm?nm[1]:g[1].slice(-4);
  for(const lines of pages){
   if(!lines.slice(0,3).some(l=>l.includes('종합권고문')))continue;
   let sec=null;
   for(const l of lines.slice(1)){
    const h=/^(?:●\s*)?(\d+)\.\s*(.+)$/.exec(l);
    if(h&&!l.startsWith('·')){sec={title:h[2].trim(),parts:[]};r.recs.push(sec);continue;}
    if(sec)sec.parts.push(l);
   }
  }
  r.recs=r.recs.map(s=>({title:s.title.replace(/"/g,''),items:joinWrapped(s.parts,wordWrap).split(/\s*·\s*/).map(x=>x.trim()).filter(Boolean)})).filter(s=>s.items.length||s.title);
  if(!r.diag.length&&!r.recs.length)return null;
  return r;
 }
 const GCOL={'매우위험':'#b71c1c','위험':'#e65100','주의':'#f9a825','보통':'#7cb342','양호':'#2e7d32'};
 function easyHtml(r){
  const chips=GRADES.slice().reverse().map(x=>`<span class="ez-chip ${x===r.grade?'on':''}" style="${x===r.grade?'background:'+GCOL[x]+';border-color:'+GCOL[x]:''}">${x}</span>`).join('');
  return `<div class="ez-head">${esc(r.name)}님${r.period?' · '+esc(r.period):''}</div>
  <section class="ez-card"><div class="ez-lab">안전운전 수준</div><div class="ez-grade" style="color:${GCOL[r.grade]}">${esc(r.grade)}</div><div class="ez-chips">${chips}</div></section>
  ${r.top.length?`<section class="ez-card"><div class="ez-lab">업종 평균보다 많은 위험운전 행동</div><ol class="ez-top">${r.top.map(t=>`<li>${esc(t)}</li>`).join('')}</ol></section>`:''}
  ${r.diag.length?`<section class="ez-card"><div class="ez-lab">종합 진단</div><ul class="ez-ul">${r.diag.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></section>`:''}
  ${r.recs.length?`<section class="ez-card"><div class="ez-lab">안전운전 권고문</div>${r.recs.map(s=>`<h4 class="ez-h">${esc(s.title)}</h4><ul class="ez-ul">${s.items.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`).join('')}</section>`:''}
  <p class="ez-foot">그래프와 표는 위의 <b>원본 PDF</b> 탭에서 볼 수 있습니다.</p>`;
 }
 async function readEasy(doc){
  try{
   const pages=[];for(let n=1;n<=doc.numPages;n++){const p=await doc.getPage(n);const tc=await p.getTextContent();pages.push(toLines(tc.items));}
   let producer='';try{const m=await doc.getMetadata();producer=(m&&m.info&&(m.info.Producer||m.info.Creator))||'';}catch{}
   const r=parseReport(pages,producer);return r?easyHtml(r):null;
  }catch(err){console.warn('easy view unavailable',err);return null;}
 }
 async function open(base64,{title='',onClose=()=>{},footer=null}={}){
  const pdfjs=await load();
  const doc=await pdfjs.getDocument({data:toBytes(base64)}).promise;
  const easy=await readEasy(doc);
  const root=document.createElement('div');root.className='pv-root';
  root.innerHTML=`<div class="pv-bar"><div class="pv-title"></div><div class="pv-ctl"><span class="pv-zoomctl"><button class="pv-b" data-z="-1" aria-label="작게">－</button><button class="pv-b" data-z="1" aria-label="크게">＋</button></span><button class="pv-b pv-x">닫기</button></div></div>${easy?'<div class="pv-tabs"><button class="pv-tab on" data-tab="easy">쉬운 보기</button><button class="pv-tab" data-tab="pdf">원본 PDF</button></div>':''}<div class="pv-easy" hidden></div><div class="pv-body"></div>`;
  root.querySelector('.pv-title').textContent=title;
  document.body.appendChild(root);document.body.classList.add('pv-lock');
  const body=root.querySelector('.pv-body'),ez=root.querySelector('.pv-easy'),zc=root.querySelector('.pv-zoomctl');let zoom=1,token=0,closed=false,drawn=false,fs=1;
  try{const v=Number(localStorage.getItem('sd_ez_fs'));if([0,1,2].includes(v))fs=v;}catch{}
  if(footer){const f=document.createElement('div');f.className='pv-foot';root.appendChild(f);try{footer(f,[body,ez]);}catch(err){console.warn('footer failed',err);}}
  async function draw(){
   const my=++token;body.innerHTML='';drawn=true;
   const width=Math.max(240,body.clientWidth-8)*zoom;const dpr=Math.min(window.devicePixelRatio||1,2);
   for(let n=1;n<=doc.numPages;n++){
    if(closed||my!==token)return;
    const page=await doc.getPage(n);const v1=page.getViewport({scale:1});
    const scale=width/v1.width;const vp=page.getViewport({scale:scale*Math.min(dpr,2000/(v1.width*scale))});
    const cv=document.createElement('canvas');cv.width=Math.floor(vp.width);cv.height=Math.floor(vp.height);
    cv.style.width=Math.floor(width)+'px';cv.style.height=Math.floor(width*v1.height/v1.width)+'px';cv.className='pv-page';
    body.appendChild(cv);
    await page.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
   }
  }
  function close(){if(closed)return;closed=true;token++;root.remove();document.body.classList.remove('pv-lock');try{doc.destroy();}catch{}onClose();}
  root.querySelector('.pv-x').onclick=close;
  root.querySelectorAll('[data-z]').forEach(b=>b.onclick=()=>{zoom=Math.min(3,Math.max(1,zoom+Number(b.dataset.z)*0.5));draw().catch(()=>{});});
  function show(tab){
   const e=tab==='easy';ez.hidden=!e;body.style.display=e?'none':'';zc.style.display=e?'none':'';
   root.querySelectorAll('.pv-tab').forEach(t=>t.classList.toggle('on',t.dataset.tab===tab));
   if(!e&&!drawn)draw().catch(()=>{});
   setTimeout(()=>{(e?ez:body).dispatchEvent(new Event('scroll'));},50);
  }
  if(easy){
   ez.innerHTML=`<div class="ez-size"><span>글자 크기</span><button class="ez-s" data-fs="0">가</button><button class="ez-s" data-fs="1">가+</button><button class="ez-s" data-fs="2">가++</button></div><div class="ez-wrap">${easy}</div>`;
   const apply=()=>{ez.dataset.fs=fs;ez.querySelectorAll('.ez-s').forEach(b=>b.classList.toggle('on',Number(b.dataset.fs)===fs));};
   ez.querySelectorAll('.ez-s').forEach(b=>b.onclick=()=>{fs=Number(b.dataset.fs);try{localStorage.setItem('sd_ez_fs',fs);}catch{}apply();ez.dispatchEvent(new Event('scroll'));});apply();
   root.querySelectorAll('.pv-tab').forEach(t=>t.onclick=()=>show(t.dataset.tab));
   show('easy');
   return {close};
  }
  try{
   // No easy view: first page must render before we report success; later pages continue in the background.
   const first=await doc.getPage(1);const v1=first.getViewport({scale:1});
   const width=Math.max(240,body.clientWidth-8);const dpr=Math.min(window.devicePixelRatio||1,2);
   const scale=width/v1.width;const vp=first.getViewport({scale:scale*Math.min(dpr,2000/(v1.width*scale))});
   const cv=document.createElement('canvas');cv.width=Math.floor(vp.width);cv.height=Math.floor(vp.height);cv.style.width=Math.floor(width)+'px';cv.style.height=Math.floor(width*v1.height/v1.width)+'px';cv.className='pv-page';
   body.appendChild(cv);await first.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
   body.innerHTML='';draw().catch(()=>{});
  }catch(err){closed=true;root.remove();document.body.classList.remove('pv-lock');try{doc.destroy();}catch{}throw err;}
  return {close};
 }
 return {open,_parse:parseReport,_lines:toLines};
})();

if(typeof module!=='undefined'&&module.exports)module.exports=window.PdfViewer;
