/* v2.9.0 월말 누적거리 조사 (인앱). 기사: 홈 배너 → 차량·누적거리 등록. 관리자: 조사 만들기·상태 집계·확정·CSV·연비표 붙여넣기용 복사.
   서버(mg_api)가 모든 검증·권한·상태 계산을 한다. 이 파일은 화면만 담당한다. */
window.MileageUI=(()=>{
 let ctx,epoch=0,openSv=null,probed=false,pend=null,sel=null,filt='all',F=null,openCar=null,det=null,form=null,mineList=[],ALL=null;
 const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $=s=>document.querySelector(s);
 const api=async(action,data={})=>{const r=await fetch('/.netlify/functions/monthly',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:ctx.token(),action,data})});const v=await r.json();if(!r.ok)throw Error(v.error||'요청 실패');return v;};
 const kst=()=>new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
 const num=n=>n==null?'':Number(n).toLocaleString('ko-KR');
 const hm=t=>{if(!t)return '';const d=new Date(t);return `${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;};
 const md=s=>{const m=String(s||'').match(/(\d{4})-(\d{2})-(\d{2})/);return m?`${Number(m[2])}/${Number(m[3])}`:'';};
 const ST={none:'미입력',pending:'검토 대기',done:'확정',reconfirm:'재검토'};
 const newId=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);

 /* ---------- 기사 홈 배너 (월말 며칠만 확인 요청을 보낸다) ---------- */
 function windowDay(){
  /* 말일(내일이 1일)과 1일에만 서버를 확인한다. 말일은 오후반, 1일은 오전반 기사만 입력 대상이다. */
  const d=Number(kst().slice(8,10)),tm=Number(new Date(Date.now()+9*3600e3+864e5).toISOString().slice(8,10));
  return d===1||tm===1||/[?&]mg=1(&|$)/.test(location.search);}
 const forced=()=>/[?&]mg=1(&|$)/.test(location.search);
 const noticeHtml=s=>{const sl=s.slots||[],pm=sl.find(x=>x.kind==='pm'),am=sl.find(x=>x.kind==='am');
  const L=[];if(pm)L.push(`<b>${e(pm.label)} 기사님이십니다.</b> 마지막 운행을 마친 뒤 총 주행거리(km)를 입력해주세요.`);if(am)L.push(`<b>${e(am.label)} 기사님이십니다.</b> 첫 운행을 시작하기 전 총 주행거리(km)를 입력해주세요.`);
  if(!L.length)L.push('<b>말일 오후반</b>은 마지막 운행을 마친 뒤, <b>1일 오전반</b>은 첫 운행을 시작하기 전에 총 주행거리(km)를 입력해주세요.');return L.join('<br>');};
 async function elig(){try{const r=await api('mx_elig');return r.slots||[];}catch{return [];}}
 async function probe(c){
  ctx=c;if(probed||!windowDay()||ctx.state.session.role==='admin')return;
  probed=true;try{const r=await api('mg_open');openSv=r.survey||null;mineList=openSv?openSv.mine:[];if(openSv){openSv.slots=await elig();if(!openSv.slots.length&&!forced())openSv=null;}}catch{probed=false;}
 }
 const active=()=>!!openSv;
 function banner(){
  if(!openSv)return '';
  return `<button type="button" class="hm-tile mg-bn" data-p="mileage"><b>월말 누적거리 등록</b><small>${e(((openSv.slots||[])[0]||{}).label||openSv.title)} · 계기판 누적거리(km)를 입력해 주세요</small></button>`;
 }

 /* ---------- 라우팅 ---------- */
 async function render(page,c){
  ctx=c;++epoch;
  if(ctx.state.session.role==='admin')return adminPage();
  return driverPage();
 }

 /* ================= 기사 화면 ================= */
 async function driverPage(){
  const my=epoch;
  $('#page').innerHTML='<div class="mg-wrap"><p class="muted">불러오는 중…</p></div>';
  let r;try{r=await api('mg_open');}catch(x){ctx.toast(x.message,true);return;}
  if(my!==epoch)return;
  openSv=r.survey||null;mineList=openSv?openSv.mine:[];
  if(openSv)openSv.slots=await elig();
  if(!openSv){$('#page').innerHTML='<div class="mg-wrap"><div class="card"><h3>월말 누적거리 등록</h3><p>지금은 등록 기간이 아닙니다. 월말에 안내가 있으면 이 화면에서 등록해 주세요.</p></div></div>';return;}
  pend=null;sel=(((openSv.slots||[])[0]||{}).car)||openSv.default_car||'';
  drawDriver();
 }
 function drawDriver(step,msg){
  const s=openSv;
  $('#page').innerHTML=`<div class="mg-wrap"><div class="card"><h3>${e(s.title)}</h3>
   <div class="mg-ok" style="background:#fff7e0;color:#7a4a00">${noticeHtml(s)}</div>
   <p class="muted">${md(s.open_to)}까지 등록할 수 있습니다. 같은 차량을 다시 등록하면 이력이 남고, 담당자가 확인합니다.</p>
   ${msg?`<div class="mg-ok">${e(msg)}</div>`:''}
   <label class="mg-l">차량번호 (4자리)${sel?' <small>배차 차량이 들어가 있습니다. 대차했다면 실제 탄 차량 번호로 고쳐 주세요.</small>':''}</label>
   <input id="mgCar" inputmode="numeric" maxlength="4" pattern="[0-9]*" autocomplete="off" placeholder="예: 1114" ${step==='confirm'?'disabled':''} value="${e(sel)}">
   <label class="mg-l">계기판 누적거리 (km)</label>
   <input id="mgKm" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="숫자만 입력 (예: 52000)" ${step==='confirm'?'disabled':''} value="${step==='confirm'?e(pend.km):''}">
   ${step==='confirm'?`<div class="mg-cf"><b>${e(pend.car)}번 차량 · ${num(pend.km)} km</b><span>맞으면 등록을 눌러 주세요.</span><div class="toolbar"><button class="btn primary" id="mgYes">맞아요, 등록</button><button class="btn secondary" id="mgNo">다시 입력</button></div></div>`
     :`<div class="toolbar"><button class="btn primary mg-big" id="mgGo">등록</button></div>`}
   <div id="mgMsg" class="bad"></div></div>
   ${mineList.length?`<div class="card"><h3>내가 등록한 내역</h3>${mineList.map(m=>`<div class="mg-mine"><b>${e(m.car)}</b><span>${num(m.km)} km</span><small>${hm(m.at)}</small><button class="btn secondary mg-ed" data-car="${e(m.car)}">수정</button></div>`).join('')}<p class="muted">숫자를 잘못 넣었으면 [수정]을 눌러 다시 등록하세요. 가장 최근 값이 최신값이 되고 이전 값은 이력에 남습니다.</p></div>`:''}</div>`;
  document.querySelectorAll('.mg-ed').forEach(b=>b.onclick=()=>{sel=b.dataset.car;pend=null;drawDriver();const k=$('#mgKm');if(k){k.focus();window.scrollTo(0,0);}});
  const go=$('#mgGo');
  if(go)go.onclick=()=>{
   const car=$('#mgCar').value,km=$('#mgKm').value.replace(/[,\s]/g,'');
   if(!/^\d{4}$/.test(car)){$('#mgMsg').textContent='차량번호 숫자 4자리를 입력하세요.';return;}
   if(!s.cars.includes(car)){$('#mgMsg').textContent=car+'번은 조사 대상 차량이 아닙니다. 번호를 다시 확인해 주세요.';return;}
   if(!/^\d{1,7}$/.test(km)){$('#mgMsg').textContent='누적거리는 숫자(0 이상의 정수)로 입력하세요.';return;}
   sel=car;pend={car,km:String(Number(km)),req:newId()};drawDriver('confirm');
  };
  if($('#mgNo'))$('#mgNo').onclick=()=>{pend=null;drawDriver();};
  if($('#mgYes'))$('#mgYes').onclick=async()=>{
   const b=$('#mgYes');b.disabled=true;b.textContent='등록 중…';
   try{
    const r=await api('mg_submit',{survey:openSv.id,car:pend.car,km:pend.km,request:pend.req});
    if(!r.duplicate)mineList=[{car:pend.car,km:Number(pend.km),at:new Date().toISOString()},...mineList].slice(0,5);
    const done=pend;pend=null;drawDriver(null,`${done.car}번 ${num(done.km)} km 등록되었습니다.`);
   }catch(x){b.disabled=false;b.textContent='맞아요, 등록';$('#mgMsg').textContent=x.message+' (같은 버튼을 다시 누르면 중복 없이 다시 시도됩니다)';}
  };
 }

 /* ================= 관리자 화면 ================= */
 async function adminPage(){
  const my=epoch;
  $('#page').innerHTML='<div class="mg-wrap"><p class="muted">불러오는 중…</p></div>';
  try{
   const list=await api('mg_surveys');if(my!==epoch)return;
   if(!sel||!list.some(x=>x.id===sel))sel=(list[0]||{}).id||null;
   F={list,data:null,at:null};
   if(!list.length){form={mode:'new'};try{form.cars=(await api('mg_defaults')).cars;}catch{form.cars=[];}}
   if(sel)await loadList(my);
  }catch(x){ctx.toast(x.message,true);return;}
  if(my===epoch)drawAdmin();
 }
 async function loadList(my){const [d,a]=await Promise.all([api('mg_list',{survey:sel}),api('mx_all',{survey:sel})]);if(my&&my!==epoch)return;F.data=d;F.at=new Date();ALL={};a.rows.forEach(x=>{ALL[x.car]=baseOf(x.recs,x.final_id);});}
 /* 차량별 입력값: 기준값 = 가장 큰 값(같으면 나중 입력). 나머지는 입력 순서대로. */
 function baseOf(recs,finalId){
  if(!recs.length)return {base:null,others:[],n:0};
  let b=recs[0];recs.forEach(r=>{if(Number(r.km)>Number(b.km)||(Number(r.km)===Number(b.km)&&r.at>b.at))b=r;});
  const mx=b,pick=finalId&&recs.find(r=>r.id===finalId);if(pick)b=pick;   /* 관리자가 고른 값(확정)이 있으면 그 값이 기준값 */
  return {base:b,others:recs.filter(r=>r!==b).sort((x,y)=>x.at<y.at?-1:1),n:recs.length,manual:!!pick&&pick!==mx&&Number(pick.km)!==Number(mx.km)};
 }
 const gap=(k,b)=>{const d=Number(k)-Number(b);return d===0?'±0':(d>0?'+':'-')+num(Math.abs(d));};
 const who=r=>`${hm(r.at)} ${e(r.by||'기사')} · ${e(r.label)}`;
 function counts(){
  const c={none:0,pending:0,done:0,reconfirm:0,bad:0};
  F.data.rows.forEach(r=>{c[r.status]++;if(isBad(r))c.bad++;});return c;
 }
 const diff=r=>(r.prev_km!=null&&r.last_km!=null)?Number(r.last_km)-Number(r.prev_km):null;
 const isBad=r=>{const d=diff(r);return d!=null&&(d<0||d>20000);};
 function drawAdmin(){
  const my=epoch;
  if(!F.list.length&&!form)form={mode:'new'};
  const sv=F.data&&F.data.survey,c=F.data?counts():null,total=F.data?F.data.rows.length:0;
  $('#page').innerHTML=`<div class="mg-wrap">
   <div class="toolbar">${F.list.length?`<select id="mgSv">${F.list.map(x=>`<option value="${x.id}" ${x.id===sel?'selected':''}>${e(x.title)} (${x.status==='open'?'열림':'닫힘'} · 기록 ${x.records})</option>`).join('')}</select>`:''}
    <button class="btn secondary" id="mgNew">새 조사 만들기</button>${sv?'<button class="btn secondary" id="mgEdit">조사 설정</button><button class="btn secondary" id="mgRe">새로 가져오기</button>':''}</div>
   ${form?formHtml(sv):''}
   ${sv?`<p class="muted">기준일 ${md(sv.base_date)} · 등록 기간 ${md(sv.open_from)}~${md(sv.open_to)} · ${sv.open_now?'<b class="mg-on">지금 기사에게 열려 있음</b>':'지금은 기사 등록이 닫혀 있음'} · 마지막으로 가져온 시각 ${hm(F.at)}</p>
   <div class="mg-cards"><div><small>전체</small><b>${total}대</b></div><div class="${c.none?'warn':''}"><small>미입력</small><b>${c.none}</b></div><div><small>검토 대기</small><b>${c.pending}</b></div><div class="${c.reconfirm?'warn':''}"><small>재검토</small><b>${c.reconfirm}</b></div><div class="ok"><small>확정</small><b>${c.done}</b></div></div>
   <div class="tt-flt">${[['all','전체'],['none','미입력'],['pending','검토 대기'],['reconfirm','재검토'],['done','확정'],['bad','이상값 의심']].map(([k,t])=>`<button type="button" data-f="${k}" class="${filt===k?'on':''}">${t}${k==='bad'&&c.bad?' '+c.bad:''}</button>`).join('')}</div>
   <div class="toolbar"><button class="btn primary" id="mgAll">기준값으로 일괄 확정</button><button class="btn secondary" id="mgXls">엑셀 받기 (차량번호·운행키로수)</button><button class="btn secondary" id="mgCopy">복사하기</button></div>
   <div class="table-wrap"><table class="mg-t"><thead><tr><th>차량</th><th>상태</th><th>기준값 <small>기본: 가장 큰 값</small></th><th>다른 입력값 <small>누르면 기준값으로 · 차이는 작은 숫자</small></th><th>확정 값</th><th>지난 조사 대비</th></tr></thead><tbody>${rowsHtml()}</tbody></table></div>`:''}
  </div>`;
  const q=(id,fn)=>{const el=$(id);if(el)el.onclick=fn;};
  if($('#mgSv'))$('#mgSv').onchange=async ev=>{sel=ev.target.value;openCar=null;form=null;try{await loadList(my);}catch(x){ctx.toast(x.message,true);}drawAdmin();};
  q('#mgNew',async()=>{form={mode:'new'};try{form.cars=(await api('mg_defaults')).cars;}catch{form.cars=[];}drawAdmin();});
  q('#mgEdit',()=>{form={mode:'edit',cars:sv.cars};drawAdmin();});
  q('#mgRe',async()=>{try{await loadList(my);if(openCar)await loadDet();}catch(x){ctx.toast(x.message,true);}drawAdmin();});
  document.querySelectorAll('.tt-flt button[data-f]').forEach(b=>b.onclick=()=>{filt=b.dataset.f;drawAdmin();});
  document.querySelectorAll('.mx-pick').forEach(el=>el.onclick=async ev=>{ev.stopPropagation();
   if(!confirm(`${el.dataset.car}번 차량의 기준값을 ${num(el.dataset.km)} km로 바꿉니다.\n이 값이 확정되어 엑셀·복사에 쓰입니다.`))return;
   try{await api('mg_confirm',{survey:sel,car:el.dataset.car,record:el.dataset.rid});await loadList(0);if(openCar)await loadDet();ctx.toast('기준값을 바꿨습니다.');}catch(x){ctx.toast(x.message,true);}drawAdmin();});
  document.querySelectorAll('tr[data-car]').forEach(tr=>tr.onclick=async()=>{openCar=openCar===tr.dataset.car?null:tr.dataset.car;det=null;if(openCar){await loadDet();}drawAdmin();});
  q('#mgAll',confirmAll);q('#mgXls',xlsx);q('#mgCopy',copyPaste);
  wireForm();wireDet();
 }
 function rowsHtml(){
  return F.data.rows.filter(r=>filt==='all'||(filt==='bad'?isBad(r):r.status===filt)).map(r=>{
   const d=diff(r),A=(ALL&&ALL[r.car])||{base:null,others:[],n:0};
   const baseCell=A.base?`<b class="mx-b">${num(A.base.km)}</b>${A.manual?' <span class="mx-m">직접 선택</span>':''}<small class="mx-w">${who(A.base)}</small>`:`<span class="muted">입력 없음${r.who?' · 최근 배차: '+e(r.who):''}</span>`;
   const oth=A.others.map(o=>`<div class="mx-o mx-pick" data-car="${r.car}" data-rid="${o.id}" data-km="${o.km}" title="누르면 이 값이 기준값이 됩니다"><span>${num(o.km)}</span><small class="mx-d">${gap(o.km,A.base.km)}</small><small class="mx-w">${who(o)}</small></div>`).join('');
   return `<tr data-car="${r.car}" class="mg-r ${r.status}"><td><b>${r.car}</b></td><td><span class="mg-st ${r.status}">${ST[r.status]}</span></td><td>${baseCell}</td><td><div class="mx-os">${oth}</div></td><td>${num(r.final_km)}</td>
    <td class="${isBad(r)?'bad':''}">${d==null?'':(d>0?'+':'')+num(d)}</td></tr>${openCar===r.car?`<tr class="mg-d"><td colspan="6">${detHtml(r)}</td></tr>`:''}`;}).join('')||'<tr><td colspan="6" class="muted">해당하는 차량이 없습니다.</td></tr>';
 }
 async function loadDet(){try{det=await api('mg_detail',{survey:sel,car:openCar});}catch(x){ctx.toast(x.message,true);det=null;}}
 function detHtml(r){
  if(!det)return '불러오는 중…';
  return `<div class="mg-det">${det.records.length?det.records.map(m=>`<label class="mg-h"><input type="radio" name="mgPick" value="${m.id}" ${m.id===det.final_id?'checked':''}> <b>${num(m.km)} km</b> <small>${hm(m.at)} · ${m.source==='admin'?'관리자 수기':e(m.by||'기사')}</small></label>`).join('')
   :'<p class="muted">입력 기록이 없습니다.</p>'}
   <div class="toolbar">${det.records.length?'<button class="btn primary" id="mgPick">선택한 값으로 확정</button>':''}<input id="mgAddKm" inputmode="numeric" placeholder="수기 추가 km" style="max-width:150px"><button class="btn secondary" id="mgAdd">수기 추가</button></div></div>`;
 }
 function wireDet(){
  const pick=$('#mgPick'),add=$('#mgAdd');
  if(pick)pick.onclick=async ev=>{ev.stopPropagation();const v=document.querySelector('input[name=mgPick]:checked');if(!v){ctx.toast('확정할 값을 선택하세요.',true);return;}
   try{await api('mg_confirm',{survey:sel,car:openCar,record:v.value});await loadList(0);await loadDet();ctx.toast('확정했습니다.');}catch(x){ctx.toast(x.message,true);}drawAdmin();};
  if(add)add.onclick=async ev=>{ev.stopPropagation();const km=$('#mgAddKm').value.replace(/[,\s]/g,'');if(!/^\d{1,7}$/.test(km)){ctx.toast('0 이상의 정수를 입력하세요.',true);return;}
   try{await api('mg_add',{survey:sel,car:openCar,km});await loadList(0);await loadDet();ctx.toast('추가했습니다. 확정은 따로 눌러 주세요.');}catch(x){ctx.toast(x.message,true);}drawAdmin();};
  document.querySelectorAll('.mg-det').forEach(el=>el.onclick=ev=>ev.stopPropagation());
 }
 async function confirmAll(){
  try{
   const p=await api('mx_confirm_max',{survey:sel,preview:true});
   if(p.new+p.reconfirm===0){ctx.toast(`확정할 차량이 없습니다. (이미 확정 ${p.kept}대, 입력 없음 ${p.missing}대)`);return;}
   if(!confirm(`차량별 가장 큰 값(기준값)으로 확정합니다.\n\n새로 확정 ${p.new}대\n확정 후 추가 입력되어 다시 확정 ${p.reconfirm}대\n그대로 유지 ${p.kept}대\n입력 없음(건너뜀) ${p.missing}대\n\n계속할까요?`))return;
   const r=await api('mx_confirm_max',{survey:sel});await loadList(0);if(openCar)await loadDet();ctx.toast(`${r.confirmed}대 확정, ${r.kept}대 유지, 입력 없음 ${r.missing}대`);drawAdmin();
  }catch(x){ctx.toast(x.message,true);}
 }
 function download(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/csv;charset=utf-8'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
 /* 내보내기: 연비표 순서(조사의 차량 순서) 그대로, 값 = 확정값이 있으면 그 값, 없으면 기준값(가장 큰 값), 입력이 없으면 빈칸. */
 const PLATE='경남71자';
 function exportRows(){
  const fin={};F.data.rows.forEach(r=>{fin[r.car]=r.final_km;});
  return F.data.survey.cars.map(c=>{const A=(ALL&&ALL[c])||{base:null};const v=fin[c]!=null?Number(fin[c]):(A.base?Number(A.base.km):null);return [PLATE+c,v];});
 }
 function xlsx(){
  if(typeof XLSX==='undefined'){ctx.toast('엑셀 도구를 불러오지 못했습니다. 인터넷 연결을 확인하세요.',true);return;}
  const rows=exportRows(),sv=F.data.survey,empty=rows.filter(x=>x[1]==null).length;
  const ws=XLSX.utils.aoa_to_sheet([['차량번호','운행키로수'],...rows.map(x=>[x[0],x[1]==null?null:x[1]])]);
  ws['!cols']=[{wch:16},{wch:14}];
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'누적거리');
  XLSX.writeFile(wb,`누적거리_${sv.title.replace(/[\\/:*?"<>|\s]+/g,'_')}.xlsx`);
  ctx.toast(`${rows.length}대를 엑셀로 받았습니다. 입력이 없는 ${empty}대는 빈칸입니다.`);
 }
 async function copyPaste(){
  const rows=exportRows(),empty=rows.filter(x=>x[1]==null).length;
  const text=rows.map(x=>x[0]+'\t'+(x[1]==null?'':x[1])).join('\n');
  try{await navigator.clipboard.writeText(text);}catch{const t=document.createElement('textarea');t.value=text;document.body.appendChild(t);t.select();document.execCommand('copy');t.remove();}
  ctx.toast(`${rows.length}대를 복사했습니다(차량번호·운행키로수, 빈칸 ${empty}대). 연비표 차량번호 칸(A147)에 붙여넣으세요.`);
 }
 function formHtml(sv){
  const edit=form.mode==='edit',s=edit?sv:null,today=kst(),recs=edit&&F.list.find(x=>x.id===sel).records>0;
  const ld=(()=>{const t=new Date(today+'T00:00:00Z');return new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).toISOString().slice(0,10);})(),nx=(()=>{const t=new Date(ld+'T00:00:00Z');return new Date(t.getTime()+864e5).toISOString().slice(0,10);})();
  return `<div class="card"><h3>${edit?'조사 설정':'새 조사 만들기'}</h3>
   <div class="mg-fg"><label>제목<input id="fTitle" maxlength="60" value="${e(s?s.title:today.slice(5,7)*1+'월 말 누적거리 조사')}"></label>
   <label>기준일 (말일)<input id="fBase" type="date" value="${s?s.base_date:ld}"></label>
   <label>기사 등록 시작 (말일)<input id="fFrom" type="date" value="${s?s.open_from:ld}"></label>
   <label>기사 등록 마감 (1일)<input id="fTo" type="date" value="${s?s.open_to:nx}"></label>
   ${edit?`<label>상태<select id="fSt"><option value="open" ${s.status==='open'?'selected':''}>열림</option><option value="closed" ${s.status==='closed'?'selected':''}>닫힘</option></select></label>`:''}</div>
   <label class="mg-l">대상 차량 (한 줄에 한 대, ${recs?'기록이 있어 변경할 수 없음':'이 목록이 이 조사에 보존됩니다'})</label>
   <textarea id="fCars" rows="5" ${recs?'disabled':''}>${e((form.cars||[]).join('\n'))}</textarea>
   <div class="toolbar"><button class="btn primary" id="fSave">저장</button><button class="btn secondary" id="fCancel">닫기</button></div><div id="fMsg" class="bad"></div></div>`;
 }
 function wireForm(){
  if(!form)return;
  $('#fCancel').onclick=()=>{form=null;drawAdmin();};
  $('#fSave').onclick=async()=>{
   const d={title:$('#fTitle').value.trim(),base_date:$('#fBase').value,open_from:$('#fFrom').value,open_to:$('#fTo').value};
   if(form.mode==='edit'){d.id=sel;d.status=$('#fSt').value;}
   if(!$('#fCars').disabled)d.cars=$('#fCars').value.split(/\s+/).filter(Boolean);
   try{const r=await api('mg_save',d);sel=r.id;form=null;await adminPage();ctx.toast('저장했습니다.');}catch(x){$('#fMsg').textContent=x.message;}
  };
 }
 return {render,probe,banner,active};
})();
