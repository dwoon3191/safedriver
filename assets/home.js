/* v2.6.0 driver home screen + notice board (알림장). Uses the existing login; the server verifies every request. */
window.HomeUI=(()=>{
 let ctx,epoch=0,showAll=false,edit=null,del=null,adminList=[],adminMsg='',wd=null,today=null;
 const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $=s=>document.querySelector(s);
 const api=async(action,data={})=>{const r=await fetch('/.netlify/functions/monthly',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:ctx.token(),action,data})});const v=await r.json();if(!r.ok)throw Error(v.error||'요청 실패');return v;};
 const ICON={
  work:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 21l1-3M16 21l-1-3"/><circle cx="8.5" cy="14.5" r=".8" fill="currentColor"/><circle cx="15.5" cy="14.5" r=".8" fill="currentColor"/></svg>',
  report:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V10M12 20V4M19 20v-7"/></svg>',
  fb:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  tt:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></svg>',
  all:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  set:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>'};
 const md=t=>{const d=new Date(t);return `${d.getMonth()+1}/${d.getDate()}`;};
 const rptTile=(cls,d)=>{
  const nr=d&&d.new_reports>0?Number(d.new_reports):0,us=d&&d.unsigned>0?Number(d.unsigned):0,tot=nr+us;
  const ttl=/\bs\b/.test(cls)?'운행습관<br>리포트':'운행습관 리포트';
  if(!tot)return tile('dashboard',cls,'report',ttl,'열람 · 서명');
  const parts=[nr?`새 리포트 ${nr}`:'',us?`서명 필요 ${us}건`:''].filter(Boolean),msg=parts.join(' · ');
  return `<button type="button" class="hm-tile hot ${cls}" data-p="dashboard" aria-label="운행습관 리포트, ${e(msg)}"><span class="hm-dot" aria-hidden="true">${tot>99?'99+':tot}</span><span class="hm-ic">${ICON.report}</span><b>${ttl}</b><small>열람 · 서명</small><span class="hm-al2">${parts.map(x=>`<i>${e(x)}</i>`).join('')}</span></button>`;
 };
 const tile=(page,cls,icon,title,sub,badge,alertText)=>`<button type="button" class="hm-tile ${cls}" data-p="${page}">${badge?`<span class="hm-bd">${e(badge)}</span>`:''}<span class="hm-ic">${ICON[icon]}</span><b>${title}</b><small>${sub}</small>${alertText?`<span class="hm-al"><i>●</i> ✍ ${e(alertText)}</span>`:''}</button>`;

 /* ---------- driver home ---------- */
 /* v2.8.0 이번 달 근무일수: 배차표에 이름이 있는 날 수(오늘까지). 서버가 만근 기준(2월 20일, 그 외 22일)과 함께 계산해 준다. */
 function wdChip(){
  if(!wd||typeof wd.worked!=='number')return '<div id="hmWd" class="hm-wd" hidden></div>';
  const work=wd.today==='work',un=wd.today==='unregistered',rem=Math.max(0,wd.quota-wd.worked);
  const miss=Math.max(0,wd.elapsed-wd.registered);
  return `<div id="hmWd" class="hm-wd"><small>${e(wd.month_no)}월 근무</small><b>${e(wd.worked)}${work?'일째':'일'}</b><span class="${work?'on':'off'}">${work?'오늘 근무':un?'오늘 배차 미등록':'오늘 휴무'}</span><em>${rem>0?`만근까지 ${rem}일`:'만근 달성'}</em>${miss>0?`<i>배차 미등록 ${miss}일 제외</i>`:''}</div>`;
 }
 /* v2.10 오늘 근무 카드: 로그인하면 바로 오늘 내 근무와 다음 출발을 보여 주고, 운행시간표(보고)로 이어지는 큰 버튼을 둔다. */
 const hm=m=>m==null?'':`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
 const wdl=d=>{const t=new Date(d+'T00:00:00Z');return `${t.getUTCMonth()+1}/${t.getUTCDate()}(${'일월화수목금토'[t.getUTCDay()]})`;};
 function todayCard(t){
  if(!t)return '<section class="hm-today"><p class="hm-tn">오늘 근무를 확인하는 중…</p></section>';
  if(t.error)return `<section class="hm-today"><p class="hm-tn">오늘 근무를 불러오지 못했습니다.</p></section><div class="hm-go2"><button type="button" class="hm-lk" data-p="work">나의 배차일정</button></div>`;
  const lk=`<button type="button" class="hm-tm" data-p="work">내일 근무 <span aria-hidden="true">›</span></button>`;
  if(t.status==='unregistered')return `<section class="hm-today"><small>오늘 ${e(wdl(t.date))}</small><p class="hm-tn">배차표가 아직 등록되지 않았습니다.</p>${lk}</section>`;
  if(t.status==='off'){
   const n=t.next;
   return `<section class="hm-today off"><small>오늘 ${e(wdl(t.date))}</small><div class="hm-big">오늘은 휴무입니다</div>${n?`<div class="hm-nx">다음 근무 ${e(wdl(n.date))} · ${n.sft==='am'?'오전':'오후'} · ${e(n.route==='6000'?'BRT 6000':n.route)}번 ${e(n.seq)}순번${/^\d{4}$/.test(n.time||'')?` · ${e(n.time.slice(0,2))}:${e(n.time.slice(2))} 출발`:''}</div>`:''}${lk}</section>`;
  }
  const cards=t.items.map(it=>{
   const chg=it.car&&it.car!==it.plan;
   const nxt=it.next?`<div class="hm-nx">다음 출발 <b>${hm(it.next.m)}</b> · ${e(it.next.st||'')}</div>`:it.done?'<div class="hm-nx">오늘 운행을 모두 마쳤습니다</div>':'';
   return `<section class="hm-today ${it.sft}"><small>오늘 ${e(wdl(t.date))} · ${it.sft==='am'?'오전':'오후'} 근무</small><div class="hm-big">${e(it.route==='6000'?'BRT 6000':it.route)}번 · ${e(it.seq)}순번</div><div class="hm-car${chg?' chg':''}">차량 <b>${e(it.car)}</b>${chg?` 대차 중 (기본배차 ${e(it.plan)})`:' · 기본배차'}</div>${nxt}</section>`;
  });
  cards[cards.length-1]=cards[cards.length-1].replace(/<\/section>$/,lk+'</section>');
  return cards.join('')+`<button type="button" class="hm-cta" data-p="drvtt">운행시간표(보고)</button>`;
 }
 function renderHome(my){
  showAll=false;
  const NEW=!!(window.TimetableUI&&window.TimetableUI.enabled());
  const name=ctx.state.session.display_name||'';
  const todayStr=new Date().toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'short'});
  let cur=null;
  function draw(d){
   cur=d;
   const list=d?d.notices:[];
   const shown=showAll?list:list.slice(0,5);
   $('#page').innerHTML=`<div class="hm-wrap">
    <div class="hm-hdr"><div class="hm-r1"><span>대운교통 SafeDrive</span><button type="button" class="hm-lg" id="hmLogout">로그아웃</button></div><div class="hm-gr"><div><h1>${e(name)} 기사님,<br>안녕하세요</h1><p>${e(todayStr)}</p></div>${wdChip()}</div></div>
    ${window.MileageUI?window.MileageUI.banner():''}${NEW?`<div class="hm-tdw">${todayCard(today)}</div><div class="hm-grid hm-s">
     ${tile('alldp','c6 s','all','전체<br>배차표','오늘 모든 노선')}
     ${rptTile('c2 s',d)}
     ${tile('feedback','c3 s','fb','피드백<br>대화창','관리자와 대화',d&&d.new_feedback>0?`새 글 ${d.new_feedback}`:'')}
     <button type="button" class="hm-tile hm-bar" data-p="settings"><b>내 정보</b><small>비밀번호 · 계정</small><span aria-hidden="true">›</span></button>
    </div>`:`<div class="hm-grid">
     ${tile('work','c1','work','오늘 근무','배차 정보')}
     ${rptTile('c2',d)}
     ${tile('feedback','c3','fb','피드백 대화창','관리자와 대화',d&&d.new_feedback>0?`새 글 ${d.new_feedback}`:'')}
     ${tile('settings','c4','set','비밀번호 · 정보','내 계정')}
    </div>`}
    <div class="hm-nb"><div class="hm-nbh"><b>알림장</b><span>회사 안내</span></div>
     ${d?(shown.map(n=>`<div class="hm-ni" data-n="${n.id}"><div class="hm-nt">${n.pinned?'<span class="hm-pin">중요</span>':''}<b>${e(n.title)}</b>${n.is_new?'<span class="hm-new"></span>':''}<span class="hm-dt">${md(n.created_at)}</span></div><div class="hm-nbody">${e(n.body)}</div></div>`).join('')||'<div class="hm-empty">등록된 안내가 없습니다.</div>')
        +(list.length>5&&!showAll?`<button type="button" class="hm-more" id="hmMore">전체 보기 (${list.length}개)</button>`:''):'<div class="hm-empty">불러오는 중…</div>'}
    </div></div>`;
   document.querySelectorAll('.hm-tile,.hm-cta,.hm-lk,.hm-tm').forEach(b=>b.onclick=()=>window.appGo(b.dataset.p));
   document.querySelectorAll('.hm-ni').forEach(n=>n.onclick=()=>n.classList.toggle('open'));
   const more=$('#hmMore');if(more)more.onclick=()=>{showAll=true;draw(d);};
   $('#hmLogout').onclick=()=>$('#logoutBtn').click();
  }
  today=null;
  draw(null);
  if(NEW&&window.TimetableUI&&window.TimetableUI.todayInfo)window.TimetableUI.todayInfo(ctx).then(t=>{if(my===epoch&&ctx.state.page==='home'){today=t;draw(cur);}}).catch(()=>{if(my===epoch&&ctx.state.page==='home'){today={error:true};draw(cur);}});
  if(window.MileageUI)window.MileageUI.probe(ctx).then(()=>{if(my===epoch&&ctx.state.page==='home'&&window.MileageUI.active())draw(cur);}).catch(()=>{});
  api('wd_month').then(r=>{if(my===epoch){wd=r;const el=document.getElementById('hmWd');if(el&&ctx.state.page==='home')el.outerHTML=wdChip();}}).catch(()=>{});
  return api('home').then(d=>{if(my===epoch&&ctx.state.page==='home')draw(d);}).catch(()=>{if(my===epoch&&ctx.state.page==='home')draw({notices:[],new_reports:0,unsigned:0,new_feedback:0});});
 }

 /* ---------- admin: notice management ---------- */
 async function renderAdmin(my){
  edit=null;del=null;adminMsg='';
  $('#page').innerHTML='<div class="card">불러오는 중…</div>';
  const r=await api('notice_list');if(my!==epoch)return;
  adminList=r.notices;drawAdmin(my);
 }
 function drawAdmin(my){
  const cur=edit?adminList.find(n=>n.id===edit):null;
  const onHome=new Set(adminList.slice(0,5).map(n=>n.id));
  $('#page').innerHTML=`<div class="card"><h3>알림장 관리</h3><p class="muted">기사님 홈 화면 아래에 나오는 안내입니다. 게시하면 바로 반영됩니다. 중요 글은 맨 위에 고정되고, 홈에는 최근 5개가 보입니다.</p>
   <div class="hm-two"><div class="hm-pc"><h4>${cur?'글 수정':'새 글 쓰기'}</h4>
    <label for="hmT">제목</label><input id="hmT" type="text" maxlength="40" placeholder="예) 12월 정기 안전교육 안내" value="${cur?e(cur.title):''}">
    <label for="hmB">내용</label><textarea id="hmB" rows="6" maxlength="500" placeholder="기사님께 전할 내용을 적어 주세요">${cur?e(cur.body):''}</textarea>
    <label class="hm-chk"><input type="checkbox" id="hmP" ${cur&&cur.pinned?'checked':''}> 중요 (홈 맨 위에 고정, 빨간 "중요" 표시)</label>
    <div class="hm-btns"><button type="button" class="btn primary" id="hmPost">${cur?'수정 저장':'게시'}</button>${cur?'<button type="button" class="btn ghost" id="hmCancel">수정 취소</button>':''}</div>
    <div class="hm-msg" id="hmMsg">${e(adminMsg)}</div>
    <div class="hm-pv"><div class="hm-pvh">기사님 화면 미리보기</div><div class="hm-ni open"><div class="hm-nt"><span class="hm-pin" id="pvP" style="display:none">중요</span><b id="pvT"></b><span class="hm-dt">${md(new Date())}</span></div><div class="hm-nbody" id="pvB"></div></div></div></div>
    <div class="hm-pc"><h4>게시된 글 (${adminList.length})</h4>${adminList.map(n=>`<div class="hm-li"><div class="hm-lt">${n.pinned?'<span class="hm-pin">중요</span> ':''}${e(n.title)}<small>${md(n.created_at)} · ${onHome.has(n.id)?'<span class="hm-hp">홈에 표시</span>':'<span class="hm-hp o">전체 보기에서만</span>'}</small></div><button type="button" class="btn secondary" data-e="${n.id}">수정</button><button type="button" class="btn danger" data-d="${n.id}">${del===n.id?'정말 삭제':'삭제'}</button></div>`).join('')||'<p class="muted">게시된 글이 없습니다.</p>'}</div>
   </div></div>`;
  const T=$('#hmT'),B=$('#hmB'),P=$('#hmP');
  const pv=()=>{$('#pvT').textContent=T.value||'제목이 여기에 보입니다';$('#pvB').textContent=B.value||'내용이 여기에 보입니다';$('#pvP').style.display=P.checked?'inline':'none';};
  T.oninput=B.oninput=P.onchange=pv;pv();
  $('#hmPost').onclick=async ev=>{
   const t=T.value.trim(),b=B.value.trim();
   if(!t||!b){adminMsg='제목과 내용을 모두 적어 주세요.';drawAdmin(my);return;}
   const btn=ev.currentTarget;btn.disabled=true;
   try{
    await api('notice_save',{id:edit,title:t,body:b,pinned:P.checked});
    adminMsg=edit?'수정했습니다.':'게시했습니다. 기사님 홈 화면에 바로 나옵니다.';edit=null;del=null;
    const r=await api('notice_list');adminList=r.notices;drawAdmin(my);
   }catch(err){ctx.toast(err.message,true);btn.disabled=false;}
  };
  const cancel=$('#hmCancel');if(cancel)cancel.onclick=()=>{edit=null;adminMsg='';drawAdmin(my);};
  document.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{edit=Number(b.dataset.e);adminMsg='';del=null;drawAdmin(my);window.scrollTo(0,0);});
  document.querySelectorAll('[data-d]').forEach(b=>b.onclick=async()=>{
   const id=Number(b.dataset.d);
   if(del!==id){del=id;drawAdmin(my);return;}
   b.disabled=true;
   try{await api('notice_delete',{id});del=null;if(edit===id)edit=null;adminMsg='삭제했습니다.';const r=await api('notice_list');adminList=r.notices;drawAdmin(my);}
   catch(err){ctx.toast(err.message,true);b.disabled=false;}
  });
 }

 async function render(page,c){ctx=c;const my=++epoch;return page==='notices'?renderAdmin(my):renderHome(my);}
 return {render};
})();
