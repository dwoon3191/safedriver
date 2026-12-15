/* v2.7.1 피드백 대화창: 전체 기사 일괄발송 (관리자 전용). 서버 bc_api가 권한·인원·중복 발송을 다시 검사한다. */
(function(root){
 'use strict';
 const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const uuid=()=>(root.crypto&&crypto.randomUUID)?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/[x]/g,()=>Math.floor(Math.random()*16).toString(16));
 async function open(ctx,opt){
  const api=async(a,d={})=>{const r=await fetch('/.netlify/functions/monthly',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:ctx.token(),action:'bc_'+a,data:d})});const v=await r.json();if(!r.ok)throw Error(v.error||'요청 실패');return v;};
  let drivers=[],sel=new Set(),q='',tab='send',body='',batch=uuid(),step=1,busy=false,hist=[],delId='',msg='';
  const $=s=>document.querySelector('#modalBody '+s);
  const shell=()=>{ctx.openModal('<div class="bcw"><p class="small">불러오는 중…</p></div>');};
  shell();
  try{drivers=await api('targets');}catch(x){ctx.toast(x.message,true);ctx.closeModal();return;}
  drivers.forEach(d=>{if(d.employment==='재직')sel.add(d.id);});
  const shown=()=>{const n=q.trim().toLowerCase();return drivers.filter(d=>!n||(d.name+' '+d.login_id).toLowerCase().includes(n));};
  function draw(){
   const head=`<div class="bcTabs"><button type="button" class="stChip ${tab==='send'?'on':''}" data-t="send">새로 보내기</button><button type="button" class="stChip ${tab==='hist'?'on':''}" data-t="hist">발송 내역</button></div>`;
   let h='';
   if(tab==='hist')h=histView();
   else if(step===2){
    const names=drivers.filter(d=>sel.has(d.id)).map(d=>d.name);
    h=`<h3>발송 확인</h3><p><b>${e(names.slice(0,3).join(', '))}${names.length>3?` 외 ${names.length-3}명`:''}</b> 총 <b>${names.length}명</b>에게 아래 내용을 보냅니다.</p><div class="bcPrev">${e(body)}</div><p class="small">각 기사님의 피드백 대화창에 관리자 글로 들어가며 "새 글" 표시가 뜹니다. 보낸 뒤에는 수정할 수 없고 "발송 내역"에서 일괄 삭제만 할 수 있습니다.</p><div class="bcRow"><button type="button" class="btn secondary" id="bcBack" ${busy?'disabled':''}>돌아가기</button><button type="button" class="btn primary" id="bcGo" ${busy?'disabled':''}>${busy?'보내는 중…':names.length+'명에게 보내기'}</button></div>`;
   }else{
    const list=shown();
    h=`<h3>전체 기사 일괄발송</h3><label class="small">내용 (최대 1000자)<textarea id="bcBody" rows="5" maxlength="1000" placeholder="기사님들께 보낼 내용을 입력하세요.">${e(body)}</textarea></label><div class="small" id="bcCnt">${body.length}/1000</div>
    <div class="bcRow"><b id="bcSel">받는 기사 ${sel.size}명 / 전체 ${drivers.length}명</b><button type="button" class="stChip" id="bcAct">재직 전체</button><button type="button" class="stChip" id="bcAll">모두 선택</button><button type="button" class="stChip" id="bcNone">모두 해제</button></div>
    <input id="bcQ" class="fbSearch" type="search" placeholder="기사 이름 검색" autocomplete="off" value="${e(q)}">
    <div class="bcList">${list.map(d=>`<label class="bcItem"><input type="checkbox" data-id="${e(d.id)}" ${sel.has(d.id)?'checked':''}> ${e(d.name)}${d.employment!=='재직'?` <span class="bcOff">${e(d.employment)}</span>`:''}</label>`).join('')||'<p class="small">검색 결과가 없습니다.</p>'}</div>
    <div class="bcRow"><span class="small" id="bcMsg">${e(msg)}</span><button type="button" class="btn primary" id="bcNext">다음 (확인)</button></div>`;
   }
   ctx.openModal(`<div class="bcw">${head}${h}</div>`);
   bind();
  }
  function histView(){
   if(!hist.length)return '<h3>발송 내역</h3><p class="small">일괄발송 내역이 없습니다.</p>';
   return `<h3>발송 내역</h3><p class="small">최근 30건. 삭제하면 모든 기사님 화면에서 사라지며 되돌릴 수 없습니다.</p>`+hist.map(x=>`<div class="bcH"><div><b>${e(new Date(x.created_at).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}))}</b> · ${x.cnt}명</div><div class="bcPrev">${e(x.body)}</div>${delId===x.batch_id?`<div class="bcRow"><span class="small">정말 ${x.cnt}명 모두에게서 삭제할까요?</span><button type="button" class="btn secondary" data-no="1">취소</button><button type="button" class="btn danger" data-del2="${e(x.batch_id)}" ${busy?'disabled':''}>삭제</button></div>`:`<button type="button" class="btn secondary" data-del="${e(x.batch_id)}">일괄 삭제</button>`}</div>`).join('');
  }
  async function loadHist(){try{hist=await api('list');}catch(x){ctx.toast(x.message,true);hist=[];}}
  function bind(){
   document.querySelectorAll('#modalBody .bcTabs [data-t]').forEach(b=>b.onclick=async()=>{tab=b.dataset.t;delId='';if(tab==='hist')await loadHist();draw();});
   if(tab==='hist'){
    document.querySelectorAll('#modalBody [data-del]').forEach(b=>b.onclick=()=>{delId=b.dataset.del;draw();});
    document.querySelectorAll('#modalBody [data-no]').forEach(b=>b.onclick=()=>{delId='';draw();});
    document.querySelectorAll('#modalBody [data-del2]').forEach(b=>b.onclick=async()=>{busy=true;draw();try{const r=await api('delete',{batch_id:b.dataset.del2});ctx.toast(`${r.count}건을 삭제했습니다.`);delId='';await loadHist();if(opt&&opt.done)opt.done();}catch(x){ctx.toast(x.message,true);}busy=false;draw();});
    return;
   }
   if(step===2){
    $('#bcBack').onclick=()=>{step=1;draw();};
    $('#bcGo').onclick=async()=>{busy=true;draw();
     try{const r=await api('send',{body,batch_id:batch,user_ids:[...sel]});ctx.toast(`${r.count}명에게 보냈습니다.${r.duplicate?' (이미 발송된 내용입니다)':''}`);body='';batch=uuid();step=1;msg='';if(opt&&opt.done)opt.done();tab='hist';await loadHist();}
     catch(x){ctx.toast(x.message,true);}
     busy=false;draw();};
    return;
   }
   const ta=$('#bcBody');ta.oninput=()=>{body=ta.value;$('#bcCnt').textContent=body.length+'/1000';};
   const upd=()=>{const s=$('#bcSel');if(s)s.textContent=`받는 기사 ${sel.size}명 / 전체 ${drivers.length}명`;};
   document.querySelectorAll('#modalBody .bcItem input').forEach(c=>c.onchange=()=>{if(c.checked)sel.add(c.dataset.id);else sel.delete(c.dataset.id);upd();});
   $('#bcAct').onclick=()=>{sel=new Set(drivers.filter(d=>d.employment==='재직').map(d=>d.id));draw();};
   $('#bcAll').onclick=()=>{shown().forEach(d=>sel.add(d.id));draw();};
   $('#bcNone').onclick=()=>{shown().forEach(d=>sel.delete(d.id));draw();};
   const qi=$('#bcQ');qi.oninput=()=>{q=qi.value;const p=qi.selectionStart;draw();const n=$('#bcQ');n.focus();n.setSelectionRange(p,p);};
   $('#bcNext').onclick=()=>{body=ta.value;if(!body.trim()){msg='내용을 입력하세요.';draw();return;}if(!sel.size){msg='받는 기사를 선택하세요.';draw();return;}msg='';step=2;draw();};
  }
  draw();
 }
 root.BroadcastUI={open};
})(window);
