/* v2.7.0 운행시간표 + 운행 보고 (기사 화면 / 관리자 화면 / 시간표 버전).
   시간표 자료는 assets/ttdata.js, 기사님이 입력한 내용만 서버(tr_api)에 저장된다. 서버가 모든 요청의 권한을 다시 확인한다. */
(function(root){
 'use strict';
 /* ---------- core: 순수 함수 (node 시험도 이 부분을 쓴다) ---------- */
 const core=(()=>{
  const MULTI={'15':1,'23':1,'33':1,'45':1,'73-1':1,'75-1':1,'77':1,'510':1,'511':1};
  const T225={2:[633,687,778],3:[651,705,796]};
  const DAYS=['평일','토요일','일·공휴일'];
  const pad=n=>n<10?'0'+n:''+n;
  const hm=m=>pad(Math.floor(m/60)%24)+':'+pad(m%60);
  const verFor=(vs,date)=>{let v=vs[0];for(const x of vs)if(x.from<=date)v=x;return v;};
  const tab=(V,rt,day)=>{const t=V.TT[rt];if(!t)return null;
   if(day==='평일')return t['평일']||null;
   if(day==='토요일')return t['토요일']||t['토·일·공휴일']||t['평일']||null;
   return t['일·공휴일']||t['토·일·공휴일']||t['평일']||null;};
  const tabFull=(V,rt,day)=>{const t=(V.FULL||{})[rt];if(!t)return null;
   if(day==='평일')return t['평일']||null;
   if(day==='토요일')return t['토요일']||t['토·일·공휴일']||t['평일']||null;
   return t['일·공휴일']||t['토·일·공휴일']||t['평일']||null;};
  const calDay=date=>{const w=new Date(date+'T00:00:00Z').getUTCDay();return w===0?'일·공휴일':w===6?'토요일':'평일';};
  const has=(s,m)=>{for(let i=0;i<s.length;i++)if(s[i][0]===m)return true;return false;};
  /* rows: [[route,seq,amMin,pmMin],...]  → 그날 배차 시각이 가장 많이 맞는 요일표를 고른다. */
  function detect(V,date,rows){
   const work=rows.filter(r=>r[2]!=null||r[3]!=null);
   const okRow=(r,d)=>{const t=tab(V,r[0],d),s=t&&t[String(r[1])];return !!(s&&(r[2]==null||has(s,r[2]))&&(r[3]==null||has(s,r[3])));};
   const sc={};DAYS.forEach(d=>{sc[d]=work.filter(r=>okRow(r,d)).length;});
   const c=calDay(date);let best=DAYS[0];
   DAYS.forEach(d=>{if(sc[d]>sc[best]||(sc[d]===sc[best]&&d===c))best=d;});
   if(sc[c]===sc[best])best=c;
   const bad=work.filter(r=>!okRow(r,best)).map(r=>r[0]+'|'+r[1]);
   return {sc,best,total:work.length,bad,reserve:rows.length-work.length,cal:c};
  }
  /* 한 순번의 하루 출발 목록. am/pm: 배차 파일의 오전·오후 첫출발(분). 오후 첫출발 이후 = 오후반. */
  function slotsOf(V,day,rt,seq,am,pm){
   if(am==null&&pm==null)return [];
   const t=tab(V,rt,day),base=(t&&t[String(seq)])||[];
   const arr=base.map(x=>({m:x[0],st:x[1],sup:false}));
   if((rt==='510'||rt==='511')&&Number(seq)===2)T225[rt==='510'?2:3].forEach(m=>arr.push({m,st:'대방동',sup:true}));
   arr.sort((a,b)=>a.m-b.m);
   arr.forEach(s=>{s.sh=pm==null?'am':am==null?'pm':(s.m<pm?'am':'pm');});
   return arr;
  }
  function boxes(sl,rt){
   const out=[],two=!MULTI[rt];let cur=null,n=0,sn=0;
   sl.forEach((s,i)=>{
    if(s.sup){out.push({sup:true,items:[i],n:++sn,sh:s.sh});cur=null;return;}
    if(cur&&two&&cur.items.length===1&&sl[cur.items[0]].sh!==s.sh){cur.half='f';cur={sup:false,items:[],n:n,sh:s.sh,half:'b',done:true};out.push(cur);}
    else if(!cur||!two||cur.items.length>=2||cur.done){cur={sup:false,items:[],n:++n,sh:s.sh};out.push(cur);}
    cur.items.push(i);
   });
   return out;
  }
  /* 슬롯 i의 실제 차량: i 이하에서 가장 가까운 변경 기록을 따라간다. */
  function eff(recs,plan,sl,i){
   for(let j=i;j>=0;j--){const r=recs[sl[j].m];
    if(r&&r.car){if(r.car==='default')return {car:plan,kind:j===i?'reset':'def'};return {car:r.car,kind:j===i?'set':'carry'};}}
   return {car:plan,kind:'def'};
  }
  const TAGS=[['delay','지연출발'],['fault','차량고장'],['accident','사고발생'],['etc','기타']];
  const tagLabel=t=>{const x=TAGS.find(a=>a[0]===t);return x?x[1]:(t||'');};
  return {MULTI,T225,DAYS,TAGS,hm,pad,verFor,tab,tabFull,calDay,has,detect,slotsOf,boxes,eff,tagLabel};
 })();
 root.TimetableCore=core;
 if(typeof module!=='undefined'&&module.exports)module.exports=core;
 if(typeof document==='undefined')return;

 /* ---------- UI ---------- */
 let ctx,epoch=0;
 const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $=s=>document.querySelector(s);
 const api=async(action,data={})=>{const r=await fetch('/.netlify/functions/monthly',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:ctx.token(),action,data})});const v=await r.json();if(!r.ok)throw Error(v.error||'요청 실패');return v;};
 const DC=()=>root.DispatchCore;
 const SL={am:'오전반',pm:'오후반'};
 const V=date=>core.verFor(root.TTDATA.versions,date);
 const hhmmToMin=t=>/^\d{4}$/.test(t||'')?Number(t.slice(0,2))*60+Number(t.slice(2)):null;
 const rt6=r=>r==='6000'?'BRT 6000':r;

 /* 전체 시간표 (원래 운행일지 모양) */
 function fullTable(Vv,date,best,rt,seq,plan,sl,bx,carsFlow){
  const WD=['일','월','화','수','목','금','토'],wd=WD[new Date(date+'T00:00:00Z').getUTCDay()],ends=(Vv.DAE||{})[rt]||['',''];
  let body='',ncol=3,note='',wide=false;
  if(core.MULTI[rt]){
   const ft=core.tabFull(Vv,rt,best);if(!ft)return '';
   const rows=[];let pend=null,n=0;
   ft.forEach(x=>{
    if(x[0]==='h'){pend=x[1];return;}
    if(Number(x[1])!==Number(seq))return;
    if(pend){rows.push({h:pend});pend=null;}
    if(!x[2].some(c=>/^\d\d:\d\d$/.test(c))){rows.push({nt:x[2].filter(c=>c).join(' · ')});return;}
    rows.push({d:x[2],n:++n});
   });
   if(!rows.length)return '';
   ncol=Math.max(...rows.filter(r=>r.h||r.d).map(r=>(r.h||r.d).length))+1;wide=ncol>7;
   if((rt==='510'||rt==='511')&&Number(seq)===2){
    sl.filter(s=>s.sup).forEach((s,ix)=>{let pos=rows.length;
     for(let j=0;j<rows.length;j++){const r=rows[j];if(r.d&&/^\d\d:\d\d$/.test(r.d[0])&&(Number(r.d[0].slice(0,2))*60+Number(r.d[0].slice(3)))>s.m){pos=j;break;}}
     rows.splice(pos,0,{s,ix:ix+1});});
   }
   rows.forEach(r=>{
    if(r.nt)body+=`<tr><td>비고</td><td colspan="${ncol-1}" class="tt-ftl">${e(r.nt)}</td></tr>`;
    else if(r.s)body+=`<tr><td class="tt-ftsup">225</td><td class="tt-ftsup" colspan="${ncol-1}">225번 지원 ${r.ix}회 · 대방동 ${core.hm(r.s.m)} 출발</td></tr>`;
    else if(r.h)body+=`<tr><th>회수</th>${r.h.map(c=>`<th>${e(c)}</th>`).join('')}</tr>`;
    else body+=`<tr><td class="tt-fth">${r.n}</td>${r.d.map(c=>`<td${c&&!/^\d\d:\d\d$/.test(c)?' class="tt-ftm"':''}>${e(c)}</td>`).join('')}</tr>`;
   });
   note=(rt==='510'||rt==='511')?(Number(seq)===2?'초록 줄은 중간에 운행하는 225번 지원 3회입니다.':''):'경유지 칸의 글자는 시간표에 적힌 경유 표시입니다.';
  }else{
   const t=core.tab(Vv,rt,best)||{};let A=null,B=null,mn=1e9;
   Object.keys(t).forEach(q=>t[q].forEach(x=>{if(x[0]<mn){mn=x[0];A=x[1];}}));
   (t[String(seq)]||[]).forEach(x=>{if(x[1]!==A&&!B)B=x[1];});
   if(!B)Object.keys(t).forEach(q=>t[q].forEach(x=>{if(x[1]!==A&&!B)B=x[1];}));
   body=`<tr><th>회수</th><th>${e(A||'')}</th><th>${e(B||'')}</th></tr>`;let n=0;
   const fr=[];
   bx.forEach(b=>{
    if(b.sup){fr.push({sup:b});return;}
    if(b.half==='b'&&fr.length&&fr[fr.length-1].items){fr[fr.length-1].items=fr[fr.length-1].items.concat(b.items);return;}
    fr.push({items:b.items.slice()});
   });
   fr.forEach(r=>{
    if(r.sup){const b=r.sup;body+=`<tr><td class="tt-ftsup">225</td><td class="tt-ftsup" colspan="2">225번 지원 ${b.n}회 · 대방동 ${core.hm(sl[b.items[0]].m)} 출발</td></tr>`;return;}
    const c={};r.items.forEach(i=>{c[sl[i].st===A?'a':'b']=core.hm(sl[i].m);});
    body+=`<tr><td class="tt-fth ${sl[r.items[0]].sh}">${++n}</td><td>${c.a||''}</td><td>${c.b||''}</td></tr>`;
   });
   note='오전·오후 색은 근무 교대(오후 첫출발) 기준입니다.';
  }
  return `<div class="tt-ftw"><h3>전체 시간표 · 순번 ${e(seq)} 하루 전체</h3><div class="tt-fhd"><span>${date} (${wd})</span><b>경남71자${e(carsFlow.join(' → '))}</b><span>노선 ${e(rt)} - ${e(seq)}</span></div><div class="tt-fhs">기점 ${e(ends[0])} · 종점 ${e(ends[1])} · ${best} 시간표</div><div class="tt-fts"><table class="tt-ft${wide?' wd':''}"><tbody>${body}</tbody></table></div>${note?`<div class="tt-ftn">${note}</div>`:''}</div>`;
 }

 async function render(page,c){ctx=c;++epoch;
  if(page==='ttadmin'){if(ctx.state.session.role!=='admin')throw Error('관리자 전용 화면입니다.');return adminPage();}
  return driverPage();
 }

 /* ================= 기사 화면 ================= */
 const NOTE_ROUTES=new Set(['75-1']);
 async function driverPage(){
  const my=epoch,dc=DC();
  const dates=[dc.seoulDate(0),dc.seoulDate(-1)];
  $('#page').innerHTML='<div class="tt-wrap"><p class="tt-note">불러오는 중…</p></div>';
  const res=await api('tr_duty',{dates});
  if(my!==epoch)return;
  let sel=0,panel=null,msg='';const times={},pOpen={};let tmr=null;
  const tabs=()=>dates.map((d,i)=>`<button type="button" class="tt-tab ${i===sel?'on':''}" data-i="${i}">${i?'어제':'오늘'}<small>${dc.dateLabel(d).md}(${dc.dateLabel(d).wd})</small></button>`).join('');

  async function show(){
   const d=dates[sel],day=res.days.find(x=>x.date===d)||{status:'unregistered'};
   if(day.status==='work'&&!times[d]){
    $('#page').innerHTML=`<div class="tt-wrap"><div class="tt-tabs">${tabs()}</div><p class="tt-note">불러오는 중…</p></div>`;
    bindTabs();
    try{times[d]=(await api('tr_times',{date:d})).rows;}catch(x){ctx.toast(x.message,true);times[d]=[];}
    if(my!==epoch)return;
   }
   draw();
  }
  function bindTabs(){document.querySelectorAll('.tt-tab').forEach(b=>b.onclick=()=>{sel=Number(b.dataset.i);panel=null;msg='';show();});}
  function applyRec(it,rec){
   const i=it.slots.findIndex(s=>s.m===rec.m);
   const empty=!rec.car&&!rec.tag&&!rec.memo;
   if(empty){if(i>=0)it.slots.splice(i,1);return;}
   if(i>=0)Object.assign(it.slots[i],rec);else it.slots.push(rec);
  }
  async function save(it,sft,m,kind,val){
   const body={date:dates[sel],route:it.route,seq:it.seq,shift:sft,slot_min:m,kind};
   if(kind==='car')body.car=val;else if(kind==='tag')body.tag=val;else body.memo=val;
   try{const r=await api('tr_set',body);applyRec(it,r.rec);msg='저장됨 '+new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'});}
   catch(x){ctx.toast(x.message,true);msg='';throw x;}
  }
  function draw(){
   const d=dates[sel],day=res.days.find(x=>x.date===d)||{status:'unregistered'},L=dc.dateLabel(d);
   let body='';
   if(day.status==='unregistered')body=`<section class="tt-card tt-off"><b>배차 미등록</b><p>${e(L.long)} 배차표가 아직 등록되지 않았습니다.</p></section>`;
   else if(day.status==='off')body=`<section class="tt-card tt-off"><b>휴무</b><p>${e(L.long)}은 휴무입니다.</p></section>`;
   else{
    const Vv=V(d),rows=times[d]||[],det=core.detect(Vv,d,rows);
    body=`<div class="tt-ban">${e(L.long)} · <b>${det.best} 시간표</b></div>`;
    day.items.forEach((it,k)=>body+=card(it,k,Vv,det,d));
   }
   $('#page').innerHTML=`<div class="tt-wrap"><div class="tt-tabs">${tabs()}</div>${body}</div>`;
   bindTabs();bindCards(day);
  }
  function card(it,k,Vv,det,d){
   const sft=it.shift,am=hhmmToMin(it.am_time),pm=hhmmToMin(it.pm_time),plan=dc.carShort(it.car);
   const key=`${it.route}|${it.seq}`;
   const sl=core.slotsOf(Vv,det.best,it.route,it.seq,am,pm),bx=core.boxes(sl,it.route);
   const recs={};it.slots.forEach(s=>recs[s.m]=s);
   const name=sft==='am'?it.am_name:it.pm_name,pname=sft==='am'?it.pm_name:it.am_name;
   let h=`<section class="tt-card ${sft}"><div class="tt-shift ${sft}">${SL[sft]} · ${e(rt6(it.route))}번 · 배차순번 ${e(it.seq)}</div><div class="tt-cb">`;
   h+=`<div class="tt-hd"><b>${e(name)}</b><span>기본배차 ${e(plan)}호</span></div>`;
   if(!sl.length){
    h+=am==null&&pm==null?'<p class="tt-guide">이 순번은 오늘 시간표에 없어 운행이 없습니다.</p>':`<p class="tt-guide">${e(it.route)}번 ${e(it.seq)}순번의 시간표를 찾지 못했습니다. 관리자에게 알려주세요.</p>`;
    return h+'</div></section>';
   }
   if(det.bad.indexOf(key)>=0)h+='<div class="tt-warn">배차표의 첫 출발 시각이 시간표와 다릅니다. 시간표 시각으로 표시했고 관리자에게도 알려집니다.</div>';
   if(!it.open)h+='<div class="tt-warn bad">수정 기한(다음 날 12:00)이 지나 보기만 가능합니다.</div>';
   h+='<p class="tt-guide">배차 차량과 실제 차량이 다르면 첫 출발부터 [대차]를 눌러 알려 주세요. 지연·고장·사고는 [보고]를 누르세요. 제출 버튼 없이 바로 저장됩니다.</p>';
   if(NOTE_ROUTES.has(String(it.route)))h+='<div class="tt-warn">이 노선은 참고사항이 많습니다 · 아래 전체 시간표를 함께 확인하세요.</div>';
   const carsFlow=[];sl.forEach((s,i)=>{const c=core.eff(recs,plan,sl,i).car;if(carsFlow[carsFlow.length-1]!==c)carsFlow.push(c);});
   let pbuf='';
   const flushP=()=>{
    if(!pbuf)return;const ps=sl.filter(s=>s.sh!==sft),open=pOpen[key+sft];
    h+=`<button type="button" class="tt-pt" data-po="${e(key+sft)}"><span><b>짝지 ${sft==='am'?'오후반':'오전반'}</b> · ${e(pname||'배정 없음')} <small>${core.hm(ps[0].m)} ~ ${core.hm(ps[ps.length-1].m)} 출발</small></span><span>${open?'▴ 접기':'▾ 펼치기'}</span></button>`;
    if(open)h+=`<div class="tt-pbody">${pbuf}<p class="tt-guide">짝지 근무는 보기만 가능합니다.</p></div>`;
    pbuf='';
   };
   const nowM=(()=>{const t=new Date(Date.now()+9*3600000);return t.getUTCHours()*60+t.getUTCMinutes();})();
   const isToday=d===dates[0];
   bx.forEach(b=>{
    const first=sl[b.items[0]],lastM=sl[b.items[b.items.length-1]].m;
    const past=isToday&&nowM>lastM+20;
    const rail=b.sup?`<b>${b.n}</b><span>지원</span><small>225번</small>`:`<b>${b.n}</b><span>회차</span>${b.half?`<em>${b.half==='f'?'전반':'후반'}</em>`:''}<small>왕복 1바퀴</small>`;
    let bh=`<div class="tt-run ${b.sup?'sup ':''}${first.sh}${past?' past':''}"><div class="tt-rl"><i>${first.sh==='am'?'오전':'오후'}</i>${rail}</div><div class="tt-rb">`;
    b.items.forEach(i=>{
     const s=sl[i],mine=s.sh===sft&&it.open,ef=core.eff(recs,plan,sl,i),r=recs[s.m]||{},tg=r.tag?core.tagLabel(r.tag):'',hasMemo=!!(r.memo&&r.memo.trim());
     const op=panel&&panel.key===key&&panel.sft===sft&&panel.m===s.m;
     const chg=ef.kind==='set'||ef.kind==='carry',rpd=!!(tg||hasMemo);
     const cd=(k2,on)=>`data-k="${k2}" data-key="${e(key)}" data-sft="${sft}" data-m="${s.m}" data-it="${k}" ${mine?'':'disabled'}`;
     bh+=`<div class="tt-sl${s.sh===sft?'':' other'}${rpd?' rpd':''}"><div class="tt-tm"><b>${core.hm(s.m)}</b><span>${s.sup?'225번 · 대방동':e(s.st)+' 출발'}</span><span class="tt-cr${chg?' chg':''}">${chg?e(ef.car)+' 대차 중':e(ef.car)}</span>${rpd?`<span class="tt-rd">보고됨${tg?' · '+e(tg):''}${hasMemo?' · '+e(r.memo.length>14?r.memo.slice(0,14)+'…':r.memo):''}</span>`:''}</div>
      <button type="button" class="tt-bt dc${chg?' chg':''}${op&&panel.k==='car'?' open':''}" ${cd('car')}>${op&&panel.k==='car'?'닫기':'대차'}</button>
      <button type="button" class="tt-bt rp${rpd?' done':''}${op&&panel.k==='sp'?' open':''}" ${cd('sp')}>${op&&panel.k==='sp'?'완료':'보고'}</button>`;
     if(op&&mine){
      if(panel.k==='car')bh+=`<div class="tt-pn"><b class="tt-pt2">${core.hm(s.m)} 출발부터 차량 번호</b><div class="tt-pr"><input class="tt-num" id="ttNum" inputmode="numeric" maxlength="4" placeholder="0000" value="${ef.kind==='set'?e(ef.car):''}"></div><div class="tt-hint" id="ttHint">실제로 운행하는 차량 번호 4자리를 입력하면 저장됩니다.</div><div class="tt-ch"><button type="button" class="tt-btn grey" id="ttKeep">변경사항없음</button><button type="button" class="tt-btn" id="ttDef">기본배차 ${e(plan)}로 복귀</button></div></div>`;
      else bh+=`<div class="tt-pn"><div class="tt-og">${core.TAGS.map(o=>`<div class="tt-opt${r.tag===o[0]?' on':''}" data-t="${o[0]}"><span class="tt-bx">${r.tag===o[0]?'✓':''}</span>${o[1]}</div>`).join('')}</div>${r.tag==='fault'?`<div class="tt-fq"><b>차량을 바꾸셨나요?</b><span>번호를 입력하면 대차도 함께 기록됩니다.</span><div class="tt-pr"><input class="tt-num" id="ttNum2" inputmode="numeric" maxlength="4" placeholder="0000"><button type="button" class="tt-btn grey" id="ttNo2">바꾸지 않았음</button></div></div>`:''}<div class="tt-hint">메모 (자세한 사유 · 선택)</div><textarea id="ttMemo" rows="3" maxlength="300" placeholder="예) 차량정체로 늦게 도착, 식사 및 충전 후 중간부터 운행">${e(r.memo||'')}</textarea><div class="tt-fin">${r.tag?'<button type="button" class="tt-btn grey" data-t="" id="ttClr">보고 취소</button>':''}<button type="button" class="tt-btn" id="ttCl">작성 완료</button></div></div>`;
     }
     bh+='</div>';
    });
    bh+='</div></div>';
    if(first.sh===sft){flushP();h+=bh;}else pbuf+=bh;
   });
   flushP();
   h+=`<div class="tt-save">${e(msg)}</div></div></section>`;
   h+=fullTable(Vv,d,det.best,it.route,it.seq,plan,sl,bx,carsFlow);
   return h;
  }
  function bindCards(day){
   if(!day||day.status!=='work')return;
   document.querySelectorAll('.tt-pt').forEach(b=>b.onclick=()=>{const k=b.dataset.po;pOpen[k]=!pOpen[k];draw();});
   document.querySelectorAll('.tt-bt:not([disabled])').forEach(b=>b.onclick=()=>{
    const p={key:b.dataset.key,sft:b.dataset.sft,m:Number(b.dataset.m),k:b.dataset.k};
    panel=panel&&panel.key===p.key&&panel.sft===p.sft&&panel.m===p.m&&panel.k===p.k?null:p;draw();
    const n=$('#ttNum');if(n)n.focus();
   });
   const cl=$('#ttCl');if(cl)cl.onclick=()=>{panel=null;draw();};
   const kp=$('#ttKeep');if(kp)kp.onclick=()=>{panel=null;draw();};
   if(!panel)return;
   const it=day.items.find(x=>`${x.route}|${x.seq}`===panel.key&&x.shift===panel.sft);if(!it)return;
   const plan=dc.carShort(it.car);
   const num=$('#ttNum');
   if(num)num.oninput=async()=>{
    const v=num.value.replace(/\D/g,'').slice(0,4);num.value=v;const h=$('#ttHint');
    if(v.length<4){h.textContent=v.length?`4자리를 모두 입력하면 저장됩니다. (${v.length}/4)`:'숫자 4자리를 입력하세요.';return;}
    if(v===plan){h.textContent='기본배차와 같은 번호입니다. 되돌리려면 기본배차 버튼을 누르세요.';return;}
    num.disabled=true;try{await save(it,panel.sft,panel.m,'car',v);panel=null;}catch{num.disabled=false;return;}draw();
   };
   const def=$('#ttDef');if(def)def.onclick=async()=>{def.disabled=true;try{await save(it,panel.sft,panel.m,'car','default');panel=null;}catch{def.disabled=false;return;}draw();};
   document.querySelectorAll('.tt-opt').forEach(o=>o.onclick=async()=>{
    try{await save(it,panel.sft,panel.m,'tag',o.dataset.t);}catch{return;}draw();
   });
   const clr=$('#ttClr');if(clr)clr.onclick=async()=>{try{await save(it,panel.sft,panel.m,'tag','');}catch{return;}draw();};
   const n2=$('#ttNum2'),no2=$('#ttNo2');
   if(no2)no2.onclick=()=>{panel=null;draw();};
   if(n2)n2.oninput=async()=>{
    const v=n2.value.replace(/\D/g,'').slice(0,4);n2.value=v;
    if(v.length<4||v===plan)return;
    n2.disabled=true;try{await save(it,panel.sft,panel.m,'car',v);}catch{n2.disabled=false;return;}draw();
   };
   const memo=$('#ttMemo');
   if(memo)memo.oninput=()=>{clearTimeout(tmr);const m=panel.m,sft=panel.sft,v=memo.value;tmr=setTimeout(async()=>{
    const cur=(it.slots.find(s=>s.m===m)||{}).memo||'';if(cur===v)return;
    try{await save(it,sft,m,'memo',v);const el=$('.tt-save');if(el)el.textContent=msg;}catch{}
   },700);};
  }
  show();
 }

 /* ================= 관리자 화면 ================= */
 async function adminPage(){
  const my=epoch,dc=DC();let xs='',xe='',XL=[],XE=[],mode='day',filt='ev',days=[],date='',rf='',data=null,msg='';
  $('#page').innerHTML='<div class="tt-wrap wide"><p class="tt-note">불러오는 중…</p></div>';
  days=await api('dp_days');if(my!==epoch)return;
  // 새 보고 표시: 메뉴 숫자와 같은 기준(마지막으로 이 화면을 연 시각 이후 기사가 입력·수정한 기록)
  const tn=await (window.TTNEW||Promise.resolve({ok:false,prev:null,dates:[]}));if(my!==epoch)return;
  const since=tn.ok&&tn.prev?Date.parse(tn.prev):(tn.ok?-Infinity:Infinity);
  const isNew=at=>!!at&&Date.parse(at)>since;
  const newBy=new Map((tn.ok?tn.dates:[]).map(x=>[String(x.date).slice(0,10),Number(x.n)||0]));
  const newOf=d=>newBy.get(d)||0;
  const today=dc.seoulDate(0);
  /* 처음 열면 항상 오늘. 오늘 배차일지가 아직 없으면 목록에 오늘을 넣어 '등록되지 않았습니다'로 보여 준다. */
  if(!days.some(x=>x.date===today)){days=[{date:today},...days].sort((a,b)=>a.date<b.date?1:-1);}
  date=today;
  async function load(){
   if(!date){data={reg:false};draw();return;}
   $('#page').innerHTML='<div class="tt-wrap wide"><p class="tt-note">불러오는 중…</p></div>';
   try{
    const [dd,tr]=await Promise.all([api('dp_day',{date}),api('tr_admin_day',{date})]);if(my!==epoch)return;
    data={reg:dd.registered,rows:dd.rows||[],slots:tr.slots||[]};
   }catch(x){ctx.toast(x.message,true);data={reg:false};}
   draw();
  }
  function draw(){
   const head=`<div class="tt-tabs two"><button type="button" class="tt-tab ${mode==='day'?'on':''}" data-m="day">운행보고 현황</button><button type="button" class="tt-tab ${mode==='ver'?'on':''}" data-m="ver">시간표 버전</button></div>`;
   $('#page').innerHTML=`<div class="tt-wrap wide">${head}${mode==='ver'?verView():dayView()}</div>`;
   document.querySelectorAll('.tt-tab[data-m]').forEach(b=>b.onclick=()=>{mode=b.dataset.m;if(mode==='day'&&!data)load();else draw();});
   if(mode==='day')bindDay();
  }
  function verView(){
   const vs=root.TTDATA.versions;
   return `<div class="tt-box"><h3>시간표 버전</h3><table class="tt-vt"><thead><tr><th>시간표</th><th>적용 시작일</th><th>대운 노선</th><th>상태</th></tr></thead><tbody>${vs.slice().reverse().map((v,i)=>`<tr><td>${e(v.name)}</td><td>${v.from==='2000-01-01'?'처음부터 (이전 버전 없음)':e(v.from)}</td><td>${Object.keys(v.TT).length}개</td><td>${i===0?'<span class="tt-tag inf">가장 최근</span>':''}</td></tr>`).join('')}</tbody></table>
    <p class="tt-hint">보고는 그 날짜에 적용 중인 버전으로 계산되고, 새 시간표를 추가해도 지난 날짜의 보고는 바뀌지 않습니다.</p></div>
    <div class="tt-box"><h3>새 시간표를 적용하려면</h3><ol class="tt-rule"><li>창원시 시간표 엑셀을 대화창에 올리고 적용 시작일을 알려 주세요.</li><li>점검 결과(노선별 순번 수, 시각 이상)를 확인한 뒤 새 버전으로 추가합니다.</li></ol></div>
    <div class="tt-box"><h3>읽는 규칙</h3><ul class="tt-rule"><li>시각은 초를 버립니다. (05:29:40 → 05:29)</li><li>요일 시간표는 그날 배차 시각이 가장 많이 맞는 표로 자동 판정합니다.</li><li>요일표가 없는 노선은 1대 노선이라 매일 같은 표를 씁니다.</li><li>510·511번 2순번은 225번 3회를 자동으로 붙입니다.</li><li>배차 시각이 "__"(비어 있음)인 순번은 그날 시간표에 없는 순번이라 "예비"로 표시합니다.</li></ul></div>`;
  }
  function recsOf(route,seq){const r={};(data.slots||[]).filter(s=>s.route===route&&Number(s.seq)===Number(seq)).forEach(s=>r[s.m]=s);return r;}
  function shiftInfo(it,sft,Vv,det){
   const am=hhmmToMin(it.am_time),pm=hhmmToMin(it.pm_time),plan=dc.carShort(it.car);
   const sl=core.slotsOf(Vv,det.best,it.route,it.seq,am,pm),recs=recsOf(it.route,it.seq),cars=[],items=[];let changed=false,sup=false,nw=false;
   sl.forEach((s,i)=>{
    if(s.sh!==sft)return;if(s.sup)sup=true;
    const c=core.eff(recs,plan,sl,i).car;if(cars[cars.length-1]!==c)cars.push(c);if(c!==plan)changed=true;
    const r=recs[s.m];if(!r)return;
    const rn=isNew(r.at);if(rn&&r.shift===sft)nw=true;
    if(r.car&&r.shift===sft){
     const weak=r.car==='default'&&!(i>0&&core.eff(recs,plan,sl,i-1).car!==plan);
     items.push({o:s.m-0.5,k:'car',det:`${core.hm(s.m)} 발 → ${r.car==='default'?plan+'호 (기본배차 복귀)':r.car+'호'}`,memo:'',weak,txt:`${core.hm(s.m)} ${r.car==='default'?'기본배차 복귀':'대차 '+r.car+'호'}${weak?' (앞 변경 기록 없음 · 기본배차 확인)':''}`,bad:false,nw:rn});
    }
    const tg=r.tag?core.tagLabel(r.tag):'',mm=(r.memo||'').trim();
    if(tg||mm)items.push({o:s.m,k:(r.tag&&r.tag!=='etc')?r.tag:'etc',det:`${core.hm(s.m)} 발${s.sup?' · 225번 지원':''}`,memo:mm,txt:`${core.hm(s.m)} ${s.sup?'225번 ':''}${tg||'메모'}${mm?' — '+mm:''}`,bad:/고장|사고/.test(tg),nw:rn});
   });
   items.sort((a,b)=>a.o-b.o);
   return {sl,cars,items,changed,sup,nw,special:items.some(x=>!x.weak),weak:items.some(x=>x.weak),plan};
  }
  const KL={accident:'사고발생',fault:'차량고장',car:'차량대차',delay:'지연출발',etc:'기타',chk:'확인 필요'},KORD=['accident','fault','car','delay','etc','chk'];
  function evOf(it,sft,si,chk,nm){
   const base={it,sft,nm:nm||'-'},out=[];
   si.items.forEach(x=>{
    if(x.weak){out.push({...base,o:x.o,k:'chk',det:x.txt,memo:'',nw:x.nw});return;}
    out.push({...base,o:x.o,k:x.k,det:x.det,memo:x.memo,nw:x.nw});
   });
   if(si.nw&&!si.items.some(x=>x.nw))out.push({...base,o:999,k:'etc',det:'입력 내용 수정·삭제됨',memo:'',nw:true,gray:true});
   if(chk&&sft==='pm')out.push({...base,o:1000,k:'chk',det:'배차 시각 불일치 · 확인 필요',memo:'',nw:false});
   return out;
  }
  const evRow=(d,x)=>[d,KL[x.k],rt6(x.it.route),Number(x.it.seq),x.nm==='-'?'':x.nm,SL[x.sft],x.det,x.memo||'',x.nw?'새':''];
  function xlRows(){
   const out=[],evx=[],Vv=V(date),rows=data.rows.map(r=>[r.route,Number(r.seq),hhmmToMin(r.am_time),hhmmToMin(r.pm_time)]),det=core.detect(Vv,date,rows);
   data.rows.forEach(it=>{
    if(!it.am_time&&!it.pm_time)return;
    const chk=det.bad.indexOf(it.route+'|'+it.seq)>=0;
    ['am','pm'].forEach(sft=>{
     const nm=sft==='am'?it.am_name:it.pm_name;if(!(sft==='am'?it.am_time:it.pm_time)&&!nm)return;
     const si=shiftInfo(it,sft,Vv,det);
     out.push([date,rt6(it.route),Number(it.seq),SL[sft],nm||'',dc.carShort(it.car),si.cars.join(' → '),si.items.map(x=>x.txt).join(' / '),si.sup?'225번 지원 포함':'',(chk&&sft==='pm')?'배차 시각 불일치':'',si.nw?'새':'']);
     evOf(it,sft,si,chk,nm).forEach(x=>evx.push({x,d:date}));
    });
   });
   return {w:out,e:evx};
  }
  function dayView(){
   const opts=days.map(x=>`<option value="${x.date}" ${x.date===date?'selected':''}>${dc.dateLabel(x.date).md}(${dc.dateLabel(x.date).wd})${newOf(x.date)?' · 새 보고 '+newOf(x.date)+'건':''}</option>`).join('');
   const routes=[...new Set((data&&data.rows||[]).map(r=>r.route))].sort((a,b)=>parseInt(a)-parseInt(b)||(a<b?-1:1));
   let h=`<div class="tt-sel"><label class="f1">근무일 <select id="ttD">${opts}</select></label><label>노선 <select id="ttR"><option value="">전체 노선</option>${routes.map(r=>`<option value="${e(r)}" ${r===rf?'selected':''}>${e(rt6(r))}번</option>`).join('')}</select></label>${data&&data.reg?`<div class="tt-xg"><label>엑셀 기간 <input type="date" id="ttX1" value="${xs||date}"> ~ <input type="date" id="ttX2" value="${xe||date}"></label><button type="button" class="btn secondary" id="ttXl">엑셀로 받기</button></div>`:''}</div>`;
   if(!date||!data||!data.reg)return h+'<div class="tt-box"><p class="tt-note">이 날짜의 배차표가 등록되지 않았습니다.</p></div>';
   const Vv=V(date),rows=data.rows.map(r=>[r.route,Number(r.seq),hhmmToMin(r.am_time),hhmmToMin(r.pm_time)]),det=core.detect(Vv,date,rows);
   h+=`<div class="tt-ban">${e(dc.dateLabel(date).long)} · <b>${det.best} 시간표</b>로 자동 판정 (배차 ${det.total}줄 중 ${det.sc[det.best]}줄 일치)${det.best!==det.cal?` <b class="tt-red">달력 요일(${det.cal})과 다릅니다. 임시 시간표인지 확인하세요.</b>`:''}</div>`;
   h+='<div class="tt-bars">'+core.DAYS.map(x=>`<div class="tt-bar${x===det.best?' win':''}"><span>${x}</span><i><u style="width:${det.total?Math.round(det.sc[x]/det.total*100):0}%"></u></i><span>${det.sc[x]}줄</span></div>`).join('')+'</div>';
   let nwork=0,nrs=0,nsp=0,nchg=0,nchk=0;XL=[];XE=[];const evs=[],works=[],chks=[];
   const rk=x=>[parseInt(x.it.route)||0,String(x.it.route),Number(x.it.seq),x.sft==='am'?0:1,x.o||0];
   const cmp=(a,b)=>{const x=rk(a),y=rk(b);for(let n=0;n<x.length;n++){if(x[n]<y[n])return -1;if(x[n]>y[n])return 1;}return 0;};
   data.rows.filter(r=>!rf||r.route===rf).forEach(it=>{
    const reserve=!it.am_time&&!it.pm_time;
    if(reserve){nrs++;return;}
    const chk=det.bad.indexOf(it.route+'|'+it.seq)>=0;if(chk)nchk++;
    ['am','pm'].forEach(sft=>{
     const nm=sft==='am'?it.am_name:it.pm_name;if(!(sft==='am'?it.am_time:it.pm_time)&&!nm)return;
     nwork++;const si=shiftInfo(it,sft,Vv,det);if(si.special)nsp++;if(si.changed)nchg++;if(si.weak)nchk++;
     XL.push([date,rt6(it.route),Number(it.seq),SL[sft],nm||'',dc.carShort(it.car),si.cars.join(' → '),si.items.map(x=>x.txt).join(' / '),si.sup?'225번 지원 포함':'',(chk&&sft==='pm')?'배차 시각 불일치':'',si.nw?'새':'']);
     const base={it,sft,nm:nm||'-'};
     evOf(it,sft,si,chk,nm).forEach(x=>{XE.push({x,d:date});(x.k==='chk'?chks:evs).push(x);});
     works.push({...base,o:0,k:'work',det:si.cars.join(' → '),memo:si.items.map(x=>x.txt).join(' / '),nw:si.nw,sup:si.sup});
    });
   });
   [evs,works,chks].forEach(a=>a.sort(cmp));
   const KT=[['accident','사고발생','acc'],['fault','차량고장','flt'],['car','차량대차','car'],['delay','지연출발','dly'],['etc','기타','etc']];
   const cnt={};KT.forEach(t=>cnt[t[0]]=evs.filter(x=>x.k===t[0]).length);
   const nNew=evs.filter(x=>x.nw).length+chks.filter(x=>x.nw).length;
   const merge=(cnt.delay+cnt.etc)<=8;
   const shown=x=>filt==='new'?x.nw:filt==='ev'?true:x.k===filt;
   const rowH=(x,lab)=>`<tr class="tt-er${x.nw?' nw':''}" data-r="${e(x.it.route)}" data-s="${e(x.it.seq)}" data-h="${x.sft}"><td class="tt-c1"><b>${e(rt6(x.it.route))}</b> · ${e(x.it.seq)}</td><td class="tt-pc">${e(dc.carShort(x.it.car)||'-')}</td><td>${e(x.nm)}${x.nw?'<i class="tt-n">새</i>':''}</td><td><span class="tt-bd ${x.sft}">${SL[x.sft]}</span></td><td class="${x.gray?'tt-mut':''}">${lab?`<small class="tt-lb">${lab}</small>`:''}${e(x.det)}</td><td class="tt-mm">${x.memo?e(x.memo):'<span class="tt-none">-</span>'}</td></tr>`;
   const secH=(cls,title,arr,labf)=>arr.length?`<div class="tt-sec"><div class="tt-sh"><span class="tt-tp ${cls}">${title}</span><small>${arr.length}건</small></div><div class="tt-scroll"><table class="tt-et"><colgroup><col class="c1"><col class="cp"><col class="c2"><col class="c3"><col class="c4"><col class="c5"></colgroup><thead><tr><th>노선 · 순번</th><th>배차차량</th><th>기사</th><th>근무</th><th>내용</th><th>기타사항</th></tr></thead><tbody>${arr.map(x=>rowH(x,labf?labf(x):'')).join('')}</tbody></table></div></div>`:'';
   let list='';
   if(filt==='work'){
    list=works.length?`<div class="tt-sec"><div class="tt-sh"><span class="tt-tp etc">전체 근무</span><small>${works.length}건</small></div><div class="tt-scroll"><table class="tt-et"><colgroup><col class="c1"><col class="cp"><col class="c2"><col class="c3"><col class="c4"><col class="c5"></colgroup><thead><tr><th>노선 · 순번</th><th>배차차량</th><th>기사</th><th>근무</th><th>운행차량</th><th>기록</th></tr></thead><tbody>${works.map(x=>rowH(x,'')).join('')}</tbody></table></div></div>`:'';
   }else if(filt==='chk'){
    list=secH('chk','확인 필요',chks,0);
   }else{
    const pick=k=>evs.filter(x=>x.k===k&&shown(x));
    if(filt==='accident'||filt==='ev'||filt==='new')list+=secH('acc','사고발생',pick('accident'));
    if(filt==='fault'||filt==='ev'||filt==='new')list+=secH('flt','차량고장',pick('fault'));
    if(filt==='car'||filt==='ev'||filt==='new')list+=secH('car','차량대차',pick('car'));
    if((filt==='ev'||filt==='new')&&merge)list+=secH('dly','지연출발 · 기타',evs.filter(x=>(x.k==='delay'||x.k==='etc')&&shown(x)),x=>x.k==='delay'?'지연출발 ':'기타 ');
    else{
     if(filt==='delay'||filt==='ev'||filt==='new')list+=secH('dly','지연출발',pick('delay'));
     if(filt==='etc'||filt==='ev'||filt==='new')list+=secH('etc','기타',pick('etc'));
    }
    if(filt==='new'&&chks.some(x=>x.nw))list+=secH('chk','확인 필요',chks.filter(x=>x.nw),0);
   }
   list=list||'<p class="tt-none">해당하는 내용이 없습니다.</p>';
   const chip=(f,t,n,cls)=>`<button type="button" data-f="${f}" class="${filt===f?'on':''}${cls?' '+cls:''}">${t}${n===undefined?'':` <b>${n}</b>`}</button>`;
   h+=`<div class="tt-sum"><div class="tt-stat"><b>${nwork}</b><span>근무</span></div><div class="tt-stat"><b>${nrs}</b><span>예비 순번</span></div><div class="tt-stat"><b>${nsp}</b><span>특이사항 있는 근무</span></div><div class="tt-stat"><b>${nchg}</b><span>차량 변경 포함</span></div><div class="tt-stat"><b>${nchk}</b><span>확인 필요</span></div></div>
    ${newOf(date)>0?`<div class="tt-newban"><b>새 보고 ${newOf(date)}건</b> — 마지막으로 이 화면을 연 뒤 기사가 새로 입력하거나 고친 기록입니다. 아래 전체 목록에서 <i class="tt-n">새</i> 표시가 붙은 줄을 확인하세요. 새 보고만 보려면 <button type="button" class="tt-nbtn" data-f="new">새 보고만 보기</button></div>`:''}
    <div class="tt-flt">${chip('ev','전체',evs.length)}${KT.map(t=>chip(t[0],t[1],cnt[t[0]])).join('')}${newOf(date)>0?chip('new','새 보고만',nNew,'nwc'):''}${chip('chk','확인 필요',chks.length,'ml')}${chip('work','전체 근무',works.length)}</div>${list}`;
   return h;
  }
  function bindDay(){
   const d=$('#ttD');if(d)d.onchange=()=>{date=d.value;xs='';xe='';if(newOf(date)===0&&filt==='new')filt='ev';data=null;load();};
   const x1=$('#ttX1'),x2=$('#ttX2');
   if(x1)x1.onchange=()=>{xs=x1.value;};if(x2)x2.onchange=()=>{xe=x2.value;};
   const xb=$('#ttXl');if(xb)xb.onclick=async()=>{
    if(typeof XLSX==='undefined'){ctx.toast('엑셀 도구를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.',true);return;}
    const a=(x1&&x1.value)||date,z=(x2&&x2.value)||date;
    if(a>z){ctx.toast('시작일이 끝나는 날보다 늦습니다.',true);return;}
    const ds=days.map(x=>x.date).filter(x=>x>=a&&x<=z).sort();
    if(!ds.length){ctx.toast('이 기간에 등록된 배차표가 없습니다.',true);return;}
    if(ds.length>31){ctx.toast('한 번에 31일(등록된 날짜 기준)까지 받을 수 있습니다. 기간을 줄여 주세요.',true);return;}
    xb.disabled=true;const keep={data,date},all=[],allE=[];
    try{
     for(let i=0;i<ds.length;i++){
      xb.textContent='가져오는 중 '+(i+1)+'/'+ds.length;
      if(ds[i]===keep.date&&keep.data&&keep.data.reg){all.push(...XL);allE.push(...XE);continue;}
      const [dd,tr]=await Promise.all([api('dp_day',{date:ds[i]}),api('tr_admin_day',{date:ds[i]})]);
      if(!dd.registered)continue;
      data={reg:true,rows:dd.rows||[],slots:tr.slots||[]};date=ds[i];const xr=xlRows();all.push(...xr.w);allE.push(...xr.e);
     }
    }catch(x){ctx.toast(x.message,true);}
    finally{data=keep.data;date=keep.date;xb.disabled=false;xb.textContent='엑셀로 받기';}
    const rows=all.filter(r=>!rf||r[1]===rt6(rf));
    if(!rows.length){ctx.toast('내려받을 내용이 없습니다.',true);return;}
    // 사건별 시트: 근무일 → 유형(사고·고장·대차·지연·기타·확인) → 노선 번호 → 순번 → 오전/오후 → 시각
    const rk=q=>[q.d,KORD.indexOf(q.x.k),parseInt(q.x.it.route)||0,String(q.x.it.route),Number(q.x.it.seq),q.x.sft==='am'?0:1,q.x.o||0];
    const evs=allE.filter(q=>!rf||q.x.it.route===rf).sort((a,b)=>{const m=rk(a),n=rk(b);for(let t=0;t<m.length;t++){if(m[t]<n[t])return -1;if(m[t]>n[t])return 1;}return 0;}).map(q=>evRow(q.d,q.x));
    const aoa=[['근무일','노선','배차순번','근무','기사','기본배차(호)','운행차량(변경 순)','특이사항(전체 내용)','225번 지원','배차 시각','새 보고'],...rows.map(r=>[...r.slice(0,9),r[9],r[10]])];
    const ws=XLSX.utils.aoa_to_sheet(aoa);ws['!cols']=[{wch:11},{wch:8},{wch:9},{wch:6},{wch:10},{wch:12},{wch:16},{wch:60},{wch:14},{wch:16},{wch:7}];
    const wb=XLSX.utils.book_new();
    const ae=[['근무일','유형','노선','배차순번','기사','근무','내용','기타사항(전체 내용)','새 보고'],...evs];
    const we=XLSX.utils.aoa_to_sheet(ae);we['!cols']=[{wch:11},{wch:10},{wch:8},{wch:9},{wch:10},{wch:6},{wch:30},{wch:60},{wch:7}];
    if(we['!ref'])we['!autofilter']={ref:we['!ref']};
    XLSX.utils.book_append_sheet(wb,we,'사건별');XLSX.utils.book_append_sheet(wb,ws,'근무별');
    XLSX.writeFile(wb,'운행보고현황_'+(a===z?a:a+'_'+z)+(rf?'_'+rt6(rf)+'번':'')+'.xlsx');ctx.toast('엑셀을 내려받았습니다. 사건별 '+evs.length+'건 · 근무별 '+rows.length+'줄('+ds.length+'일)');};
   const r=$('#ttR');if(r)r.onchange=()=>{rf=r.value;draw();};
   document.querySelectorAll('.tt-flt button,.tt-nbtn').forEach(b=>b.onclick=()=>{filt=b.dataset.f;draw();});
   document.querySelectorAll('.tt-er[data-r]').forEach(el=>el.onclick=()=>detail(el.dataset.r,Number(el.dataset.s),el.dataset.h));
  }
  async function detail(rt,seq,sft){
   const it=data.rows.find(r=>r.route===rt&&Number(r.seq)===seq);if(!it)return;
   const Vv=V(date),rows=data.rows.map(r=>[r.route,Number(r.seq),hhmmToMin(r.am_time),hhmmToMin(r.pm_time)]),det=core.detect(Vv,date,rows);
   const am=hhmmToMin(it.am_time),pm=hhmmToMin(it.pm_time),plan=dc.carShort(it.car),sl=core.slotsOf(Vv,det.best,rt,seq,am,pm),bx=core.boxes(sl,rt),recs=recsOf(rt,seq),si=shiftInfo(it,sft,Vv,det);
   const lab={};bx.forEach(b=>b.items.forEach(i=>{lab[i]=(sl[i].sh==='am'?'오전 ':'오후 ')+(b.sup?'225번 지원 '+b.n+'회':b.n+'회차'+(b.half==='f'?'(전반)':b.half==='b'?'(후반)':''));}));
   const trs=sl.map((s,i)=>{const ef=core.eff(recs,plan,sl,i),r=recs[s.m]||{},tg=r.tag?core.tagLabel(r.tag):'',mm=(r.memo||'').trim();
    return `<tr class="${s.sh===sft?'mine':''}${i>0&&lab[i]!==lab[i-1]?' cut':''}"><td>${lab[i]}</td><td>${core.hm(s.m)}</td><td>${s.sup?'대방동(225번)':e(s.st)}</td><td class="${ef.car!==plan?'c':''}">${e(ef.car)}</td><td>${e(tg)}${mm?(tg?'<br>':'')+'<span class="tt-sm">'+e(mm)+'</span>':''}${!tg&&!mm?'-':''}</td></tr>`;}).join('');
   let hist=[];try{hist=(await api('tr_admin_hist',{date,route:rt,seq})).hist||[];}catch(x){ctx.toast(x.message,true);}
   const hl=hist.map(x=>{const t=new Date(x.at).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
    const what=x.kind==='car'?(x.val==='default'?'기본배차로 복귀 (이후 시간대 적용)':`차량 ${x.val}호로 변경 (이후 시간대 적용)`):x.kind==='tag'?(x.val?core.tagLabel(x.val):'특이사항 해당없음으로 변경'):'메모 저장';
    return `<li${isNew(x.at)?' class="nw"':''}>${isNew(x.at)?'<i class="tt-n">새</i>':''}<time>${t}</time>${SL[x.shift]} · ${core.hm(x.m)} — ${e(what)} <small>${e(x.by||'')}</small></li>`;}).join('');
   const nm=sft==='am'?it.am_name:it.pm_name;
   ctx.openModal(`<div class="tt-dp"><h3>${e(nm||'-')} · ${SL[sft]}</h3><div class="tt-path">${e(dc.dateLabel(date).long)} › ${e(rt6(rt))}번 › 배차순번 ${seq} › ${SL[sft]} › 차량 ${e(si.cars.join(' → '))}</div>
    <div class="tt-scroll"><table class="tt-dt"><thead><tr><th>회차</th><th>시각</th><th>출발</th><th>운행차량</th><th>특이사항</th></tr></thead><tbody>${trs}</tbody></table></div>
    <p class="tt-hint">파란 줄이 이 근무 시간대이고, 노란 칸은 기본배차와 다른 차량입니다.</p>
    <p class="tt-hint" style="margin-top:12px">입력·수정 이력</p><ul class="tt-hist">${hl||'<li class="tt-none">기록 없음</li>'}</ul></div>`);
  }
  if(date)await load();else{data={reg:false};draw();}
 }
 /* ================= 홈 '오늘 근무' 카드용 요약 (v2.10) ================= */
 async function todayInfo(c){
  ctx=c;const dc=DC(),d=dc.seoulDate(0);
  const res=await api('tr_duty',{dates:[d]});
  const day=(res.days||[])[0]||{status:'unregistered'};
  const out={date:d,status:day.status,items:[],next:null};
  if(day.status==='work'){
   const rows=(await api('tr_times',{date:d})).rows||[];
   const Vv=V(d),det=core.detect(Vv,d,rows),now=new Date(Date.now()+9*3600e3),nowM=now.getUTCHours()*60+now.getUTCMinutes();
   day.items.forEach(it=>{
    const am=hhmmToMin(it.am_time),pm=hhmmToMin(it.pm_time),plan=dc.carShort(it.car),sl=core.slotsOf(Vv,det.best,it.route,it.seq,am,pm),recs={};
    (it.slots||[]).forEach(x=>recs[x.m]=x);
    const mine=[];sl.forEach((x,i)=>{if(x.sh===it.shift)mine.push(i);});
    let ni=mine.find(i=>sl[i].m>=nowM-1);
    const idx=ni==null?mine[mine.length-1]:ni;
    const x=idx==null?null:sl[idx];
    out.items.push({sft:it.shift,route:it.route,seq:it.seq,plan,car:x?core.eff(recs,plan,sl,idx).car:plan,
     next:ni==null||!x?null:{m:x.m,st:x.sup?'대방동(225번)':x.st},first:mine.length?sl[mine[0]].m:null,last:mine.length?sl[mine[mine.length-1]].m:null,done:ni==null&&mine.length>0,name:it.shift==='am'?it.am_name:it.pm_name});
   });
  }else if(day.status==='off'){
   try{
    const ds=[1,2,3,4,5,6,7].map(o=>dc.seoulDate(o)),r=await api('dp_mine',{dates:ds}),w=(r.days||[]).find(x=>x.status==='work');
    if(w&&w.items&&w.items[0]){const it=w.items[0];out.next={date:w.date,sft:it.shift,route:it.route,seq:it.seq,time:it.shift==='am'?it.am_time:it.pm_time};}
   }catch{}
  }
  return out;
 }
 root.TimetableUI={todayInfo,render,enabled:()=>Date.now()>=Date.parse('2026-12-16T04:00:00+09:00')||/[?&]tt=1(&|$)/.test(location.search)};
})(typeof window!=='undefined'?window:globalThis);
