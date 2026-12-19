/* v2.10.0 전체 배차표 (기사 화면). 관리자가 올린 배차일지 엑셀과 같은 열·같은 순서·같은 색으로 보여 준다.
   읽기 전용. 휴무자는 엑셀 기준으로 보여 준다. */
(function(root){
 'use strict';
 const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $=s=>document.querySelector(s);
 const WD=['일','월','화','수','목','금','토'];
 const seoul=(off=0)=>new Date(Date.now()+9*3600e3+off*864e5).toISOString().slice(0,10);
 const lab=d=>{const t=new Date(d+'T00:00:00Z');return {md:`${t.getUTCMonth()+1}/${t.getUTCDate()}`,wd:WD[t.getUTCDay()],long:`${t.getUTCFullYear()}-${String(t.getUTCMonth()+1).padStart(2,'0')}-${String(t.getUTCDate()).padStart(2,'0')}(${WD[t.getUTCDay()]})`};};
 const ht=t=>/^\d{4}$/.test(t||'')?`${Number(t.slice(0,2))}:${t.slice(2)}`:'';
 const car4=c=>{const m=String(c||'').match(/(\d{4})$/);return m?m[1]:String(c||'');};
 const nfc=x=>String(x??'').normalize('NFC');
 let ctx,epoch=0;
 const api=async(action,data={})=>{const r=await fetch('/.netlify/functions/monthly',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:ctx.token(),action,data})});const v=await r.json();if(!r.ok)throw Error(v.error||'요청 실패');return v;};
 async function render(page,c){
  ctx=c;const my=++epoch;
  const dates=[0,1,2].map(seoul);
  let sel=0,q='',cache={};
  $('#page').innerHTML='<div class="ad-wrap"><p class="ad-note">불러오는 중…</p></div>';
  async function load(d){if(!cache[d]){try{cache[d]=await api('dx_day',{date:d});}catch(x){ctx.toast(x.message,true);cache[d]={registered:false,error:true};}}return cache[d];}
  const chips=()=>dates.map((d,i)=>`<button type="button" class="ad-chip${i===sel?' on':''}" data-i="${i}">${['오늘','내일','모레'][i]}<small>${lab(d).md}(${lab(d).wd})</small></button>`).join('');
  function table(day){
   const rows=day.rows||[],me=nfc(day.me||''),ql=nfc(q).trim().toLowerCase();
   let shown=rows.map((r,i)=>({r,i}));
   if(ql)shown=shown.filter(({r})=>[r.route,r.seq,car4(r.car),r.note,r.am_name,r.pm_name].some(v=>nfc(v).toLowerCase().includes(ql)));
   const cell=(r,k,txt,cls='')=>{const f=(r.fills||[])[k];return `<td class="${cls}"${f?` style="background:#${e(f)}"`:''}>${e(txt)}</td>`;};
   const mine=r=>me&&(nfc(r.am_name)===me||nfc(r.pm_name)===me);
   const body=shown.map(({r,i})=>`<tr class="${mine(r)?'me':''}"${mine(r)?' data-me="1"':''}>${cell(r,0,i+1,'n')}${cell(r,1,car4(r.car))}${cell(r,2,r.route)}${cell(r,3,r.seq)}${cell(r,4,r.note||'-','sp')}${cell(r,5,r.am_name||'-','nm')}${cell(r,6,ht(r.am_time),'tm')}${cell(r,7,r.pm_name||'-','nm')}${cell(r,8,ht(r.pm_time),'tm')}</tr>`).join('')||'<tr><td colspan="9" class="ad-none">조건에 맞는 줄이 없습니다.</td></tr>';
   return `<div class="ad-tw"><table class="ad-t"><thead><tr><th>연번</th><th>차량</th><th>노선</th><th>순번</th><th>특이</th><th>오전반</th><th>출발</th><th>오후반</th><th>출발</th></tr></thead><tbody>${body}</tbody></table></div><div class="ad-cnt">${ql?`검색 결과 ${shown.length}줄 / 전체 ${rows.length}줄`:`전체 ${rows.length}줄 (배차일지 엑셀과 같은 순서)`}</div>`;
  }
  async function draw(){
   const d=dates[sel],day=await load(d);if(my!==epoch)return;
   const L=lab(d);let body='';
   if(!day.registered){
    body=`<div class="ad-box"><b>${day.error?'불러오지 못했습니다':'배차 미등록'}</b><p>${day.error?'잠시 뒤 다시 열어 주세요.':`${e(L.md)}(${e(L.wd)}) 배차표가 아직 등록되지 않았습니다.<br>등록되면 이 화면에 표시됩니다.`}</p></div>`;
   }else{
    const am=(day.rows||[]).filter(r=>r.am_name).length,pm=(day.rows||[]).filter(r=>r.pm_name).length,off=Array.isArray(day.off_file)?day.off_file:null;
    body=`<div class="ad-sum"><div><b>${am}</b>오전반</div><div><b>${pm}</b>오후반</div>${off?`<div><b>${off.length}</b>휴무자</div>`:''}</div>
     <div class="ad-sr"><input id="adQ" type="search" inputmode="search" placeholder="노선 · 이름 · 차량 검색" value="${e(q)}" autocomplete="off"><button type="button" id="adMe">내 줄로 ↓</button></div>
     ${day.extras?'':'<p class="ad-warn">이 날짜는 특이사항·색상 정보 없이 올라와 있습니다.</p>'}
     <div id="adTb">${table(day)}</div>
     ${off?`<div class="ad-off"><b>휴무자 ${off.length}명</b><p>${off.map(e).join(' · ')||'없음'}</p></div>`:''}
     <p class="ad-hint">휴대폰을 가로로 돌리면 더 크게 보입니다.</p>`;
   }
   $('#page').innerHTML=`<div class="ad-wrap"><div class="ad-hd"><b>대운교통㈜ 배차일지</b><span>${e(L.long)}</span></div><div class="ad-chips">${chips()}</div>${body}</div>`;
   document.querySelectorAll('.ad-chip').forEach(b=>b.onclick=()=>{sel=Number(b.dataset.i);q='';draw();});
   const qi=$('#adQ');
   if(qi)qi.oninput=()=>{q=qi.value;$('#adTb').innerHTML=table(day);};
   const mb=$('#adMe');
   if(mb)mb.onclick=()=>{const t=document.querySelector('#adTb tr[data-me]');if(t)t.scrollIntoView({behavior:'smooth',block:'center'});else ctx.toast('오늘 이 날짜에는 내 배차가 없습니다.');};
  }
  await draw();
 }
 root.AllDispatchUI={render};
})(typeof window!=='undefined'?window:globalThis);
