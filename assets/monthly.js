/* Monthly report workspace. Uses the existing login; server verifies every request. */
window.MonthlyReports=(()=>{
 let ctx,users=[],rows=[],sigs=[],pending=[],owner="",epoch=0;
 const CONSENT='운행리포트를 확인하였으며, 안전하고 친절하게 운행하겠습니다.';
 const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $=s=>document.querySelector(s);
 const admin=()=>ctx.state.session.role==='admin';
 const api=async(action,data={})=>{const r=await fetch('/.netlify/functions/monthly',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:ctx.token(),action,data})});const v=await r.json();if(!r.ok)throw Error(v.error||'요청 실패');return v;};
 const run=fn=>async ev=>{const b=ev?.currentTarget;if(b)b.disabled=true;try{await fn(ev);}catch(x){ctx.toast(x.message,true);}finally{if(b)b.disabled=false;}};
 const sigOf=id=>sigs.find(x=>x.report_id===id);
 const status=r=>sigOf(r.id)?'서명 완료':(r.acknowledged_at||r.opened_at)?'열람(미서명)':r.published?'미열람':r.verified?'게시 대기':'검증 대기';
 const norm=x=>String(x??'').normalize('NFC').trim();
 const monthLabel=m=>{const [y,mo]=String(m).slice(0,7).split('-');return `${y}년 ${Number(mo)}월`;};
 const nameCell=u=>{const n=String(u.display_name||'').normalize('NFC'),l=String(u.login_id||'').normalize('NFC'),x=String(u.etas_name||'').normalize('NFC');
  if(x&&n===l&&n===x)return `<b>${e(u.display_name)}</b>`;
  const sub=[];if(l&&l!==n)sub.push(`로그인 ID ${e(u.login_id)}`);if(!x)sub.push('<b>공단 이름 미연결</b>');else if(x!==n)sub.push(`공단 이름 ${e(u.etas_name)}`);
  return `<b>${e(u.display_name)}</b>${sub.length?`<div class="small muted">${sub.join(' · ')}</div>`:''}`;};
 const opts=(selected)=>users.map(u=>`<option value="${u.id}" ${u.id===selected?'selected':''}>${e(u.etas_name||u.display_name)}${u.etas_name?'':' (공단이름 미연결)'} · ${e(u.employment)}${u.active?'':' · 접속중단'}</option>`).join('');
 const csv=(name,data)=>{const text='\ufeff'+data.map(r=>r.map(x=>'"'+String(x??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');save(name,new Blob([text],{type:'text/csv;charset=utf-8'}));};
 function save(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);}
 async function render(page,c){ctx=c;const seq=++epoch,auth=ctx.token(),who=ctx.state.session.user_id;
  if(owner!==who){users=[];rows=[];pending=[];owner=who;}
  if(!admin()&&['drivers','collector'].includes(page))throw Error('관리자 전용 화면입니다.');
  const [reportsData,usersData,sigData]=await Promise.all([api('list'),admin()?api('users'):Promise.resolve([]),api('sign_status').catch(()=>[])]);
  if(seq!==epoch||auth!==ctx.token())return;
  rows=reportsData;users=usersData;sigs=sigData;
  if(page==='drivers')return drivers();
  if(page==='collector')return collection();
  if(page==='feedback')return feedback();
  return reports(page);
 }
 function reports(page){
  if(!admin())return driverHome(page);
  $('#page').innerHTML=`<div class="card"><h3>운행습관 리포트 관리</h3><p>공단 원본 PDF · 월별 보관 · 열람 및 확인 기록</p><div class="toolbar"><label>시작월<input id="mrFrom" type="month"></label><label>종료월<input id="mrTo" type="month"></label>${admin()?`<label>기사<select id="mrUser"><option value="">전체</option>${opts()}</select></label>`:''}<button id="mrFilter" class="btn secondary">조회</button></div><div id="mrSummary"></div></div>${admin()?`<div class="card"><div class="toolbar"><button id="mrVerify" class="btn secondary">③ 선택 자료 내용·계정 검증 완료</button><button id="mrPublish" class="btn primary">④ 선택 자료 게시</button><button id="mrUnpublish" class="btn danger">선택 게시 취소</button><button id="mrDelete" class="btn danger">선택 자료 삭제</button><button id="mrExport" class="btn secondary">확인현황 CSV</button><button id="mrSheet" class="btn secondary">월별 서명용지 출력</button></div><p class="small">PDF를 열어 기사명과 분석월을 직접 대조한 뒤 검증 완료를 누르세요. 자동 내용 검증 완료를 의미하지 않습니다.</p></div>`:''}<div class="card"><div class="table-wrap" id="mrTable"></div></div>`;
  let stF='';
  const STS=['미열람','열람(미서명)','서명 완료','게시 대기','검증 대기'];
  function baseList(){return rows.filter(r=>(!$('#mrFrom').value||r.month.slice(0,7)>=$('#mrFrom').value)&&(!$('#mrTo').value||r.month.slice(0,7)<=$('#mrTo').value)&&(!$('#mrUser')?.value||r.user_id===$('#mrUser').value));}
  function shown(){return baseList().filter(r=>!stF||status(r)===stF);}
  function draw(){const all=baseList(),list=shown();
   $('#mrSummary').innerHTML=`<div class="stChips"><button type="button" class="stChip ${stF?'':'on'}" data-st="">전체 <b>${all.length}</b></button>${STS.map(x=>`<button type="button" class="stChip ${stF===x?'on':''}" data-st="${e(x)}">${e(x)} <b>${all.filter(r=>status(r)===x).length}</b></button>`).join('')}</div><p class="small">${stF?`'${e(stF)}' 상태 ${list.length}건만 표시 중 · `:''}목록 ${list.length}건 (조회 범위 전체 ${all.length}건)</p>`;
   document.querySelectorAll('.stChip').forEach(b=>b.onclick=()=>{stF=b.dataset.st;draw();});
   $('#mrTable').innerHTML=`<table><thead><tr>${admin()?'<th><input type="checkbox" id="mrAll" aria-label="전체 선택"></th>':''}<th>기사</th><th>분석월</th><th>파일</th><th>상태</th><th>서명일시</th></tr></thead><tbody>${list.map(r=>`<tr>${admin()?`<td><input type="checkbox" class="mrCheck" value="${r.id}"></td>`:''}<td>${e(r.etas_name)}</td><td>${e(r.month.slice(0,7))}</td><td>${r.has_pdf?`<button class="btn secondary" data-open="${r.id}" data-kind="pdf">PDF 열기</button>`:'PDF 없음'} ${admin()&&r.has_excel?`<button class="btn secondary" data-open="${r.id}" data-kind="excel">(이전) 엑셀</button>`:''}</td><td>${status(r)}</td><td>${!admin()?`<button class="btn primary" data-open="${r.id}" data-kind="pdf">${sigOf(r.id)?'다시 보기':'열어서 서명'}</button>`:e(sigOf(r.id)?new Date(sigOf(r.id).signed_at).toLocaleString('ko-KR'):'-')}</td></tr>`).join('')||'<tr><td colspan="6">해당 조건의 자료가 없습니다.</td></tr>'}</tbody></table>`;
   if($('#mrAll'))$('#mrAll').onchange=ev=>document.querySelectorAll('.mrCheck').forEach(x=>x.checked=ev.target.checked);
   document.querySelectorAll('[data-open]').forEach(b=>b.onclick=run(async()=>{const w=window.open('about:blank','_blank');if(w)w.opener=null;try{const x=await api('download',{id:b.dataset.open,kind:b.dataset.kind});if(!w)throw Error('팝업을 허용한 후 다시 여세요.');w.location=x.url;const r=rows.find(r=>r.id===b.dataset.open);if(!admin())await api('opened',{id:r.id,revision:r.revision});}catch(err){w?.close();throw err;}}));
   document.querySelectorAll('[data-ack]').forEach(b=>b.onclick=run(async()=>{const r=rows.find(r=>r.id===b.dataset.ack);await api('ack',{id:r.id,revision:r.revision});await render(page,ctx);}));
  }draw();$('#mrFilter').onclick=draw;
  if(admin()){
   const batch=action=>run(async()=>{const ids=[...document.querySelectorAll('.mrCheck:checked')].map(x=>x.value);if(!ids.length)throw Error('자료를 선택하세요.');if(!confirm(action==='verify'?'선택 자료의 PDF 내용과 기사 계정·분석월을 직접 확인했습니까?':'선택한 '+ids.length+'건을 처리할까요?'))return;let errors=[];for(const id of ids)try{await api(action,{id,revision:rows.find(r=>r.id===id).revision});}catch(x){errors.push(id+': '+x.message);}await render(page,ctx);if(errors.length)alert(errors.join('\n'));});
   $('#mrVerify').onclick=batch('verify');$('#mrPublish').onclick=batch('publish');$('#mrUnpublish').onclick=batch('unpublish');
   $('#mrSheet').onclick=()=>sheetDialog($('#mrFrom').value||[...rows].map(r=>r.month.slice(0,7)).sort().pop()||'');
   $('#mrDelete').onclick=run(async()=>{
    const ids=[...document.querySelectorAll('.mrCheck:checked')].map(x=>x.value);if(!ids.length)throw Error('삭제할 자료를 선택하세요.');
    const sel=ids.map(id=>rows.find(r=>r.id===id)).filter(Boolean);const pub=sel.filter(r=>r.published).length,sg=sel.filter(r=>sigOf(r.id)).length;
    const names=sel.slice(0,10).map(r=>`${r.etas_name} ${r.month.slice(0,7)}${r.published?' (게시됨)':''}`).join('\n')+(sel.length>10?`\n… 외 ${sel.length-10}건`:'');
    if(!confirm(`다음 ${sel.length}건을 완전히 삭제합니다.\nPDF 파일·열람 기록·서명 기록이 함께 삭제되며 되돌릴 수 없습니다.\n\n${names}`))return;
    if(pub||sg){const t=prompt(`게시된 자료 ${pub}건, 서명된 자료 ${sg}건이 포함되어 있습니다.\n기사 화면에서도 사라지고 서명도 삭제됩니다.\n계속하려면 '삭제'를 입력하세요.`);if(t==null||t.trim()!=='삭제'){ctx.toast('삭제를 취소했습니다.');return;}}
    let ok=0,fail=[],orphan=0;for(const r of sel){try{const x=await api('report_delete',{id:r.id});ok++;if(x.file_cleanup_failed)orphan++;}catch(err){fail.push(`${r.etas_name} ${r.month.slice(0,7)}: ${err.message}`);}}
    await render(page,ctx);ctx.toast(`${ok}건 삭제했습니다.${orphan?` (파일 정리 실패 ${orphan}건: 목록에서는 삭제됨)`:''}`);if(fail.length)alert(fail.join('\n'));
   });
   $('#mrExport').onclick=()=>csv('월별_확인현황.csv',[['기사','분석월','상태','열람일','서명일시'],...shown().map(r=>[r.etas_name,r.month,status(r),r.opened_at,sigOf(r.id)?.signed_at||''])]);
  }
 }

 const strokePath=st=>st.map(s=>s.length===1?`M${s[0][0]} ${s[0][1]}l0.1 0`:'M'+s.map(p=>p.join(' ')).join('L')).join('');
 const sigSvg=(st,w,h,color)=>`<svg viewBox="0 0 1000 300" width="${w}" height="${h}" role="img" aria-label="서명"><path d="${strokePath(st)}" fill="none" stroke="${color||'#0b2f50'}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
 function signPanel(box,bodies,r){
  const done=sigOf(r.id);
  const doneHtml=sg=>`<div class="sg-done"><b>✓ 확인·서명 완료</b> <span>${e(new Date(sg.signed_at).toLocaleString('ko-KR'))}</span>${sg.strokes?`<div class="sg-mini">${sigSvg(sg.strokes,200,60)}</div>`:''}<p class="sg-note">리포트가 교체되면 서명이 무효가 되어 다시 서명해야 합니다.</p></div>`;
  if(done){box.innerHTML=doneHtml(done);return;}
  box.innerHTML=`<button class="sg-open" type="button">확인 및 서명하기</button><div class="sg-panel" hidden><label class="sg-ck"><input type="checkbox" id="sgCk" checked><span>${e(CONSENT)}</span></label><p class="sg-hint" id="sgHint"></p><div class="sg-padwrap"><canvas id="sgPad" class="sg-pad"></canvas><div class="sg-ph" id="sgPh">여기에 손가락으로 서명</div></div><div class="sg-btns"><button type="button" class="sg-b" id="sgClear">다시 쓰기</button><button type="button" class="sg-b sg-go" id="sgSubmit" disabled>서명 제출</button></div><p class="sg-note">제출하면 수정할 수 없습니다.</p></div>`;
  const panel=box.querySelector('.sg-panel'),ck=box.querySelector('#sgCk'),hint=box.querySelector('#sgHint'),cv=box.querySelector('#sgPad'),ph=box.querySelector('#sgPh'),go=box.querySelector('#sgSubmit');
  let strokes=[],cur=null,atEnd=false,pts=0;
  const refresh=()=>{ck.disabled=false;hint.textContent='';go.disabled=!(ck.checked&&pts>=8);};
  const scrollers=[].concat(bodies);
  const checkEnd=()=>{if(scrollers.some(b=>b.offsetParent!==null&&b.scrollTop+b.clientHeight>=b.scrollHeight-60)){atEnd=true;refresh();}};
  scrollers.forEach(b=>b.addEventListener('scroll',checkEnd,{passive:true}));setTimeout(checkEnd,1500);setTimeout(checkEnd,4000);
  box.querySelector('.sg-open').onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden){size();checkEnd();}};
  let ctx2,W=0;
  function size(){const w=cv.parentElement.clientWidth;if(!w||w===W)return;W=w;const d=Math.min(window.devicePixelRatio||1,2);cv.width=w*d;cv.height=Math.round(w*0.3)*d;cv.style.width=w+'px';cv.style.height=Math.round(w*0.3)+'px';ctx2=cv.getContext('2d');ctx2.setTransform(d*w/1000,0,0,d*w/1000,0,0);redraw();}
  function redraw(){if(!ctx2)return;ctx2.clearRect(0,0,1000,300);ctx2.strokeStyle='#0b2f50';ctx2.lineWidth=8;ctx2.lineCap='round';ctx2.lineJoin='round';for(const s of strokes){ctx2.beginPath();ctx2.moveTo(s[0][0],s[0][1]);if(s.length===1)ctx2.lineTo(s[0][0]+0.1,s[0][1]);for(const q of s.slice(1))ctx2.lineTo(q[0],q[1]);ctx2.stroke();}}
  const pos=ev=>{const b=cv.getBoundingClientRect();return[Math.max(0,Math.min(1000,Math.round((ev.clientX-b.left)*1000/b.width))),Math.max(0,Math.min(300,Math.round((ev.clientY-b.top)*1000/b.width)))];};
  cv.addEventListener('pointerdown',ev=>{if(strokes.length>=40)return;ev.preventDefault();cv.setPointerCapture(ev.pointerId);cur=[pos(ev)];strokes.push(cur);pts++;ph.style.display='none';redraw();refresh();});
  cv.addEventListener('pointermove',ev=>{if(!cur)return;ev.preventDefault();const q=pos(ev),l=cur[cur.length-1];if(Math.abs(q[0]-l[0])+Math.abs(q[1]-l[1])>=4&&pts<3900){cur.push(q);pts++;redraw();refresh();}});
  const end=ev=>{if(cur){const q=pos(ev),l=cur[cur.length-1];if(q[0]!==l[0]||q[1]!==l[1]){cur.push(q);pts++;}cur=null;redraw();refresh();}};
  cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',()=>{cur=null;});
  cv.style.touchAction='none';
  box.querySelector('#sgClear').onclick=()=>{strokes=[];pts=0;cur=null;ph.style.display='';redraw();refresh();};
  ck.onchange=refresh;
  go.onclick=run(async()=>{
   if(!ck.checked||pts<8)return;
   await api('sign',{id:r.id,revision:r.revision,consent:CONSENT,strokes});
   sigs=await api('sign_status').catch(()=>sigs);
   const sg=sigOf(r.id)||{signed_at:new Date().toISOString(),strokes};box.innerHTML=doneHtml(sg);ctx.toast('서명이 저장되었습니다.');
  });
 }
 function sheetDialog(defMonth){
  let o=document.getElementById('sigOpt');if(o)o.remove();
  o=document.createElement('div');o.id='sigOpt';o.className='so-back';
  o.innerHTML=`<div class="so-box" role="dialog" aria-label="서명용지 출력 설정"><h3>월별 서명용지 출력</h3><label>분석월 <input type="month" id="soMonth" value="${e(defMonth)}"></label><fieldset><legend>출력 대상</legend><label><input type="radio" name="soScope" value="all" checked> 전체 (서명 완료자는 서명이 인쇄됨)</label><label><input type="radio" name="soScope" value="unsigned"> 미서명자만 (이름만 나오는 빈 서명칸 · 현장 서명용)</label><label><input type="radio" name="soScope" value="signed"> 서명 완료자만</label></fieldset><div class="so-btns"><button class="btn primary" id="soGo">용지 만들기</button><button class="btn secondary" id="soCancel">취소</button></div></div>`;
  document.body.appendChild(o);
  o.querySelector('#soCancel').onclick=()=>o.remove();
  o.querySelector('#soGo').onclick=run(async()=>{const m=o.querySelector('#soMonth').value;if(!/^\d{4}-\d{2}$/.test(m))throw Error('분석월을 선택하세요.');const scope=o.querySelector('input[name=soScope]:checked').value;await sigSheet(m,scope);o.remove();});
 }
 async function sigSheet(m,scope='all'){
  const res=await api('sign_sheet',{month:m+'-01'});
  const allRows=res.rows||[];const done=allRows.filter(x=>x.strokes).length;
  const rowsS=allRows.filter(x=>scope==='unsigned'?!x.strokes:scope==='signed'?!!x.strokes:true);
  const label={all:'전체',unsigned:'미서명자만',signed:'서명 완료자만'}[scope];
  const PER=15,PAGE=PER*2,pages=Math.max(1,Math.ceil(rowsS.length/PAGE));
  const when=t=>new Date(t).toLocaleString('ko-KR',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
  const col=(list,start)=>`<table class="ss-t2"><thead><tr><th>번호</th><th>기사명</th><th>서명</th><th>서명일시</th></tr></thead><tbody>${list.map((x,i)=>`<tr><td>${start+i+1}</td><td>${e(x.name)}</td><td>${x.strokes?sigSvg(x.strokes,'100%','13.5mm','#000'):''}</td><td class="ss-d">${x.signed_at?e(when(x.signed_at)):(scope==='all'?'미서명':'')}</td></tr>`).join('')}</tbody></table>`;
  const pageHtml=Array.from({length:pages},(_,p)=>{const base=p*PAGE,chunk=rowsS.slice(base,base+PAGE);
   return `<section class="ss-page"><div class="ss-head"><b>${e(monthLabel(m))} 운행습관 리포트 확인 서명용지${scope==='all'?'':' ('+label+')'}</b><span>${p+1} / ${pages}쪽</span></div><p class="ss-cons">${e(CONSENT)}</p><div class="ss-cols">${col(chunk.slice(0,PER),base)}${chunk.length>PER?col(chunk.slice(PER),base+PER):'<div class="ss-t2"></div>'}</div></section>`;}).join('');
  let o=document.getElementById('sigSheet');if(o)o.remove();
  o=document.createElement('div');o.id='sigSheet';
  o.innerHTML=`<div class="ss-bar"><b>${e(monthLabel(m))} 확인 서명용지 · ${e(label)} ${rowsS.length}명 · ${pages}쪽 (서명 완료 ${done}/${allRows.length}명)</b><button class="btn primary" id="ssPrint">인쇄 / PDF 저장</button><button class="btn secondary" id="ssClose">닫기</button></div>${rowsS.length?pageHtml:'<p class="ss-empty">해당하는 기사가 없습니다.</p>'}`;
  document.body.appendChild(o);document.body.classList.add('ss-on');
  o.querySelector('#ssClose').onclick=()=>{o.remove();document.body.classList.remove('ss-on');};
  o.querySelector('#ssPrint').onclick=()=>window.print();
 }
 async function openReport(id,page){
  const r=rows.find(x=>x.id===id);if(!r)throw Error('리포트를 찾을 수 없습니다. 화면을 새로고침하세요.');
  const ack=async()=>{if(!admin()){try{await api('open_ack',{id,revision:r.revision});}catch(err){ctx.toast('열람 기록 저장 실패: '+err.message,true);}}};
  // 1) Show the PDF inside the app (no PDF app, no new tab). 2) If that fails for any reason, fall back to the signed link.
  if(window.PdfViewer){
   try{
    const x=await api('download_bytes',{id,kind:'pdf'});
    await window.PdfViewer.open(x.base64,{title:monthLabel(r.month)+' 운행습관 리포트',onClose:()=>{render(page,ctx).catch(()=>{});},footer:admin()?null:(box,bodies)=>signPanel(box,bodies,r)});
    await ack();return;
   }catch(err){console.warn('in-app viewer failed, using link',err);}
  }
  const x=await api('download',{id,kind:'pdf'});
  await ack(); // record before leaving this page
  location.href=x.url;
 }
 const GUIDE_P=[
  '운행기록장치(디지털 운행기록계)의 설치와 기록 제출은 법으로 정해진 의무입니다. 제출된 기록은 아래 판단기준표에 따라 한국교통안전공단에서 운행리포트를 만들어 배포하고 있습니다.',
  '분석은 기록된 숫자가 기준이기에 도로사정이나 운행상황까지 반영되지 않습니다.',
  '시내버스 업종에 맞도록 산정기준 개선을 요청해 두었습니다. 이와 관련하여 좋은 의견이 있으시면 피드백 대화창을 이용해 주시기 바랍니다.'];
 const GUIDE_T=[
  ['과속','제한속도보다 20km/h 넘게 운행'],
  ['장기과속','제한속도보다 20km/h 넘게 3분 이상 운행'],
  ['급가속','초당 가속이 기준 이상: 6~10km/h 구간 8km/h, 11~20km/h 구간 7km/h, 21km/h 초과 6km/h'],
  ['급출발','5km/h 이하에서 출발하여 초당 8km/h 이상 가속'],
  ['급감속','초당 감속이 기준 이상(속도 6km/h 이상일 때): 30km/h 이하 9km/h, 50km/h 이하 10km/h, 50km/h 초과 12km/h'],
  ['급정지','초당 9km/h 이상 감속하여 5km/h 이하가 됨'],
  ['급진로변경','30km/h 이상에서 방향이 초당 8° 이상 바뀌며 차로를 급하게 변경'],
  ['급앞지르기','급진로변경과 같은 조건에서 초당 3km/h 이상 가속'],
  ['급좌우회전','25km/h 이상에서 3초 안에 60°~160° 회전'],
  ['급U턴','20km/h 이상에서 6초 안에 160°~180° 회전 (U턴 허용 장소 여부는 구분하지 않음)']];
 let drTab='mine';
 function guideView(){
  return `<section class="dr-card dr-guide">${GUIDE_P.map(t=>`<p class="dr-text">${(t.match(/[^.]+\./g)||[t]).map(x=>`<span class="dr-ln">${e(x.trim())}</span>`).join('')}</p>`).join('')}</section>
  <section class="dr-card dr-guide"><div class="dr-title">판단기준 (버스)</div><table class="dr-gt"><tbody>${GUIDE_T.map(([k,v])=>`<tr><th>${e(k)}</th><td>${e(v)}</td></tr>`).join('')}</tbody></table>
  <p class="dr-text dr-src">출처: 한국교통안전공단 eTAS 위험운전행동 기준(버스)</p></section>`;
 }
 function driverHome(page){
  const list=[...rows].sort((a,b)=>String(b.month).localeCompare(String(a.month)));
  const latest=list[0];
  const ackText=r=>sigOf(r.id)?`서명 완료 (${e(new Date(sigOf(r.id).signed_at).toLocaleDateString('ko-KR'))})`:'확인 후 서명이 필요합니다';
  const body=!latest?`<section class="dr-card"><div class="dr-title">아직 확인할 리포트가 없습니다</div><p class="dr-text">새 리포트가 올라오면 이 화면에 표시됩니다.</p></section>`
   :`<section class="dr-card">${sigOf(latest.id)?'':'<div class="dr-new">새 리포트가 있습니다</div>'}<div class="dr-title">${e(monthLabel(latest.month))} 운행습관 리포트</div><p class="dr-text ${sigOf(latest.id)?'dr-ok':''}">${ackText(latest)}</p>${latest.has_pdf?`<button class="dr-btn" data-open="${latest.id}">리포트 보기</button>`:'<p class="dr-text">리포트 파일을 준비 중입니다.</p>'}</section>`;
  const past=list.slice(1).filter(r=>r.has_pdf);
  const tabs=`<div class="dr-tabs"><button type="button" class="dr-tab ${drTab==='mine'?'on':''}" data-tab="mine">내 리포트</button><button type="button" class="dr-tab ${drTab==='guide'?'on':''}" data-tab="guide">설명</button></div>`;
  const main=drTab==='guide'?guideView():`${body}${past.length?`<div class="dr-sub">지난 리포트</div>${past.map(r=>`<button class="dr-row" data-open="${r.id}"><span>${e(monthLabel(r.month))}</span><span class="dr-state ${sigOf(r.id)?'ok':''}">${sigOf(r.id)?'서명 완료':'눌러서 보기'}</span></button>`).join('')}`:''}`;
  $('#page').innerHTML=`<div class="dr-wrap">${tabs}${main}</div>`;
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{drTab=b.dataset.tab;driverHome(page);});
  document.querySelectorAll('[data-open]').forEach(b=>b.onclick=run(()=>openReport(b.dataset.open,page)));
 }

 function collection(){
  $('#page').innerHTML=`<div class="card"><h3>① PC에서 공단 자료 수집</h3><p>PC의 <b>공단 수집기(run.bat)</b>를 실행하세요. 명부 불러오기 → 크롬으로 공단 열기·로그인 → 명단 점검 → 1명 시험 → 수집 → 실패·미완료 건 확인 순서입니다.</p><p class="notice warn">수집이 끝난 PDF 파일을 아래에서 등록합니다. 수동으로 받은 자료도 같은 방법으로 등록할 수 있습니다. 먼저 기사 계정 화면에서 공단 이름 연결 상태를 확인하세요.</p><button id="rosterExport" class="btn secondary">수집용 기사명부 내보내기</button></div><div class="card"><h3>② PDF 검증 및 웹 등록</h3><p>파일명: 기사명(YYYY-MM).pdf. 여러 파일을 선택할 수 있습니다. 로컬 원본은 그대로 유지합니다. 파일당 3MB 이하.</p><input type="file" id="mrFiles" multiple accept=".pdf"><div class="toolbar"><button id="mrScan" class="btn secondary">선택 파일 검사·계정 연결</button><button id="mrUpload" class="btn primary">체크한 정상 파일 웹 등록</button><button id="mrFailures" class="btn secondary">확인 필요 목록 CSV</button></div><p>파일명에서 기사명을 찾지 못하면 계정을 직접 선택하세요. 내용 대조는 등록 후 월별 보고서 화면에서 진행합니다.</p><div class="table-wrap" id="mrQueue"></div></div>`;
  $('#rosterExport').onclick=()=>save('기사명부.json',new Blob([JSON.stringify(users.map(u=>({id:u.id,name:u.etas_name||u.display_name,employment:u.employment,effective_date:u.effective_date,active:u.active})),null,2)],{type:'application/json'}));
  const draw=()=>{$('#mrQueue').innerHTML=`<table><tr><th>선택</th><th>파일</th><th>기사 연결</th><th>분석월</th><th>상태</th></tr>${pending.map((p,i)=>`<tr><td><input class="pq" data-i="${i}" type="checkbox" ${p.ok&&!p.state.startsWith('등록 완료')?'checked':''}></td><td>${e(p.file.name)}</td><td><select data-map="${i}"><option value="">선택</option>${opts(p.user)}</select></td><td><input type="month" data-month="${i}" value="${e(p.month)}"></td><td>${e(p.state)}</td></tr>`).join('')}</table>`;
   document.querySelectorAll('[data-map]').forEach(x=>{x.value=pending[x.dataset.map].user||'';x.onchange=()=>pending[x.dataset.map].user=x.value;});document.querySelectorAll('[data-month]').forEach(x=>x.onchange=()=>pending[x.dataset.month].month=x.value);
  };
  $('#mrScan').onclick=run(async()=>{pending=[];for(const file of $('#mrFiles').files){const m=file.name.match(/^(.+)\((\d{4}-(?:0[1-9]|1[0-2]))\)\.pdf$/i);const ext=file.name.split('.').pop().toLowerCase();let ok=false;try{const b=new Uint8Array(await file.slice(0,8).arrayBuffer());const hex=[...b].map(v=>v.toString(16).padStart(2,'0')).join('');ok=file.size>0&&file.size<=3*1024*1024&&(ext==='pdf'?new TextDecoder().decode(b).startsWith('%PDF-'):ext==='xls'?hex==='d0cf11e0a1b11ae1':ext==='xlsx'&&hex.startsWith('504b0304'));}catch{}const base=norm(m?.[1]);let matches=users.filter(u=>norm(u.etas_name)===base);let willLink=false;
   if(!matches.length&&base){const cand=users.filter(u=>!u.etas_name&&norm(u.display_name)===base);if(cand.length===1){matches=cand;willLink=true;}}
   pending.push({file,ext,base,month:m?.[2]||'',user:matches.length===1?matches[0].id:'',ok,state:!ok?'파일 형식/용량 확인 필요':matches.length!==1?'기사 연결 확인 필요':willLink?'등록 대기 (공단 이름 자동 연결)':'등록 대기'});}draw();});
  $('#mrUpload').onclick=run(async()=>{const selected=[...document.querySelectorAll('.pq:checked')].map(x=>Number(x.dataset.i));for(const i of selected){const p=pending[i];try{if(!p.ok||!p.user||!/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month))throw Error('파일·기사·분석월 확인 필요');const acct=users.find(x=>x.id===p.user);
    if(acct&&!acct.etas_name){if(!p.base)throw Error('파일명에서 기사명을 읽지 못해 공단 이름을 연결할 수 없습니다.');
     if(norm(acct.display_name)!==p.base&&!confirm(`계정 '${acct.display_name}'에 공단 이름 '${p.base}'을(를) 연결하고 등록할까요?`))throw Error('공단 이름 연결을 취소했습니다.');
     await api('link_one',{user_id:acct.id,etas_name:p.base});acct.etas_name=p.base;}
    p.state='등록 중';draw();const b64=await new Promise((res,rej)=>{const f=new FileReader();f.onload=()=>res(f.result.split(',')[1]);f.onerror=rej;f.readAsDataURL(p.file);});const r=await api('upload',{kind:p.ext==='pdf'?'pdf':'excel',ext:p.ext,user_id:p.user,month:p.month+'-01',base64:b64});p.state=r.duplicate?'등록 완료 (동일 원본)':'등록 완료';}catch(err){p.state='실패: '+err.message;}draw();}ctx.toast('등록 처리가 끝났습니다. 월별 보고서에서 내용을 검증하세요.');});
  $('#mrFailures').onclick=()=>csv('등록_확인필요.csv',[['파일','기사계정','분석월','상태'],...pending.filter(p=>!p.state.startsWith('등록 완료')).map(p=>[p.file.name,p.user,p.month,p.state])]);draw();
 }
 function drivers(){
  lkLoad();lfLoad();
  $('#page').innerHTML=`<div id="lkBox"></div><div id="lfBox"></div><div class="card"><div class="drv-hd"><h3>기사 계정·공단 이름 연결</h3><div class="drv-act"><button id="newDriver" class="btn primary">신규 기사 등록</button><button id="linkAll" class="btn secondary">전체 연결 (미연결 기사)</button></div></div><p>계정 삭제는 접속 중단 방식입니다. 과거 보고서·피드백은 보존됩니다. 휴직 여부와 접속 허용은 별개입니다.</p><p id="drvSummary"></p><div id="usBox"></div><div class="drv-flt"><label>재직 구분 <select id="empFilter"><option value="재직">재직</option><option value="휴직">휴직</option><option value="퇴사">퇴사</option><option value="">전체</option></select></label> <label>비밀번호 <select id="pwFilter"><option value="">전체</option><option value="tried">접속했지만 미변경</option><option value="never">미접속</option><option value="done">변경 완료</option></select></label></div><div class="table-wrap"><table><tr><th>기사</th><th>재직</th><th>접속</th><th>비밀번호</th><th>최근 로그인</th><th>관리</th></tr>${users.map(u=>`<tr data-uid="${u.id}" data-emp="${e(u.employment||'재직')}" data-pw="${!u.must_change_password?'done':(u.last_login_at?'tried':'never')}"><td>${nameCell(u)}</td><td>${e(u.employment||'재직')}</td><td>${u.active?'허용':'중단'}</td><td>${u.must_change_password?(u.last_login_at?'<b>미변경</b>':'미변경 (미접속)'):'변경 완료'}</td><td>${u.last_login_at?e(new Date(u.last_login_at).toLocaleString('ko-KR')):'-'}</td><td><button class="btn secondary" data-edit="${u.id}">정보·연결 수정</button> <button class="btn secondary" data-reset="${u.id}">비밀번호 초기화</button> <button class="btn danger" data-delete="${u.id}">계정 삭제(접속중단)</button></td></tr>`).join('')}</table></div></div>`;
  let usF='';const usOk=r=>!usF||(r.dataset.us||'').split(' ').includes(usF);
  const drvApply=()=>{const emp=$('#empFilter').value,pw=$('#pwFilter').value;
   const grp=users.filter(u=>!emp||(u.employment||'재직')===emp);
   const never=grp.filter(u=>u.must_change_password&&!u.last_login_at).length,tried=grp.filter(u=>u.must_change_password&&u.last_login_at).length,done=grp.filter(u=>!u.must_change_password).length;
   $('#drvSummary').innerHTML=`<b>${emp||'전체'} ${grp.length}명</b> · 변경 완료 <b>${done}</b> · 접속했지만 미변경 <b>${tried}</b> · 미접속 <b>${never}</b> · 공단 이름 미연결 <b>${grp.filter(u=>!u.etas_name).length}</b>`;
   document.querySelectorAll('tr[data-pw]').forEach(r=>{r.style.display=(!emp||r.dataset.emp===emp)&&(!pw||r.dataset.pw===pw)&&usOk(r)?'':'none';});};
  $('#empFilter').onchange=drvApply;$('#pwFilter').onchange=drvApply;drvApply();
  /* v2.8.0 사용 현황: 새 서버 함수(관리자 전용)에서 받아 요약 카드·14일 막대·표 열을 채운다. 실패해도 기존 화면은 그대로 쓴다. */
  (async()=>{try{
   const res=await api('ud_list');if(ctx.state.page!=='drivers'||!$('#usBox'))return;
   const kst=ms=>new Date(ms+9*3600000).toISOString().slice(0,10),dd=ds=>Math.round((Date.parse(res.today)-Date.parse(ds))/864e5);
   const hm=ms=>{const d=new Date(ms+9*3600000);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');};
   const dur=s=>{const m=Math.floor(s/60);return m<60?m+'분':Math.floor(m/60)+'시간 '+(m%60)+'분';};
   const by={};let c0=0,c7=0,cIdle=0,cNever=0;
   for(const x of res.rows){const lu=x.last_used?Date.parse(x.last_used):null,n=lu===null?null:dd(kst(lu));x.n=n;by[x.id]=x;
    if(lu===null)cNever++;else{if(n===0)c0++;if(n<=7)c7++;if(n>7)cIdle++;}}
   const max=Math.max(1,...res.daily.map(d=>d.n));
   const bars=res.daily.map((d,i)=>`<div class="us-bar${i===res.daily.length-1?' today':''}" title="${e(d.day)} ${d.n}명">${d.n?e(d.n):''}<i style="height:${Math.round(d.n/max*60)}px"></i></div>`).join('');
   const ax=res.daily.map(d=>`<span>${Number(d.day.slice(8))}</span>`).join('');
   $('#usBox').innerHTML=`<div class="us-cards"><div class="us-card"><small>오늘 사용</small><b>${c0}명</b></div><div class="us-card"><small>최근 7일 사용</small><b>${c7}명</b></div><div class="us-card"><small>7일 넘게 미사용</small><b>${cIdle}명</b></div><div class="us-card"><small>한 번도 안 연</small><b>${cNever}명</b></div></div>
    <small class="muted">일별 이용자 수(그날 앱을 한 번이라도 연 기사) · ${res.since?e(res.since.slice(5).replace('-','/'))+'부터 집계, 그 전 날짜는 0으로 보입니다':'집계는 이 버전을 배포한 날부터 시작됩니다'}</small>
    <div class="us-bars">${bars}</div><div class="us-ax">${ax}</div>
    <div class="us-chips"><button type="button" class="us-chip on" data-f="">전체</button><button type="button" class="us-chip" data-f="idle">7일 넘게 미사용</button><button type="button" class="us-chip" data-f="never">한 번도 안 연</button><button type="button" class="us-chip" data-f="short">누적 5분 미만</button></div>`;
   const tbl=document.querySelector('.table-wrap table'),hr=tbl&&tbl.rows[0];
   if(hr){const th=[...hr.cells].findIndex(c=>c.textContent.trim()==='최근 로그인');
    if(th>=0){const href=hr.cells[th];['마지막 사용','접속 일수','접속 횟수','누적 사용','기기','리포트·서명'].forEach(t=>{const c=document.createElement('th');c.textContent=t;hr.insertBefore(c,href);});
     tbl.querySelectorAll('tr[data-uid]').forEach(r=>{const x=by[r.dataset.uid],tags=[],ref=r.cells[th];const cell=h=>{const c=document.createElement('td');c.innerHTML=h;r.insertBefore(c,ref);};
      if(!x){for(let i=0;i<6;i++)cell('-');return;}
      const lu=x.last_used?Date.parse(x.last_used):null;
      cell(lu===null?'<span class="us-bad">기록 없음</span>':(x.n===0?'오늘 '+hm(lu):`${Number(kst(lu).slice(5,7))}/${Number(kst(lu).slice(8))} ${hm(lu)}`+(x.n>7?` <span class="us-warn">· ${x.n}일 전</span>`:'')));
      cell(x.days?e(x.days)+'일':'-');cell(x.opens?e(x.opens)+'회':'-');cell(dur(x.active_seconds));cell(e(x.device||'-'));
      cell(x.rep_total?`열람 ${x.rep_open}/${x.rep_total} · 서명 ${x.signed}`:'없음');
      if(lu===null)tags.push('never');else if(x.n>7)tags.push('idle');if(x.active_seconds<300)tags.push('short');r.dataset.us=tags.join(' ');});}}
   $('#usBox').querySelectorAll('.us-chip').forEach(b=>b.onclick=()=>{usF=b.dataset.f;$('#usBox').querySelectorAll('.us-chip').forEach(x=>x.classList.toggle('on',x===b));drvApply();});
  }catch(x){const b=$('#usBox');if(b)b.innerHTML='<small class="muted">사용 현황을 불러오지 못했습니다. 아래 기사 목록은 그대로 쓸 수 있습니다.</small>';}})();
  function form(u={}){ctx.openModal(`<h3>${u.id?'기사 수정':'신규 기사 등록'}</h3><label>로그인 ID<input id="uLogin" value="${e(u.login_id||'')}" ${u.id?'disabled':''}></label>${u.id?'':'<label>초기 비밀번호 (6자 이상)<input id="uPw" type="password"></label>'}<label>공단 기사명 (B 등 표식 포함)<input id="uName" value="${e(u.etas_name||u.display_name||'')}"></label><label>재직 상태<select id="uState">${['재직','휴직','퇴사'].map(s=>`<option ${s===u.employment?'selected':''}>${s}</option>`).join('')}</select></label><label>적용일<input type="date" id="uDate" value="${e(u.effective_date||new Date().toLocaleDateString('sv-SE'))}"></label><label><input type="checkbox" id="uActive" ${u.active!==false?'checked':''}>접속 허용</label><button id="uSave" class="btn primary">저장</button>`);$('#uSave').onclick=run(async()=>{await api('user_save',{id:u.id||null,login_id:$('#uLogin').value,password:$('#uPw')?.value,etas_name:$('#uName').value,employment:$('#uState').value,effective_date:$('#uDate').value,active:$('#uActive').checked});ctx.closeModal();await render('drivers',ctx);});}
  $('#newDriver').onclick=()=>form();
  $('#linkAll').onclick=run(async()=>{const n=users.filter(u=>!u.etas_name).length;if(!n){ctx.toast('모든 기사가 이미 연결되어 있습니다.');return;}
   if(!confirm(`공단 이름이 연결되지 않은 기사 ${n}명을 계정 이름과 같은 공단 이름으로 연결합니다.\n이미 연결된 기사는 바꾸지 않습니다. 계속할까요?`))return;
   const r=await api('link_all');
   const list=(a)=>a.length?`<p>${a.map(x=>e(x)).join(', ')}</p>`:'<p>없음</p>';
   ctx.openModal(`<h3>전체 연결 결과</h3><p>새로 연결 <b>${r.linked}</b>명 · 이미 연결 ${r.already}명</p><h4>같은 이름이 있어 연결하지 못함 (${r.conflicts.length}명)</h4>${list(r.conflicts)}<h4>이름이 비어 있어 연결하지 못함 (${r.empty.length}명)</h4>${list(r.empty)}<p class="small">연결하지 못한 기사는 기사 계정 화면에서 '정보·연결 수정'으로 직접 연결하세요.</p>`);
   await render('drivers',ctx);});document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>form(users.find(u=>u.id===b.dataset.edit)));
  document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=run(async()=>{if(confirm('로그인을 차단하고 기존 세션을 종료합니다. 과거 자료는 보존합니다. 진행할까요?')){await api('user_delete',{id:b.dataset.delete});await render('drivers',ctx);}}));
  document.querySelectorAll('[data-reset]').forEach(b=>b.onclick=run(async()=>{if(confirm('기존 방식대로 초기 비밀번호 1111로 초기화할까요?')){await ctx.rpc('admin_reset_password2',{p_token:ctx.token(),p_user_id:b.dataset.reset});ctx.toast('초기화 완료. 첫 로그인 시 변경해야 합니다.');}}));
 }

 /* 로그인 실패 후 아직 로그인하지 못한 기사 목록(7일). 로그인에 성공하면 자동으로 빠진다. */
 async function lfLoad(){
  try{const r=await api('lf_list');if(ctx.state.page!=='drivers'||!$('#lfBox'))return;const rows=r.rows||[];
   if(!rows.length){$('#lfBox').innerHTML='';return;}
   const t=x=>new Date(x).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
   $('#lfBox').innerHTML=`<div class="card lf-card"><div class="drv-hd"><h3>로그인 못 한 기사님 ${rows.length}명</h3><small class="muted">최근 7일 · 로그인에 실패한 뒤 아직 성공하지 못한 분입니다. 성공하면 자동으로 빠집니다.</small></div>${rows.map(x=>`<div class="lk-row"><span><b>${e(x.display_name||x.login_id)}</b> <small class="muted">${e(x.login_id)}</small><br><small class="muted">실패 ${x.fails}회 · 마지막 시도 ${t(x.last_at)}${x.locked_at?' · 잠긴 적 있음':''} · ${x.last_login_at?'이전 로그인 '+t(x.last_login_at):'한 번도 로그인한 적 없음'}</small></span><button class="btn secondary" data-lfreset="${e(x.user_id)}">비밀번호 1111로 초기화</button></div>`).join('')}</div>`;
   $('#lfBox').querySelectorAll('[data-lfreset]').forEach(b=>b.onclick=run(async()=>{if(confirm('기존 방식대로 초기 비밀번호 1111로 초기화할까요?')){await ctx.rpc('admin_reset_password2',{p_token:ctx.token(),p_user_id:b.dataset.lfreset});ctx.toast('초기화 완료. 첫 로그인 시 변경해야 합니다.');}}));
  }catch(x){}}
 async function lkLoad(){
  try{const rows=await api('la_locked');if(ctx.state.page!=='drivers'||!$('#lkBox'))return;
   if(!rows.length){$('#lkBox').innerHTML='';return;}
   $('#lkBox').innerHTML=`<div class="card lk-card"><div class="drv-hd"><h3>잠긴 로그인 ${rows.length}건</h3><small class="muted">비밀번호 5회 실패로 잠김 · 시간이 지나면 자동으로 풀립니다</small></div>${rows.map(r=>`<div class="lk-row"><span><b>${e(r.display_name||r.login_id)}</b> <small class="muted">${r.role==='admin'?'관리자':'기사'} · ${Math.max(1,Math.ceil(r.seconds_left/60))}분 남음</small></span><button class="btn primary" data-unlock="${e(r.login_id)}">잠금 해제</button></div>`).join('')}</div>`;
   $('#lkBox').querySelectorAll('[data-unlock]').forEach(b=>b.onclick=run(async()=>{await api('la_unlock',{login_id:b.dataset.unlock});ctx.toast('잠금을 풀었습니다.');await lkLoad();}));
  }catch(x){}}
 async function adminAccts(c){ctx=c;const box=$('#adminAcctBox');if(!box)return;
  let list;try{list=await api('la_admins');}catch(x){box.innerHTML='';return;}
  if(ctx.state.page!=='settings'||!$('#adminAcctBox'))return;
  const fmt=t=>t?new Date(t).toLocaleDateString('ko-KR'):'없음';
  box.innerHTML=`<div class="card"><div class="drv-hd"><h3>관리자 계정</h3><div class="drv-act"><button id="adNew" class="btn primary">+ 관리자 추가</button></div></div><p class="small muted">새 관리자는 이 카드를 제외한 관리자 화면을 모두 쓸 수 있습니다. 이 카드는 마스터 관리자에게만 보입니다. 삭제는 사용 중지 방식이며 과거 기록은 보존됩니다.</p>${list.map(a=>`<div class="lk-row"><span><b>${e(a.display_name)}</b> <small class="muted">${e(a.login_id)} · 마지막 로그인 ${fmt(a.last_login_at)}</small> ${a.is_master?'<span class="us-chip on">마스터</span>':a.active?'':'<span class="us-bad">사용 중지</span>'}</span>${a.is_master?'':`<span class="lk-btns"><button class="btn secondary" data-ad="name" data-id="${a.id}" data-v="${e(a.display_name)}">이름 변경</button><button class="btn secondary" data-ad="pw" data-id="${a.id}">비밀번호 지정</button><button class="btn secondary" data-ad="act" data-id="${a.id}" data-on="${a.active?1:0}">${a.active?'사용 중지':'다시 사용'}</button></span>`}</div>`).join('')}</div>`;
  const again=()=>adminAccts(ctx);
  $('#adNew').onclick=()=>{ctx.openModal(`<h3>관리자 추가</h3><label>로그인 ID<input id="adLogin" autocomplete="off"></label><label>표시 이름 (예: 서준백 계장)<input id="adName" autocomplete="off"></label><label>첫 비밀번호 (8자 이상)<input id="adPw" type="password" autocomplete="new-password"></label><p class="small muted">첫 비밀번호는 본인에게 직접 알려주세요. 본인이 처음 로그인할 때 바꾸게 됩니다.</p><button id="adSave" class="btn primary">추가</button>`);
   $('#adSave').onclick=run(async()=>{await api('la_admin_create',{login_id:$('#adLogin').value,display_name:$('#adName').value,password:$('#adPw').value});ctx.closeModal();ctx.toast('관리자를 추가했습니다.');await again();});};
  box.querySelectorAll('[data-ad]').forEach(b=>b.onclick=run(async()=>{const id=b.dataset.id,k=b.dataset.ad;
   if(k==='act'){const on=b.dataset.on==='1';if(!confirm(on?'이 관리자의 로그인을 막고 접속 중인 화면도 종료합니다. 진행할까요?':'이 관리자를 다시 사용하게 할까요?'))return;await api('la_admin_update',{id,active:!on});ctx.toast('변경했습니다.');await again();return;}
   if(k==='name'){ctx.openModal(`<h3>표시 이름 변경</h3><label>표시 이름<input id="adName2" value="${e(b.dataset.v)}"></label><button id="adSave2" class="btn primary">저장</button>`);
    $('#adSave2').onclick=run(async()=>{await api('la_admin_update',{id,display_name:$('#adName2').value});ctx.closeModal();ctx.toast('변경했습니다.');await again();});return;}
   ctx.openModal(`<h3>비밀번호 지정</h3><label>새 비밀번호 (8자 이상)<input id="adPw2" type="password" autocomplete="new-password"></label><p class="small muted">접속 중인 화면은 종료되고, 다음 로그인 때 본인이 비밀번호를 바꾸게 됩니다.</p><button id="adSave3" class="btn primary">지정</button>`);
   $('#adSave3').onclick=run(async()=>{await api('la_admin_set_password',{id,password:$('#adPw2').value});ctx.closeModal();ctx.toast('비밀번호를 지정했습니다.');});
  }));
 }
 async function convo(id,box,onChange){
  const messages=await api('messages',{user_id:id});
  box.innerHTML=`<div>${messages.map(m=>`<article class="card"><b>${e(m.author_name)} · ${e(m.kind)} ${m.internal?'[관리자 내부]':''}</b><small> ${e(new Date(m.created_at).toLocaleString('ko-KR'))}</small>${admin()&&m.author_id===ctx.state.session.user_id?` <button class="btn danger" data-msgdel="${m.id}">삭제</button>`:''}<p style="white-space:pre-wrap">${e(m.body)}</p></article>`).join('')||'<p>등록된 대화가 없습니다.</p>'}</div><label>관련 리포트<select id="msgReport"><option value="">일반 대화</option>${rows.filter(r=>r.user_id===id).map(r=>`<option value="${r.id}">${e(monthLabel(r.month))}</option>`).join('')}</select></label>${admin()?'<label>분류<select id="msgKind"><option>피드백</option><option>민원</option><option>사고</option><option>지도</option></select></label><label><input type="checkbox" id="msgInternal">관리자 내부 메모 (기사에게 숨김)</label>':''}<textarea id="msgText" maxlength="5000" rows="4" placeholder="${admin()?'피드백 내용을 입력하세요':'관리자에게 전할 내용을 입력하세요'}"></textarea><button id="msgSend" class="btn primary">${admin()?'기록 저장':'보내기'}</button>`;
  box.querySelectorAll('[data-msgdel]').forEach(b=>b.onclick=run(async()=>{if(!confirm('이 피드백을 삭제할까요? 삭제하면 기사 화면에서도 사라지며 되돌릴 수 없습니다.'))return;await api('message_delete',{id:b.dataset.msgdel});ctx.toast('삭제했습니다.');await convo(id,box,onChange);if(onChange)await onChange();}));
  box.querySelector('#msgSend').onclick=run(async()=>{await api('message_add',{user_id:id,report_id:box.querySelector('#msgReport').value||null,body:box.querySelector('#msgText').value,internal:box.querySelector('#msgInternal')?.checked||false,kind:box.querySelector('#msgKind')?.value||'피드백'});await convo(id,box,onChange);if(onChange)await onChange();});
 }
 async function feedback(){
  if(!admin()){
   $('#page').innerHTML=`<div class="card"><h3>피드백 대화창</h3><p class="muted">관리자와 주고받는 피드백입니다.</p><div id="msgBody"></div></div>`;
   await convo(ctx.state.session.user_id,$('#msgBody'));
   api('feedback_seen').catch(()=>{});
   return;
  }
  let threads=await api('thread_list').catch(()=>[]),sel='',flt='',q='';
  const tOf=id=>threads.find(t=>t.user_id===id);
  const nm=u=>u.etas_name||u.display_name;
  const ago=t=>{const d=new Date(t),n=new Date(),df=Math.round((new Date(n.getFullYear(),n.getMonth(),n.getDate())-new Date(d.getFullYear(),d.getMonth(),d.getDate()))/86400000);return df<=0?d.toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false}):df===1?'어제':d.toLocaleDateString('ko-KR',{month:'numeric',day:'numeric'});};
  $('#page').innerHTML=`<div class="card"><h3>기사별 피드백 대화창</h3><button type="button" class="btn primary" id="bcOpen">전체 기사 일괄발송</button><p class="small" id="fbSum"></p><div class="stChips" id="fbChips"></div><input id="fbSearch" class="fbSearch" type="search" placeholder="기사 이름 검색" autocomplete="off"><div class="fbWrap"><div class="fbList" id="fbList"></div><div class="fbConvo" id="msgBody"><p class="muted">왼쪽 목록에서 기사를 선택하면 대화가 열립니다.</p></div></div></div>`;
  function drawList(){
   const withMsg=users.filter(u=>tOf(u.id)),newN=withMsg.filter(u=>tOf(u.id).new_count>0).length;
   $('#fbSum').textContent=`새 글 ${newN}명 · 피드백 있는 기사 ${withMsg.length}명 · 전체 ${users.length}명`;
   $('#fbChips').innerHTML=[['','전체'],['has','피드백 있음'],['new','새 글']].map(([k,l])=>`<button type="button" class="stChip ${flt===k?'on':''}" data-f="${k}">${l} <b>${k==='new'?newN:k==='has'?withMsg.length:users.filter(u=>tOf(u.id)||u.employment==='재직').length}</b></button>`).join('');
   $('#fbChips').querySelectorAll('.stChip').forEach(b=>b.onclick=()=>{flt=b.dataset.f;drawList();});
   const needle=norm(q).toLowerCase();
   const list=users.filter(u=>{const t=tOf(u.id);if(flt==='new'&&!(t&&t.new_count>0))return false;if(flt==='has'&&!t)return false;if(!flt&&!t&&u.employment!=='재직')return false;return !needle||(nm(u)+' '+u.display_name+' '+u.login_id).toLowerCase().includes(needle);})
    .sort((a,b)=>{const ta=tOf(a.id),tb=tOf(b.id),na=ta&&ta.new_count>0?1:0,nb=tb&&tb.new_count>0?1:0;if(na!==nb)return nb-na;if(!!ta!==!!tb)return ta?-1:1;if(ta&&tb)return String(tb.last_at).localeCompare(String(ta.last_at));return nm(a).localeCompare(nm(b),'ko');});
   $('#fbList').innerHTML=list.map(u=>{const t=tOf(u.id);return `<button type="button" class="fbRow ${u.id===sel?'sel':''} ${t&&t.new_count>0?'isnew':''} ${t?'':'none'}" data-u="${u.id}"><span class="fbTop"><span class="fbName">${e(nm(u))}</span>${t&&t.new_count>0?`<span class="fbNew">새 글 ${t.new_count}</span>`:''}${t?`<span class="fbCnt">${t.total}건</span><span class="fbTime">${e(ago(t.last_at))}</span>`:'<span class="fbCnt">피드백 없음</span>'}</span>${t?`<span class="fbPrev">${t.last_internal?'[내부] ':t.last_by_driver?'[기사] ':'[관리자] '}${e(t.last_body)}</span>`:''}</button>`;}).join('')||'<p class="muted" style="padding:10px">해당하는 기사가 없습니다.</p>';
   $('#fbList').querySelectorAll('.fbRow').forEach(b=>b.onclick=run(()=>openThread(b.dataset.u)));
  }
  const refresh=async()=>{threads=await api('thread_list').catch(()=>threads);const t=tOf(sel);if(t&&t.new_count>0){await api('thread_read',{user_id:sel}).catch(()=>{});t.new_count=0;}drawList();if(window.AppBadges)window.AppBadges.refresh();};
  async function openThread(id){sel=id;const t=tOf(id);await convo(id,$('#msgBody'),refresh);if(t&&t.new_count>0){await api('thread_read',{user_id:id}).catch(()=>{});t.new_count=0;}drawList();if(window.AppBadges)window.AppBadges.refresh();if(window.innerWidth<800)$('#msgBody').scrollIntoView({block:'start',behavior:'smooth'});}
  $('#fbSearch').oninput=ev=>{q=ev.target.value;drawList();};
  $('#bcOpen').onclick=()=>{if(window.BroadcastUI)window.BroadcastUI.open(ctx,{done:refresh});};
  drawList();
 }
 return {render,adminAccts};
})();
