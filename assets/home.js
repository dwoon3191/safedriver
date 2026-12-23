/* v2.6.0 driver home screen + notice board (알림장). Uses the existing login; the server verifies every request. */
window.HomeUI=(()=>{
 let ctx,epoch=0,showAll=false,edit=null,del=null,adminList=[],adminMsg='',wd=null,today=null;
 let te=null,news=null,adminTab='notice',nwList=[],nwEdit=null,nwDel=null,nwMsg='',edCfg=null,edMsg='';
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


 /* ---------- v2.12 주요뉴스 · 비상연락망 ---------- */
 const okUrl=u=>/^https?:\/\/[^\s]+$/i.test(String(u||''));
 const ymd=t=>{const d=new Date(String(t).slice(0,10)+'T00:00:00');return `${d.getMonth()+1}/${d.getDate()}`;};
 const isNewNews=t=>{const d=new Date(String(t).slice(0,10)+'T00:00:00');return (Date.now()-d.getTime())<4*86400000;};
 const newsRow=n=>okUrl(n.url)?`<a class="hm-ni hm-nw" href="${e(n.url)}" target="_blank" rel="noopener noreferrer"><div class="hm-nt"><b>${e(n.title)}</b>${isNewNews(n.news_date)?'<span class="hm-new"></span>':''}<span class="hm-dt">${ymd(n.news_date)} ↗</span></div></a>`:'';
 const newsBlock=()=>{
  if(!news||!news.items||!news.items.length)return '';
  return `<div class="hm-nb hm-news"><div class="hm-nbh"><b>주요뉴스</b><span>눌러서 기사 보기</span></div>${news.items.map(newsRow).join('')}${news.total>news.items.length?`<button type="button" class="hm-more" id="hmNwAll">전체 보기 (${news.total}개)</button>`:''}</div>`;
 };
 const ecCard=()=>`<button type="button" class="hm-ec" id="hmEc"><span class="hm-ec-i" aria-hidden="true">☎</span><span><b>비상연락망</b><small>사고 · 정비실 · 민원 · 고장 연락처</small></span><span aria-hidden="true">›</span></button>`;
 async function openNewsAll(){
  ctx.openModal('<div class="ec"><h3>주요뉴스</h3><p class="muted">불러오는 중…</p></div>');
  try{const l=await api('nc_news_list');$('#modalBody').innerHTML=`<div class="ec"><h3>주요뉴스 전체</h3><div class="hm-nb hm-news" style="margin:0">${l.map(newsRow).join('')||'<div class="hm-empty">등록된 뉴스가 없습니다.</div>'}</div></div>`;}
  catch(x){$('#modalBody').innerHTML=`<div class="ec"><h3>주요뉴스</h3><p>${e(x.message)}</p></div>`;}
 }
 const telHref=p=>'tel:'+String(p||'').replace(/[^0-9+]/g,'');
 const nameHtml=n=>String(n||'').split('·').map(x=>e(x.trim())).join('<br>');
 function ecHtml(cfg,gi){
  if(!cfg||!Array.isArray(cfg.groups)||!cfg.office)return '<div class="ec"><h3>비상연락망</h3><p class="muted">연락처가 아직 등록되지 않았습니다. 사무실에 문의해 주세요.</p></div>';
  if(gi==null){
   return `<div class="ec"><h3 class="ec-h">비상연락망</h3><a class="ec-top" href="${e(telHref(cfg.office.phone))}"><span>☎ ${e(cfg.office.label)}</span><b>${e(cfg.office.phone)}</b></a><div class="ec-gr">${cfg.groups.map((g,i)=>`<button type="button" class="ec-t${g.alert?' al':''}" data-g="${i}">${nameHtml(g.name)}</button>`).join('')}</div></div>`;
  }
  const g=cfg.groups[gi];if(!g)return ecHtml(cfg,null);
  const pp=g.people||[],m=pp[0];
  return `<div class="ec"><div class="ec-dh"><b>${e(String(g.name).replace(/·/g,' · '))}</b><button type="button" class="ec-back" data-back="1">← 처음으로</button></div>${g.memo?`<div class="ec-memo">${e(g.memo)}</div>`:''}${m?`<a class="ec-big${g.alert?' al':''}" href="${e(telHref(m.phone))}"><small>${e(m.label)}</small>☎ ${e(m.phone)}</a>`:'<p class="muted">등록된 담당자가 없습니다.</p>'}${pp.length>1?`${g.backup_label?`<div class="ec-lb">${e(g.backup_label)}</div>`:'<div class="ec-lb"></div>'}${pp.slice(1).map(x=>`<a class="ec-sm" href="${e(telHref(x.phone))}">${e(x.label)} · ☎ ${e(x.phone)}</a>`).join('')}`:''}</div>`;
 }
 async function openContacts(c){
  if(c)ctx=c;
  let cfg=undefined,gi=null;
  const draw=()=>{
   $('#modalBody').innerHTML=cfg===undefined?'<div class="ec"><h3>비상연락망</h3><p class="muted">불러오는 중…</p></div>':ecHtml(cfg,gi);
   document.querySelectorAll('#modalBody [data-g]').forEach(b=>b.onclick=()=>{gi=Number(b.dataset.g);draw();});
   document.querySelectorAll('#modalBody [data-back]').forEach(b=>b.onclick=()=>{gi=null;draw();});
  };
  ctx.openModal('');draw();
  try{cfg=await api('nc_ct_get');}catch(x){$('#modalBody').innerHTML=`<div class="ec"><h3>비상연락망</h3><p>${e(x.message)}</p></div>`;return;}
  draw();
 }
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
  function teLine(){if(!te||!te.year)return '';const ex=te.status==='exempt',cls='hm-te '+(ex?'ok':'tg');
   /* 12/31까지(명부 연도가 올해보다 뒤): 아래 줄에 '2027년 보수교육 면제(매년)'. 1/1부터(올해 명부): 같은 줄에 '보수교육 면제/대상'. */
   if(te.year>new Date(Date.now()+9*36e5).getUTCFullYear())return `<em class="${cls} hm-te2">${e(te.year)}년 보수교육 ${ex?'면제('+(te.kind==='biennial'?'격년':'매년')+')':'대상'}</em>`;
   return `<em class="${cls} hm-te1">보수교육 ${ex?'면제':'대상'}</em>`;}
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
     <button type="button" class="hm-tile hm-bar" data-p="settings"><b>내 정보</b><small>비밀번호 · 계정</small>${teLine()}<span aria-hidden="true">›</span></button>
    </div>`:`<div class="hm-grid">
     ${tile('work','c1','work','오늘 근무','배차 정보')}
     ${rptTile('c2',d)}
     ${tile('feedback','c3','fb','피드백 대화창','관리자와 대화',d&&d.new_feedback>0?`새 글 ${d.new_feedback}`:'')}
     ${tile('settings','c4','set','비밀번호 · 정보','내 계정')}
    </div>`}
    <div class="hm-nb"><div class="hm-nbh"><b>알림장</b><span>회사 안내</span></div>
     ${d?(shown.map(n=>`<div class="hm-ni" data-n="${n.id}"><div class="hm-nt">${n.pinned?'<span class="hm-pin">중요</span>':''}<b>${e(n.title)}</b>${n.is_new?'<span class="hm-new"></span>':''}<span class="hm-dt">${md(n.created_at)}</span></div><div class="hm-nbody">${e(n.body)}</div></div>`).join('')||'<div class="hm-empty">등록된 안내가 없습니다.</div>')
        +(list.length>5&&!showAll?`<button type="button" class="hm-more" id="hmMore">전체 보기 (${list.length}개)</button>`:''):'<div class="hm-empty">불러오는 중…</div>'}
    </div>${newsBlock()}${ecCard()}</div>`;
   document.querySelectorAll('.hm-tile,.hm-cta,.hm-lk,.hm-tm').forEach(b=>b.onclick=()=>window.appGo(b.dataset.p));
   document.querySelectorAll('.hm-ni').forEach(n=>n.onclick=()=>n.classList.toggle('open'));
   const more=$('#hmMore');if(more)more.onclick=()=>{showAll=true;draw(d);};
   const nwAll=$('#hmNwAll');if(nwAll)nwAll.onclick=openNewsAll;
   const ec=$('#hmEc');if(ec)ec.onclick=()=>openContacts();
   $('#hmLogout').onclick=()=>$('#logoutBtn').click();
  }
  today=null;
  draw(null);
  if(NEW&&window.TimetableUI&&window.TimetableUI.todayInfo)window.TimetableUI.todayInfo(ctx).then(t=>{if(my===epoch&&ctx.state.page==='home'){today=t;draw(cur);}}).catch(()=>{if(my===epoch&&ctx.state.page==='home'){today={error:true};draw(cur);}});
  if(window.MileageUI)window.MileageUI.probe(ctx).then(()=>{if(my===epoch&&ctx.state.page==='home'&&window.MileageUI.active())draw(cur);}).catch(()=>{});
  api('wd_month').then(r=>{if(my===epoch){wd=r;const el=document.getElementById('hmWd');if(el&&ctx.state.page==='home')el.outerHTML=wdChip();}}).catch(()=>{});
  te=null;api('te_me').then(r=>{if(my===epoch&&ctx.state.page==='home'){te=r;draw(cur);}}).catch(()=>{});
  news=null;api('nc_news_home').then(r=>{if(my===epoch&&ctx.state.page==='home'){news=r;draw(cur);}}).catch(()=>{});
  return api('home').then(d=>{if(my===epoch&&ctx.state.page==='home')draw(d);}).catch(()=>{if(my===epoch&&ctx.state.page==='home')draw({notices:[],new_reports:0,unsigned:0,new_feedback:0});});
 }

 /* ---------- admin: notice management ---------- */
 async function renderAdmin(my){
  edit=null;del=null;adminMsg='';
  $('#page').innerHTML=tabBar()+'<div class="card">불러오는 중…</div>';bindTabs(my);
  const r=await api('notice_list');if(my!==epoch)return;
  adminList=r.notices;drawAdmin(my);
 }
 function drawAdmin(my){
  const cur=edit?adminList.find(n=>n.id===edit):null;
  const onHome=new Set(adminList.slice(0,5).map(n=>n.id));
  $('#page').innerHTML=`${tabBar()}<div class="card"><h3>알림장 관리</h3><p class="muted">기사님 홈 화면 아래에 나오는 안내입니다. 게시하면 바로 반영됩니다. 중요 글은 맨 위에 고정되고, 홈에는 최근 5개가 보입니다.</p>
   <div class="hm-two"><div class="hm-pc"><h4>${cur?'글 수정':'새 글 쓰기'}</h4>
    <label for="hmT">제목</label><input id="hmT" type="text" maxlength="40" placeholder="예) 12월 정기 안전교육 안내" value="${cur?e(cur.title):''}">
    <label for="hmB">내용</label><textarea id="hmB" rows="6" maxlength="500" placeholder="기사님께 전할 내용을 적어 주세요">${cur?e(cur.body):''}</textarea>
    <label class="hm-chk"><input type="checkbox" id="hmP" ${cur&&cur.pinned?'checked':''}> 중요 (홈 맨 위에 고정, 빨간 "중요" 표시)</label>
    <div class="hm-btns"><button type="button" class="btn primary" id="hmPost">${cur?'수정 저장':'게시'}</button>${cur?'<button type="button" class="btn ghost" id="hmCancel">수정 취소</button>':''}</div>
    <div class="hm-msg" id="hmMsg">${e(adminMsg)}</div>
    <div class="hm-pv"><div class="hm-pvh">기사님 화면 미리보기</div><div class="hm-ni open"><div class="hm-nt"><span class="hm-pin" id="pvP" style="display:none">중요</span><b id="pvT"></b><span class="hm-dt">${md(new Date())}</span></div><div class="hm-nbody" id="pvB"></div></div></div></div>
    <div class="hm-pc"><h4>게시된 글 (${adminList.length})</h4>${adminList.map(n=>`<div class="hm-li"><div class="hm-lt">${n.pinned?'<span class="hm-pin">중요</span> ':''}${e(n.title)}<small>${md(n.created_at)} · ${onHome.has(n.id)?'<span class="hm-hp">홈에 표시</span>':'<span class="hm-hp o">전체 보기에서만</span>'}</small></div><button type="button" class="btn secondary" data-e="${n.id}">수정</button><button type="button" class="btn danger" data-d="${n.id}">${del===n.id?'정말 삭제':'삭제'}</button></div>`).join('')||'<p class="muted">게시된 글이 없습니다.</p>'}</div>
   </div></div>`;
  bindTabs(my);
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


 const tabBar=()=>`<div class="rpt-tabs" id="ntTabs"><button type="button" data-t="notice" class="${adminTab==='notice'?'on':''}">알림장</button><button type="button" data-t="news" class="${adminTab==='news'?'on':''}">뉴스 게시</button></div>`;
 function bindTabs(my){document.querySelectorAll('#ntTabs [data-t]').forEach(b=>b.onclick=()=>{if(b.dataset.t===adminTab)return;adminTab=b.dataset.t;const m=++epoch;adminTab==='news'?renderNewsAdmin(m):renderAdmin(m);});}
 async function renderNewsAdmin(my){
  nwEdit=null;nwDel=null;nwMsg='';
  $('#page').innerHTML=tabBar()+'<div class="card">불러오는 중…</div>';bindTabs(my);
  const l=await api('nc_news_list');if(my!==epoch)return;
  nwList=l;drawNews(my);
 }
 function drawNews(my){
  const cur=nwEdit?nwList.find(n=>n.id===nwEdit):null;
  const kst=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  $('#page').innerHTML=`${tabBar()}<div class="card"><h3>뉴스 게시</h3><p class="muted">기사님 홈 맨 아래 "주요뉴스"에 나옵니다. 제목을 누르면 아래 링크로 이동합니다. 홈에는 최근 3개, 나머지는 "전체 보기"에 보입니다.</p>
   <div class="hm-two"><div class="hm-pc"><h4>${cur?'뉴스 수정':'새 뉴스 등록'}</h4>
    <label for="nwT">뉴스 제목</label><input id="nwT" type="text" maxlength="120" placeholder="기사 제목을 붙여 넣으세요" value="${cur?e(cur.title):''}">
    <label for="nwU">기사 링크 (http:// 또는 https://)</label><input id="nwU" type="url" maxlength="500" placeholder="https://" value="${cur?e(cur.url):''}">
    <label for="nwD">날짜</label><input id="nwD" type="date" value="${cur?e(String(cur.news_date).slice(0,10)):kst}">
    <div class="hm-btns"><button type="button" class="btn primary" id="nwPost">${cur?'수정 저장':'등록'}</button>${cur?'<button type="button" class="btn ghost" id="nwCancel">수정 취소</button>':''}</div>
    <div class="hm-msg" id="nwMsg">${e(nwMsg)}</div></div>
    <div class="hm-pc"><h4>등록된 뉴스 (${nwList.length})</h4>${nwList.map((n,i)=>`<div class="hm-li"><div class="hm-lt">${e(n.title)}<small>${ymd(n.news_date)} · ${i<3?'<span class="hm-hp">홈에 표시</span>':'<span class="hm-hp o">전체 보기에서만</span>'}</small></div><div class="hm-lb"><button type="button" class="btn ghost" data-ne="${n.id}">수정</button><button type="button" class="btn ${nwDel===n.id?'danger':'ghost'}" data-nd="${n.id}">${nwDel===n.id?'정말 삭제':'삭제'}</button></div></div>`).join('')||'<div class="hm-empty">등록된 뉴스가 없습니다.</div>'}</div>
   </div></div>`;
  bindTabs(my);
  $('#nwPost').onclick=async ev=>{
   const t=$('#nwT').value.trim(),u=$('#nwU').value.trim(),d=$('#nwD').value;
   if(!t||!u){nwMsg='제목과 링크를 모두 입력해 주세요.';drawNews(my);return;}
   if(!okUrl(u)){nwMsg='링크는 http:// 또는 https:// 로 시작해야 합니다.';drawNews(my);return;}
   const btn=ev.currentTarget;btn.disabled=true;
   try{await api('nc_news_save',{id:nwEdit,title:t,url:u,news_date:d});nwMsg=nwEdit?'수정했습니다.':'등록했습니다. 기사님 홈에 바로 나옵니다.';nwEdit=null;nwDel=null;nwList=await api('nc_news_list');drawNews(my);}
   catch(err){ctx.toast(err.message,true);btn.disabled=false;}
  };
  const c=$('#nwCancel');if(c)c.onclick=()=>{nwEdit=null;nwMsg='';drawNews(my);};
  document.querySelectorAll('[data-ne]').forEach(b=>b.onclick=()=>{nwEdit=Number(b.dataset.ne);nwMsg='';nwDel=null;drawNews(my);window.scrollTo(0,0);});
  document.querySelectorAll('[data-nd]').forEach(b=>b.onclick=async()=>{
   const id=Number(b.dataset.nd);if(nwDel!==id){nwDel=id;drawNews(my);return;}
   b.disabled=true;
   try{await api('nc_news_delete',{id});nwDel=null;if(nwEdit===id)nwEdit=null;nwMsg='삭제했습니다.';nwList=await api('nc_news_list');drawNews(my);}
   catch(err){ctx.toast(err.message,true);b.disabled=false;}
  });
 }

 /* 관리자: 운행보고 현황 > 비상연락망 탭 (이름·번호·분류 수정) */
 async function renderEcAdmin(my){
  edMsg='';
  $('#page').innerHTML='<div class="card">불러오는 중…</div>';
  const c=await api('nc_ct_get');if(my!==epoch)return;
  edCfg=(c&&Array.isArray(c.groups))?c:{office:{label:'본사사무실',phone:''},groups:[]};
  drawEc(my);
 }
 function drawEc(my){
  const c=edCfg,I=(v)=>e(v==null?'':v);
  $('#page').innerHTML=`<div class="card"><div class="drv-hd"><h3>비상연락망</h3><div class="drv-act"><button type="button" class="btn primary" id="ecSave">저장</button></div></div>
   <p class="muted">기사님 홈 맨 아래 "비상연락망"과 운행시간표(보고) 화면의 하단 띠에서 열리는 연락처입니다. 저장하면 바로 반영됩니다. 각 분류의 첫 번째 담당자가 큰 버튼, 나머지는 작은 버튼으로 나옵니다.</p>
   <div class="hm-msg" id="ecMsg">${e(edMsg)}</div>
   <div class="ec-ed"><div class="ec-edr"><b>본사 사무실 (맨 위 큰 버튼)</b><div class="ec-f2"><input data-o="label" maxlength="20" value="${I(c.office.label)}" aria-label="사무실 이름"><input data-o="phone" maxlength="20" inputmode="tel" value="${I(c.office.phone)}" aria-label="사무실 번호"></div></div>
   ${c.groups.map((g,gi)=>`<div class="ec-edg"><div class="ec-edh"><b>${gi+1}. 분류</b><span><button type="button" class="btn ghost" data-gm="${gi}" data-d="-1" ${gi===0?'disabled':''}>▲</button><button type="button" class="btn ghost" data-gm="${gi}" data-d="1" ${gi===c.groups.length-1?'disabled':''}>▼</button><button type="button" class="btn ghost" data-gd="${gi}">분류 삭제</button></span></div>
    <div class="ec-f2"><input data-g="${gi}" data-f="name" maxlength="20" placeholder="분류 이름 (두 줄로 나누려면 · 사용)" value="${I(g.name)}"><input data-g="${gi}" data-f="memo" maxlength="60" placeholder="설명 문구 (선택)" value="${I(g.memo)}"></div>
    <div class="ec-f2"><input data-g="${gi}" data-f="backup_label" maxlength="30" placeholder="작은 버튼 위 안내 문구 (선택)" value="${I(g.backup_label)}"><label class="ec-ck"><input type="checkbox" data-g="${gi}" data-f="alert" ${g.alert?'checked':''}> 빨간 칸으로 표시</label></div>
    ${(g.people||[]).map((p,pi)=>`<div class="ec-edp"><span class="ec-pn">${pi===0?'큰 버튼':'작은 버튼'}</span><input data-g="${gi}" data-p="${pi}" data-f="label" maxlength="30" placeholder="이름 (예: 서준백 계장)" value="${I(p.label)}"><input data-g="${gi}" data-p="${pi}" data-f="phone" maxlength="20" inputmode="tel" placeholder="전화번호" value="${I(p.phone)}"><span><button type="button" class="btn ghost" data-pm="${gi}:${pi}" data-d="-1" ${pi===0?'disabled':''}>▲</button><button type="button" class="btn ghost" data-pm="${gi}:${pi}" data-d="1" ${pi===(g.people||[]).length-1?'disabled':''}>▼</button><button type="button" class="btn ghost" data-pd="${gi}:${pi}">삭제</button></span></div>`).join('')}
    ${(g.people||[]).length<6?`<button type="button" class="btn secondary" data-pa="${gi}">+ 담당자 추가</button>`:''}</div>`).join('')}
   ${c.groups.length<12?'<button type="button" class="btn secondary" id="ecAddG">+ 분류 추가</button>':''}</div></div>`;
  const body=$('#page');
  body.querySelectorAll('input[data-o]').forEach(i=>i.oninput=()=>{c.office[i.dataset.o]=i.value;});
  body.querySelectorAll('input[data-f]').forEach(i=>{const upd=()=>{const g=c.groups[Number(i.dataset.g)];const v=i.type==='checkbox'?i.checked:i.value;if(i.dataset.p!=null)g.people[Number(i.dataset.p)][i.dataset.f]=v;else g[i.dataset.f]=v;};i.oninput=upd;i.onchange=upd;});
  const mv=(arr,i,d)=>{const j=i+d;if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];};
  body.querySelectorAll('[data-gm]').forEach(b=>b.onclick=()=>{mv(c.groups,Number(b.dataset.gm),Number(b.dataset.d));drawEc(my);});
  body.querySelectorAll('[data-gd]').forEach(b=>b.onclick=()=>{if(confirm('이 분류와 담당자를 삭제할까요? (저장해야 반영됩니다)')){c.groups.splice(Number(b.dataset.gd),1);drawEc(my);}});
  body.querySelectorAll('[data-pm]').forEach(b=>b.onclick=()=>{const [g,p]=b.dataset.pm.split(':').map(Number);mv(c.groups[g].people,p,Number(b.dataset.d));drawEc(my);});
  body.querySelectorAll('[data-pd]').forEach(b=>b.onclick=()=>{const [g,p]=b.dataset.pd.split(':').map(Number);c.groups[g].people.splice(p,1);drawEc(my);});
  body.querySelectorAll('[data-pa]').forEach(b=>b.onclick=()=>{const g=c.groups[Number(b.dataset.pa)];(g.people=g.people||[]).push({label:'',phone:''});drawEc(my);});
  const ag=$('#ecAddG');if(ag)ag.onclick=()=>{c.groups.push({name:'',memo:'',alert:false,backup_label:'',people:[{label:'',phone:''}]});drawEc(my);};
  $('#ecSave').onclick=async ev=>{
   const btn=ev.currentTarget;btn.disabled=true;
   try{await api('nc_ct_save',{cfg:c});edMsg='저장했습니다. 기사님 화면에 바로 반영됩니다.';const r=await api('nc_ct_get');if(r&&Array.isArray(r.groups))edCfg=r;drawEc(my);}
   catch(err){edMsg=err.message;ctx.toast(err.message,true);drawEc(my);}
  };
 }
 async function render(page,c){ctx=c;const my=++epoch;if(page==='ecadmin')return renderEcAdmin(my);if(page==='notices')return adminTab==='news'?renderNewsAdmin(my):renderAdmin(my);return renderHome(my);}
 return {render,openContacts};
})();
