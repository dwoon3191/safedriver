/* Dispatch (배차): file merge + validation (core), admin upload/view, driver "today" screen. */
(function(root){
 'use strict';
 /* ---------- core: pure functions (also run by node tests) ---------- */
 const core=(()=>{
  const nfc=x=>String(x??'').normalize('NFC').trim();
  function parseCsv(text){
   text=String(text||'').replace(/^﻿/,'');
   const rows=[];let row=[],cell='',q=false;
   for(let i=0;i<text.length;i++){
    const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=c;}
    else if(c==='"')q=true;
    else if(c===','){row.push(cell);cell='';}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);cell='';rows.push(row);row=[];}
    else cell+=c;
   }
   if(cell!==''||row.length){row.push(cell);rows.push(row);}
   return rows;
  }
  function dateText(v,csv){
   let s;
   if(v instanceof Date&&!isNaN(v)){s=new Date(v.getTime()+9*3600e3).toISOString().slice(0,10);}
   else if(typeof v==='number'&&v>30000&&v<80000){s=new Date(Date.UTC(1899,11,30)+Math.round(v)*864e5).toISOString().slice(0,10);}
   else{
    s=nfc(v);
    if(/^\d{8}$/.test(s))s=`${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}`;
    else if(/^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(s)){const [y,m,d]=s.split(/[-./]/);s=`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;}
    else throw new Error(`날짜 형식 확인 필요 (${s||'빈 칸'})`);
   }
   const t=new Date(s+'T00:00:00Z');
   if(isNaN(t)||t.toISOString().slice(0,10)!==s)throw new Error(`존재하지 않는 날짜입니다 (${s})`);
   return s;
  }
  function routeText(v,allowEmpty){
   if(v instanceof Date)throw new Error('노선이 날짜로 바뀌었습니다. 파일을 엑셀에서 저장하지 말고 원본 그대로 올리세요.');
   if(typeof v==='number'){
    if(Number.isInteger(v)&&v>=1&&v<=9999)return String(v);
    throw new Error(`노선이 숫자·날짜로 바뀌었습니다 (${v}). 원본 파일을 그대로 올리세요.`);
   }
   const s=nfc(v);
   if(!s){if(allowEmpty)return null;throw new Error('노선이 비어 있습니다');}
   if(/^\d{1,2}월-\d{1,2}$/.test(s)||/^\d{1,2}-\d{1,2}월$/.test(s)||/^\d{4}[-./]\d{1,2}[-./]\d{1,2}/.test(s)||/^[A-Za-z]{3}-\d{1,2}$/.test(s))
    throw new Error(`노선이 날짜처럼 바뀌었습니다 (${s}). 원본 파일을 엑셀에서 저장하지 말고 그대로 올리세요.`);
   if(s.length>12||!/^[0-9A-Za-z가-힣]+(-[0-9A-Za-z가-힣]+)?$/.test(s))throw new Error(`노선 표기 확인 필요 (${s})`);
   return s;
  }
  function seqText(v,allowEmpty){
   const s=typeof v==='number'?(Number.isInteger(v)?String(v):'x'):nfc(v);
   if(!s&&allowEmpty)return null;
   if(!/^\d{1,3}$/.test(s)||Number(s)<1)throw new Error(`운행순번 확인 필요 (${s||'빈 칸'})`);
   return String(Number(s));
  }
  function timeText(v){
   if(v==null||nfc(v)==='')return null;
   if(typeof v==='number'||v instanceof Date)throw new Error('시각이 숫자·날짜로 바뀌었습니다. 원본 파일을 그대로 올리세요.');
   const s=nfc(v);
   // The ERP writes "__" for a trip that does not run (운휴, no time and no crew). Treat it as "no time".
   if(/^_+$/.test(s))return null;
   if(!/^([01]\d|2[0-3])[0-5]\d$/.test(s))throw new Error(`시각은 4자리(예: 0513)여야 합니다 (${s})`);
   return s;
  }
  const carText=v=>{const s=nfc(v);if(!s||s.length>20)throw new Error('차량번호 확인 필요');return s;};
  const nameText=v=>{const s=nfc(v);return s?s:null;};

  /* v2.8.1 배차일지(통합 엑셀) 읽기: '배차일지' 시트 한 장에 날짜·차량·노선·순번·오전/오후 기사·출발시각이 모두 있다. */
  const DAILY_SHEET='배차일지';
  function excelTime(v){
   if(v==null||v==='')return null;
   if(typeof v==='number'){
    if(!(v>=0&&v<1.0000001))throw new Error(`출발시각 확인 필요 (${v})`);
    const m=Math.round(v*1440)%1440;
    return String(Math.floor(m/60)).padStart(2,'0')+String(m%60).padStart(2,'0');
   }
   if(v instanceof Date)throw new Error('출발시각이 날짜 형식입니다. 파일을 그대로 올리세요.');
   const s=nfc(v);
   if(!s||/^_+$/.test(s))return null;
   const mm=s.match(/^(\d{1,2}):([0-5]\d)(?::\d{2})?$/);
   if(mm&&Number(mm[1])<24)return mm[1].padStart(2,'0')+mm[2];
   if(/^([01]\d|2[0-3])[0-5]\d$/.test(s))return s;
   throw new Error(`출발시각 확인 필요 (${s})`);
  }
  // 배차일지 시트는 수식으로 붙여넣기 시트를 가져오므로, 기사가 비어 있으면 빈 칸이 아니라 숫자 0이 들어 있다
  const dailyName=v=>(v===0||nfc(v)==='0')?null:nameText(v);
  function dailyRecords(rows,fileName,fillInfo){
   const out={records:[],errors:[],date:null,off:null};
   const fail=m=>{out.errors.push(`${fileName}: ${m}`);return out;};
   const top=rows[0]||[],hdr=(rows[1]||[]).map(nfc);
   let date=null;
   try{
    for(const v of top){
     if(v===''||v==null)continue;
     if(typeof v==='number'&&v>30000&&v<80000){date=dateText(v);break;}
     const m=String(v).match(/(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})/);
     if(m){date=dateText(`${m[1]}-${m[2]}-${m[3]}`);break;}
    }
   }catch(err){return fail(err.message);}
   if(!date)return fail('배차일지 시트 위쪽에서 날짜를 찾지 못했습니다.');
   const fm=String(fileName).match(/(\d{4})-(\d{2})-(\d{2})/);
   if(fm&&`${fm[1]}-${fm[2]}-${fm[3]}`!==date)return fail(`파일 이름의 날짜(${fm[1]}-${fm[2]}-${fm[3]})와 시트 안 날짜(${date})가 달라 읽지 않았습니다. 파일을 확인하세요.`);
   const ci=hdr.indexOf('차량번호'),ri=hdr.indexOf('노선번호'),si=hdr.indexOf('배차순번'),ai=hdr.indexOf('오전반'),pi=hdr.indexOf('오후반'),ni=hdr.indexOf('특이사항'),xi=hdr.indexOf('연번');
   const ati=ai<0?-1:hdr.indexOf('출발시각',ai+1),pti=pi<0?-1:hdr.indexOf('출발시각',pi+1);
   const miss=[['차량번호',ci],['노선번호',ri],['배차순번',si],['오전반',ai],['오후반',pi],['오전 출발시각',ati],['오후 출발시각',pti]].filter(x=>x[1]<0).map(x=>x[0]);
   if(miss.length)return fail(`배차일지 시트에 필요한 열이 없습니다 (${miss.join(', ')})`);
   out.date=date;
   // v2.10 휴무자 표: 같은 시트 오른쪽의 '연번 · 성명' 두 번째 묶음 (엑셀 순서 그대로)
   const ofi=hdr.indexOf('성명'),oni=xi>=0?hdr.indexOf('연번',xi+1):-1;
   if(ofi>=0){
    // 휴무자 번호(1,2,3…)가 이어지는 동안만 읽는다. 그 아래의 인원 요약표(오전반·오후반·총인원 등)는 제외.
    const o=[];
    for(let i=2;i<rows.length;i++){
     const rr=rows[i]||[];
     if(oni>=0&&typeof rr[oni]!=='number')break;
     const v=nfc(rr[ofi]);if(v&&v!=='0')o.push(v);
    }
    out.off=o;
   }
   const fg=fillInfo&&fillInfo.grid?fillInfo:null;
   const fillOf=(i,c)=>{if(!fg||c<0)return '';const row=fg.grid[i+(fg.r0||0)];return (row&&row[c+(fg.c0||0)])||'';};
   const showCols=[xi,ci,ri,si,ni,ai,ati,pi,pti];
   for(let i=2;i<rows.length;i++){
    const r=rows[i];
    if(!r)continue;
    if([ci,ri,si].every(k=>nfc(r[k])===''))continue;
    const where=`${fileName} ${i+1}행`;
    try{
     const rec={line:where,date,route:routeText(r[ri]),seq:seqText(r[si]),car:carText(r[ci]),am_name:dailyName(r[ai]),pm_name:dailyName(r[pi]),
      am_time:excelTime(r[ati]),pm_time:excelTime(r[pti]),support_route:null,support_seq:null};
     {const nt=ni>=0?nfc(r[ni]):'';rec.note=(nt&&nt!=='0'&&nt!=='-')?nt.slice(0,20):'';
      const fl=showCols.map(c=>fillOf(i,c));rec.fills=fl.some(Boolean)?fl:[];}
     // 운휴 줄: 기사가 비어 있고 시각이 00:00으로 들어 있다 → 시각 없음으로 본다
     if(!rec.am_name&&rec.am_time==='0000')rec.am_time=null;
     if(!rec.pm_name&&rec.pm_time==='0000')rec.pm_time=null;
     out.records.push(rec);
    }catch(err){out.errors.push(`${where}: ${err.message}`);}
   }
   if(!out.records.length&&!out.errors.length)out.errors.push(`${fileName}: 배차일지 시트에서 배차 줄을 찾지 못했습니다.`);
   return out;
  }

  const CSV_COLS={date:'일자',route:'노선번호',seq:'운행순번',am_time:'오전출발시간',pm_time:'오후출발시간',car:'차량번호'};
  const XLS_COLS={date:'운행일자',car:'차량번호',route:'노선명',seq:'운행순위',support_route:'지원노선명',support_seq:'지원운행순위',am_name:'오전승무원명',pm_name:'오후승무원명'};
  function headerMap(header,cols){
   const idx={};const names=header.map(nfc);
   for(const k of Object.keys(cols)){idx[k]=names.indexOf(cols[k]);}
   const missing=Object.keys(cols).filter(k=>idx[k]<0&&!(k==='support_route'||k==='support_seq')).map(k=>cols[k]);
   return {idx,missing};
  }
  function detect(rows){
   const h=(rows[0]||[]).map(nfc);
   if(h.includes('노선번호')&&h.includes('오전출발시간'))return 'csv';
   if(h.includes('오전승무원명')&&h.includes('오후승무원명'))return 'xls';
   return '';
  }
  function records(kind,rows,fileName){
   const cols=kind==='csv'?CSV_COLS:XLS_COLS;
   const out={records:[],errors:[]};
   const {idx,missing}=headerMap(rows[0]||[],cols);
   if(missing.length){out.errors.push(`${fileName}: 필요한 열이 없습니다 (${missing.join(', ')})`);return out;}
   for(let i=1;i<rows.length;i++){
    const r=rows[i];
    if(!r||r.every(x=>nfc(x)===''))continue;
    const where=`${fileName} ${i+1}행`;
    try{
     const rec={line:where,date:dateText(r[idx.date],kind==='csv'),route:routeText(r[idx.route]),seq:seqText(r[idx.seq]),car:carText(r[idx.car])};
     if(kind==='csv'){rec.am_time=timeText(r[idx.am_time]);rec.pm_time=timeText(r[idx.pm_time]);}
     else{
      rec.am_name=nameText(r[idx.am_name]);rec.pm_name=nameText(r[idx.pm_name]);
      rec.support_route=idx.support_route>=0?routeText(r[idx.support_route],true):null;
      rec.support_seq=idx.support_seq>=0?seqText(r[idx.support_seq],true):null;
     }
     out.records.push(rec);
    }catch(err){out.errors.push(`${where}: ${err.message}`);}
   }
   return out;
  }
  const sameRec=(a,b)=>JSON.stringify({...a,line:0})===JSON.stringify({...b,line:0});

  const showT=t=>t?`${t.slice(0,2)}:${t.slice(2)}`:'비어 있음';
  function compareRows(dailyRows,pairRows){
   const dm=new Map(dailyRows.map(r=>[`${r.route}|${r.seq}`,r])),pm=new Map(pairRows.map(r=>[`${r.route}|${r.seq}`,r]));
   const diffs=[];
   for(const [k,a] of dm){
    const b=pm.get(k),w=`${a.route}번 ${a.seq}순번`;
    if(!b){diffs.push(`${w}: 배차일지 파일에만 있습니다`);continue;}
    if(carShort(a.car)!==carShort(b.car))diffs.push(`${w} 차량: 배차일지 ${a.car} ≠ CSV·XLS ${b.car}`);
    for(const [lab,x,y,who] of [['오전 기사',a.am_name,b.am_name,'XLS'],['오전 출발',a.am_time,b.am_time,'CSV'],['오후 기사',a.pm_name,b.pm_name,'XLS'],['오후 출발',a.pm_time,b.pm_time,'CSV']]){
     const xs=x||'',ys=y||'';
     if(xs!==ys)diffs.push(`${w} ${lab}: 배차일지 ${lab.includes('기사')?(xs||'비어 있음'):showT(xs)} ≠ ${who} ${lab.includes('기사')?(ys||'비어 있음'):showT(ys)}`);
    }
   }
   for(const [k,b] of pm)if(!dm.has(k))diffs.push(`${b.route}번 ${b.seq}순번: CSV·XLS에만 있습니다`);
   return diffs;
  }
  function integrateDaily(days,dayRecs){
   const groups=new Map();
   for(const r of dayRecs){
    if(!groups.has(r.date))groups.set(r.date,{rows:[],errors:[],warnings:[],keys:new Map(),dup:0,extra:[]});
    const g=groups.get(r.date),k=`${r.route}|${r.seq}`,prev=g.keys.get(k);
    if(prev){
     if(sameRec(prev,r))g.dup++;else g.errors.push(`배차일지: 같은 노선·순번이 서로 다른 내용으로 두 번 있습니다 (${r.route}번 ${r.seq}순번)`);
     continue;
    }
    g.keys.set(k,r);
    g.extra.push({route:r.route,seq:Number(r.seq),note:r.note||'',fills:r.fills||[]});
    g.rows.push({route:r.route,seq:Number(r.seq),car:r.car,am_name:r.am_name,am_time:r.am_time,pm_name:r.pm_name,pm_time:r.pm_time,support_route:null,support_seq:null,ord:g.rows.length});
   }
   for(const [date,g] of groups){
    if(g.dup)g.warnings.push(`배차일지: 같은 줄이 중복되어 하나만 사용했습니다 (${g.dup}줄)`);
    const P=days.get(date);
    const asDay=()=>({date,rows:g.rows,errors:[...g.errors],warnings:[...g.warnings],csv:P?P.csv:0,xls:P?P.xls:0,daily:g.rows.length,src:'배차일지',extras:{rows:g.extra,off:null}});
    if(!P){days.set(date,asDay());continue;}
    if(!(P.csv>0&&P.xls>0)){
     const d=asDay();d.warnings.push(`${P.csv?'CSV':'XLS'}만 있어 비교하지 않고 배차일지 파일을 사용했습니다`);days.set(date,d);continue;
    }
    P.daily=g.rows.length;P.errors.push(...g.errors);P.warnings.push(...g.warnings);P.extras={rows:g.extra,off:null};
    if(P.errors.length){P.warnings.push('CSV·XLS 쪽에 오류가 있어 배차일지 파일과 비교하지 않았습니다');P.src='CSV+XLS';continue;}
    const diffs=compareRows(g.rows,P.rows);
    if(diffs.length){P.errors.push(`배차일지 파일과 CSV·XLS 내용이 서로 다릅니다 (${diffs.length}곳). 한쪽 파일을 확인한 뒤 다시 올리세요.`,...diffs);P.src='배차일지 ≠ CSV+XLS';}
    else P.src='CSV+XLS = 배차일지 (일치)';
   }
  }
  function merge(csvRecs,xlsRecs,dayRecs=[],dayOff=new Map()){
   const days=new Map();
   const day=d=>{if(!days.has(d))days.set(d,{date:d,rows:[],errors:[],warnings:[],csv:0,xls:0,daily:0,src:''});return days.get(d);};
   const maps={CSV:new Map(),XLS:new Map()};const bad=new Set();const order=new Map();
   function add(kind,rec){
    const k=`${rec.date}|${rec.route}|${rec.seq}`;const d=day(rec.date);const map=maps[kind];const prev=map.get(k);
    if(prev){
     if(sameRec(prev,rec)){d.warnings.push(`${kind}: 같은 줄이 중복되어 하나만 사용했습니다 (${rec.route}번 ${rec.seq}순번)`);return;}
     d.errors.push(`${kind}: 같은 노선·순번이 서로 다른 내용으로 두 번 있습니다 (${rec.route}번 ${rec.seq}순번)`);bad.add(k);return;
    }
    map.set(k,rec);d[kind==='CSV'?'csv':'xls']++;
    if(kind==='CSV'&&!order.has(k))order.set(k,order.size);
   }
   csvRecs.forEach(r=>add('CSV',r));xlsRecs.forEach(r=>add('XLS',r));
   const keys=new Set([...maps.CSV.keys(),...maps.XLS.keys()]);
   for(const k of keys){
    if(bad.has(k))continue;
    const c=maps.CSV.get(k),x=maps.XLS.get(k);const date=k.split('|')[0];const d=day(date);
    if(!c||!x){const rec=c||x;d.errors.push(`${c?'CSV에만':'XLS에만'} 있는 줄: ${rec.route}번 ${rec.seq}순번 (${rec.line})`);continue;}
    if(c.car!==x.car){d.errors.push(`차량번호 불일치: ${c.route}번 ${c.seq}순번 — CSV ${c.car} / XLS ${x.car}`);continue;}
    d.rows.push({route:c.route,seq:Number(c.seq),car:c.car,am_name:x.am_name,am_time:c.am_time,pm_name:x.pm_name,pm_time:c.pm_time,
     support_route:x.support_route||null,support_seq:x.support_seq||null,ord:order.get(k)});
   }
   if(dayRecs.length)integrateDaily(days,dayRecs);
   for(const [dt,names] of dayOff){const dd=days.get(dt);if(dd&&dd.extras)dd.extras.off=names;}
   const out=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date));
   for(const d of out){
    if(!d.src)d.src=d.csv&&d.xls?'CSV+XLS':d.csv?'CSV만':'XLS만';
    if(!d.daily&&(!d.csv||!d.xls)){d.errors=[`${d.csv?'XLS(승무원표)':'CSV(배차시간표)'} 파일이 없습니다. CSV와 XLS를 함께 올리거나 배차일지 엑셀을 올리세요.`];d.rows=[];}
    d.rows.sort((a,b)=>a.ord-b.ord||a.route.localeCompare(b.route)||a.seq-b.seq);
    d.rows.forEach((r,i)=>{r.ord=i;});
    // one person must appear only once per day (오전·오후 포함)
    const who=new Map();
    for(const r of d.rows)for(const [sh,n,t] of [['오전',r.am_name,r.am_time],['오후',r.pm_name,r.pm_time]]){
     if(!n)continue;if(!who.has(n))who.set(n,[]);who.get(n).push(`${r.route}번 ${r.seq}순번 ${sh}반`);
    }
    for(const [n,w] of who)if(w.length>1)d.errors.push(`중복 배차: ${n} — ${w.join(' / ')}`);
    const blankAm=d.rows.filter(r=>!r.am_name).length,blankPm=d.rows.filter(r=>!r.pm_name).length;
    if(blankAm)d.warnings.push(`오전 승무원이 비어 있는 줄 ${blankAm}개`);
    if(blankPm)d.warnings.push(`오후 승무원이 비어 있는 줄 ${blankPm}개`);
    const noTime=d.rows.filter(r=>(r.am_name&&!r.am_time)||(r.pm_name&&!r.pm_time)).length;
    if(noTime)d.warnings.push(`승무원은 있는데 출발시각이 비어 있는 줄 ${noTime}개`);
    const rev=d.rows.filter(r=>r.am_time&&r.pm_time&&r.am_time>=r.pm_time).length;
    if(rev)d.warnings.push(`오전 출발시각이 오후 출발시각보다 늦거나 같은 줄 ${rev}개 — 값을 확인하세요`);
    const byRoute=new Map();for(const r of d.rows){if(!byRoute.has(r.route))byRoute.set(r.route,[]);byRoute.get(r.route).push(r.seq);}
    const gaps=[];for(const [rt,s] of byRoute){const set=new Set(s);const miss=[];for(let i=1;i<=Math.max(...s);i++)if(!set.has(i))miss.push(i);if(miss.length)gaps.push(`${rt}번 ${miss.join('·')}`);}
    if(gaps.length)d.warnings.push(`빠진 운행순번 (운휴인지 누락인지 파일만으로는 알 수 없습니다): ${gaps.join(', ')}`);
    const sup=d.rows.filter(r=>r.support_route).length;
    if(sup)d.warnings.push(`지원노선 값이 있는 줄 ${sup}개 (그대로 저장됩니다)`);
    d.unmatchedCheck=names=>{const set=new Set(names.map(nfc));const s=new Set();for(const r of d.rows)for(const n of [r.am_name,r.pm_name])if(n&&!set.has(n))s.add(n);return [...s];};
   }
   return out;
  }
  const fmtTime=t=>{if(!t||!/^\d{4}$/.test(t))return '';const h=Number(t.slice(0,2)),m=t.slice(2);const ap=h<12?'오전':'오후';const hh=h%12===0?12:h%12;return `${ap} ${hh}:${m}`;};
  const WD=['일','월','화','수','목','금','토'];
  const dateLabel=d=>{const t=new Date(d+'T00:00:00Z');return {md:`${t.getUTCMonth()+1}/${t.getUTCDate()}`,long:`${t.getUTCMonth()+1}월 ${t.getUTCDate()}일 (${WD[t.getUTCDay()]})`,wd:WD[t.getUTCDay()]};};
  const seoulDate=(offset=0,now=new Date())=>new Date(now.getTime()+9*3600e3+offset*864e5).toISOString().slice(0,10);
  const carShort=c=>{const m=String(c||'').match(/(\d{4})$/);return m?m[1]:String(c||'');};
  return {parseCsv,detect,records,merge,dailyRecords,DAILY_SHEET,fmtTime,dateLabel,seoulDate,carShort,routeText,timeText,nfc};
 })();
 root.DispatchCore=core;
 if(typeof module!=='undefined'&&module.exports)module.exports=core;
 if(typeof document==='undefined')return;

 /* ---------- UI ---------- */
 let ctx,epoch=0;
 const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $=s=>document.querySelector(s);
 const api=async(action,data={})=>{const r=await fetch('/.netlify/functions/monthly',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:ctx.token(),action,data})});const v=await r.json();if(!r.ok)throw Error(v.error||'요청 실패');return v;};
 const run=fn=>async ev=>{const b=ev?.currentTarget;if(b)b.disabled=true;try{await fn(ev);}catch(x){ctx.toast(x.message,true);}finally{if(b)b.disabled=false;}};
 async function render(page,c){ctx=c;++epoch;
  if(page==='dpadmin'){if(ctx.state.session.role!=='admin')throw Error('관리자 전용 화면입니다.');return adminPage();}
  return driverPage();
 }

 /* ----- driver: 오늘 근무 ----- */
 async function driverPage(){
  const my=epoch;
  const dates=[0,1,2].map(o=>core.seoulDate(o));
  $('#page').innerHTML='<div class="wk-wrap"><p class="wk-note">불러오는 중…</p></div>';
  const res=await api('dp_mine',{dates});
  if(my!==epoch)return;
  let sel=0;
  const tabLabel=(d,i)=>`${['오늘','내일','모레'][i]}<small>${core.dateLabel(d).md}(${core.dateLabel(d).wd})</small>`;
  function draw(){
   const day=res.days.find(x=>x.date===dates[sel])||{status:'unregistered',date:dates[sel]};
   const L=core.dateLabel(dates[sel]);
   let body='';
   if(day.status==='unregistered')body=`<section class="wk-card wk-off"><div class="wk-shift">배차 미등록</div><p class="wk-text">${e(L.long)} 배차표가 아직 등록되지 않았습니다.<br>등록되면 이 화면에 표시됩니다.</p></section>`;
   else if(day.status==='off')body=`<section class="wk-card wk-off"><div class="wk-shift">휴무</div><p class="wk-text">${e(L.long)}은 휴무입니다.</p></section>`;
   else body=day.items.map((it,k)=>{
    const am=it.shift==='am';const time=am?it.am_time:it.pm_time;
    const other=am?{label:'오후반',name:it.pm_name,t:it.pm_time}:{label:'오전반',name:it.am_name,t:it.am_time};
    return `<section class="wk-card ${am?'wk-am':'wk-pm'}"><div class="wk-shift">${am?'오전반':'오후반'}</div>
      <div class="wk-route"><b>${e(it.route)}</b>번 노선</div>
      <div class="wk-line">배차순번 <b>${e(it.seq)}</b></div>
      <div class="wk-line">차량 <b>${e(core.carShort(it.car))}</b> <small>${e(it.car)}</small></div>
      <div class="wk-time">${e(core.fmtTime(time)||'시각 미정')} 출발</div>
      ${it.support_route?`<div class="wk-line">지원노선 <b>${e(it.support_route)}</b>${it.support_seq?` · 순번 ${e(it.support_seq)}`:''}</div>`:''}
     </section>
     <div class="wk-partner">같은 차 ${other.label}: ${other.name?`<b>${e(other.name)}</b>${other.t?` · ${e(core.fmtTime(other.t))} 출발`:''}`:'배정 없음'}</div>
     <button class="wk-more" data-more="${k}">${e(it.route)}번 노선 전체 보기 ▾</button>
     <div class="wk-routetbl hidden" id="wkr${k}">${routeTable(it)}</div>`;}).join('');
   $('#page').innerHTML=`<div class="wk-wrap"><div class="wk-tabs">${dates.map((d,i)=>`<button class="wk-tab ${i===sel?'on':''}" data-i="${i}">${tabLabel(d,i)}</button>`).join('')}</div><div class="wk-date">${e(L.long)}</div>${body}</div>`;
   document.querySelectorAll('.wk-tab').forEach(b=>b.onclick=()=>{sel=Number(b.dataset.i);draw();});
   document.querySelectorAll('[data-more]').forEach(b=>b.onclick=()=>{const t=$('#wkr'+b.dataset.more);t.classList.toggle('hidden');b.textContent=b.textContent.replace(/[▾▴]$/,t.classList.contains('hidden')?'▾':'▴');});
  }
  function routeTable(it){
   const mine=n=>n&&n===res.name;
   const cell=(n,t)=>n?`${e(n)}<br><small>${e(core.fmtTime(t))}</small>`:'<span class="muted">-</span>';
   return `<table class="wk-table"><thead><tr><th>순번</th><th>차량</th><th>오전반</th><th>오후반</th></tr></thead><tbody>${it.route_rows.map(r=>`<tr><td>${e(r.seq)}</td><td>${e(core.carShort(r.car))}</td><td class="${mine(r.am_name)?'me':''}">${cell(r.am_name,r.am_time)}</td><td class="${mine(r.pm_name)?'me':''}">${cell(r.pm_name,r.pm_time)}</td></tr>`).join('')}</tbody></table>`;
  }
  draw();
 }

 /* ----- admin: 업로드 + 조회 ----- */
 function adminPage(){
  const my=epoch;let merged=[],readErrors=[],users=[],existing=new Map(),picked=[],busy=false,again=false;
  $('#page').innerHTML=`<div class="card"><h3>① 배차 파일 올리기</h3>
   <p><b>배차일지 엑셀</b> 1개만, <b>CSV와 XLS</b> 2개만, 또는 3개를 함께 올릴 수 있습니다. 같은 날짜가 두 자료에 모두 있으면 내용을 서로 비교해 다르면 오류로 알려 줍니다. 3~4일치를 한꺼번에 올려도 됩니다. CSV와 XLS는 <b>엑셀에서 열어 저장하지 말고 내려받은 원본 그대로</b> 올리세요(노선 73-1 등이 날짜로 바뀝니다).</p>
   <label class="dp-drop" id="dpDrop" tabindex="0"><b>파일을 여기에 끌어다 놓으세요</b><span>또는 눌러서 선택 · 파일을 놓으면 바로 검사합니다. 저장은 아래 버튼을 눌러야 합니다.</span><input type="file" id="dpFiles" multiple accept=".csv,.xls,.xlsx" hidden></label>
   <div id="dpList"></div>
   <div class="toolbar"><button id="dpScan" class="btn secondary">다시 검사</button><button id="dpClear" class="btn secondary">목록 비우기</button><button id="dpSave" class="btn primary" disabled>체크한 날짜 저장</button></div>
   <div id="dpPreview"></div></div>
   <div class="card"><h3>② 날짜별 배차일지</h3><div class="toolbar"><label>날짜<select id="dpDate"></select></label><label>검색<input id="dpSearch" placeholder="기사 이름·노선·차량"></label></div><div id="dpSummary"></div><div class="table-wrap" id="dpTable"></div><div id="dpOff"></div></div>`;
  async function loadDays(){
   const days=await api('dp_days');if(my!==epoch)return;
   existing=new Map(days.map(d=>[d.date,d]));
   /* 처음 열면 항상 오늘(한국 날짜). 오늘 배차일지가 없으면 '미등록'으로 보여 준다. 저장 뒤 다시 불러올 때는 보던 날짜를 유지한다. */
   const prev=$('#dpDate').value,tod=core.seoulDate?core.seoulDate(0):new Date(Date.now()+9*36e5).toISOString().slice(0,10);
   const opts=days.map(d=>({v:d.date,t:`${core.dateLabel(d.date).long} · ${d.rows}줄`}));
   if(!days.some(d=>d.date===tod)){opts.push({v:tod,t:`${core.dateLabel(tod).long} · 미등록`});opts.sort((a,b)=>a.v<b.v?1:-1);}
   $('#dpDate').innerHTML=opts.map(o=>`<option value="${o.v}">${o.t}</option>`).join('');
   $('#dpDate').value=(prev&&opts.some(o=>o.v===prev))?prev:tod;
   if(days.length)await loadDay();else{$('#dpTable').innerHTML='<p>등록된 배차가 없습니다.</p>';$('#dpSummary').textContent='';$('#dpOff').innerHTML='';}
  }
  let dayRows=[],off=[];
  async function loadDay(){
   const d=$('#dpDate').value;if(!d)return;
   const r=await api('dp_day',{date:d});dayRows=r.rows||[];off=r.off||[];fileOff=null;noExtra=false;drawDay();
   try{const x=await api('dx_day',{date:d});if(x&&x.registered){let ch=false;if(x.extras&&Array.isArray(x.off_file)&&x.off_file.length){fileOff={file:x.off_file,app:Array.isArray(x.off_app)?x.off_app:off};ch=true;}else if(!x.extras){noExtra=true;ch=true;}if(ch&&$('#dpDate').value===d)drawDay();}}catch(_){}
  }
  let fileOff=null,noExtra=false;
  const chgOf=r=>{if(!r.orig_set)return{am:false,pm:false};return{am:(r.am_name||'')!==(r.am_orig||''),pm:(r.pm_name||'')!==(r.pm_orig||'')};};
  const nameCell=(nm,changed,orig)=>`<td${changed?' class="dpChgCell"':''}>${e(nm||'')}${changed?` <span class="dpChgBadge" title="원래 배차: ${e(orig||'없음')}">변경</span><span class="dpChgOrig">원래 ${e(orig||'없음')}</span>`:''}</td>`;
  function drawDay(){
   const q=core.nfc($('#dpSearch').value).toLowerCase();
   const list=dayRows.filter(r=>!q||[r.route,r.car,r.am_name,r.pm_name].some(x=>String(x||'').toLowerCase().includes(q)));
   const am=new Set(dayRows.map(r=>r.am_name).filter(Boolean)).size,pm=new Set(dayRows.map(r=>r.pm_name).filter(Boolean)).size;
   const changes=[];dayRows.forEach(r=>{const c=chgOf(r),when=r.edited_at?new Date(r.edited_at).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
    if(c.am)changes.push(`<li>${e(r.route)}번 ${e(r.seq)}순번 · 오전 <b>${e(r.am_orig||'없음')}</b> → <b>${e(r.am_name||'없음')}</b> <span class="muted">(${e(when)} ${e(r.edited_by||'')})</span></li>`);
    if(c.pm)changes.push(`<li>${e(r.route)}번 ${e(r.seq)}순번 · 오후 <b>${e(r.pm_orig||'없음')}</b> → <b>${e(r.pm_name||'없음')}</b> <span class="muted">(${e(when)} ${e(r.edited_by||'')})</span></li>`);});
   $('#dpSummary').innerHTML=`${noExtra?'<div class="notice warn">이 날짜는 특이사항·셀 색상·엑셀 휴무자 자료가 저장되어 있지 않습니다. 배차일지 엑셀을 다시 올리면 저장됩니다. (기사 화면의 전체 배차표에는 특이사항과 색이 비어 보입니다.)</div>':''}<p>운행 ${dayRows.length}줄 · 오전반 <b>${am}</b>명 · 오후반 <b>${pm}</b>명 · 휴무자 <b>${off.length}</b>명</p>${changes.length?`<div class="dpChgBox"><b>이 날짜 배차 변경 ${changes.length}건</b> (업로드 원본 대비)<ul>${changes.join('')}</ul></div>`:'<p class="small muted">이 날짜 배차 변경 없음 (업로드 원본 그대로)</p>'}`;
   $('#dpTable').innerHTML=`<table><thead><tr><th>연번</th><th>차량</th><th>노선</th><th>순번</th><th>오전반</th><th>출발</th><th>오후반</th><th>출발</th><th></th></tr></thead><tbody>${list.map((r,i)=>`<tr${(chgOf(r).am||chgOf(r).pm)?' class="dpChgRow"':''}><td>${i+1}</td><td>${e(core.carShort(r.car))}</td><td>${e(r.route)}</td><td>${e(r.seq)}</td>${nameCell(r.am_name,chgOf(r).am,r.am_orig)}<td>${e(core.fmtTime(r.am_time))}</td>${nameCell(r.pm_name,chgOf(r).pm,r.pm_orig)}<td>${e(core.fmtTime(r.pm_time))}</td><td><button class="btn secondary" data-rowedit="${dayRows.indexOf(r)}">기사 변경</button></td></tr>`).join('')||'<tr><td colspan="9">조건에 맞는 줄이 없습니다.</td></tr>'}</tbody></table>`;
   document.querySelectorAll('[data-rowedit]').forEach(b=>b.onclick=run(()=>editRow(dayRows[Number(b.dataset.rowedit)])));
   if(fileOff){
    const F=fileOff.file,A=fileOff.app,fs=new Set(F.map(x=>core.nfc(x))),as=new Set(A.map(x=>core.nfc(x)));
    const onlyF=F.filter(x=>!as.has(core.nfc(x))),onlyA=A.filter(x=>!fs.has(core.nfc(x)));
    $('#dpOff').innerHTML=`<h4>휴무자 (엑셀 기준 ${F.length}명)</h4><p>${F.map(e).join(', ')}</p>${onlyF.length||onlyA.length?`<div class="dpChgBox"><b>앱 기준 휴무자(${A.length}명)와 다릅니다</b><ul>${onlyF.length?`<li>엑셀에만 휴무 (앱에서는 근무로 계산): <b>${onlyF.map(e).join(', ')}</b></li>`:''}${onlyA.length?`<li>앱 기준에만 휴무 (엑셀 휴무자 명단에 없음): <b>${onlyA.map(e).join(', ')}</b></li>`:''}</ul></div>`:'<p class="small muted">앱 기준 휴무자와 일치합니다.</p>'}<p class="small muted">엑셀 명단은 업로드한 배차일지의 휴무자 칸입니다. 앱 기준은 앱에 등록된 접속 허용 기사 중 이날 배차에 이름이 없는 사람입니다.</p>`;
    return;
   }
   $('#dpOff').innerHTML=`<h4>휴무자 (${off.length}명)</h4><p>${off.map(e).join(', ')||'없음'}</p><p class="small muted">휴무자는 앱에 등록된 접속 허용 기사 중 이날 배차에 이름이 없는 사람입니다. 휴직·신규 입사 여부는 구분하지 않습니다.</p>`;
  }
  async function editRow(r){
   if(!r)return;
   if(!users.length){try{users=await api('users');}catch{users=[];}}
   const names=[...new Set(users.filter(u=>u.active!==false).map(u=>core.nfc(u.etas_name||u.display_name)))].sort();
   const date=$('#dpDate').value;
   ctx.openModal(`<h3>배차 기사 변경</h3><p>${e(core.dateLabel(date).long)} · ${e(r.route)}번 노선 ${e(r.seq)}번 · 차량 ${e(core.carShort(r.car))}</p>
    <label>오전반 기사<input id="rsAm" list="rsNames" value="${e(r.am_name||'')}" autocomplete="off"></label>
    <label>오후반 기사<input id="rsPm" list="rsNames" value="${e(r.pm_name||'')}" autocomplete="off"></label>
    <datalist id="rsNames">${names.map(n=>`<option value="${e(n)}">`).join('')}</datalist>
    <p class="small muted">노선·순번·차량·출발시간은 바뀌지 않습니다. 비워 두면 그 반은 배정 없음이 됩니다. 이 날짜 파일을 다시 올리면 수정 내용은 파일 내용으로 덮어써집니다.</p>
    <button id="rsSave" class="btn primary">저장</button>`);
   $('#rsSave').onclick=run(async()=>{
    const am=core.nfc($('#rsAm').value).trim(),pm=core.nfc($('#rsPm').value).trim();
    if(am===(r.am_name||'')&&pm===(r.pm_name||'')){ctx.closeModal();return;}
    const warn=[];
    for(const [label,nm,key,old] of [['오전반',am,'am_name',r.am_name||''],['오후반',pm,'pm_name',r.pm_name||'']]){
     if(!nm||nm===old)continue;
     if(!names.includes(nm))warn.push(`'${nm}'은(는) 앱에 등록된 기사 이름이 아닙니다.`);
     const dup=dayRows.find(x=>x!==r&&x[key]===nm);
     if(dup)warn.push(`'${nm}'은(는) 이미 ${dup.route}번 노선 ${dup.seq}번의 ${label}에 배정되어 있습니다.`);
    }
    if(warn.length&&!confirm(warn.join('\n')+'\n\n그래도 저장할까요?'))return;
    const res=await api('dp_row_set',{date,route:r.route,seq:r.seq,am_name:am,pm_name:pm});
    ctx.closeModal();ctx.toast(res.changed===false?'변경 사항이 없습니다.':'기사 변경을 저장했습니다.');await loadDay();
   });
  }
  $('#dpDate').onchange=run(loadDay);$('#dpSearch').oninput=drawDay;

  function drawPreview(){
   if(!merged.length&&!readErrors.length){$('#dpPreview').innerHTML='';$('#dpSave').disabled=true;return;}
   const nameList=users.map(u=>u.etas_name||u.display_name);
   $('#dpPreview').innerHTML=`${readErrors.length?`<div class="notice warn"><b>읽지 못한 파일/줄 (${readErrors.length})</b><br>${readErrors.slice(0,30).map(e).join('<br>')}${readErrors.length>30?'<br>…':''}</div>`:''}
   <div class="table-wrap"><table><thead><tr><th>저장</th><th>날짜</th><th>사용한 자료</th><th>줄</th><th>오류</th><th>경고</th><th>앱에 없는 이름</th><th>비고</th></tr></thead><tbody>${merged.map((d,i)=>{
    const um=d.unmatchedCheck(nameList);const bad=d.errors.length>0;
    return `<tr><td><input type="checkbox" class="dpPick" data-i="${i}" ${bad?'disabled':'checked'}></td><td>${e(core.dateLabel(d.date).long)}</td><td>${e(d.src)}</td><td>${d.rows.length}</td><td class="${bad?'bad':''}">${d.errors.length}</td><td>${d.warnings.length}</td><td>${um.length}</td><td>${bad?'오류가 있어 저장 불가':existing.has(d.date)?'<b>이미 등록됨 — 덮어씁니다</b>'+(d.src==='배차일지'?'<br><small>지원노선은 이 파일에 없어 비워집니다</small>':''):'새로 저장'}</td></tr>
    ${d.errors.length||d.warnings.length||um.length?`<tr><td></td><td colspan="7"><details ${bad?'open':''}><summary>자세히 보기</summary>${d.errors.length?`<p class="bad"><b>오류</b><br>${d.errors.slice(0,40).map(e).join('<br>')}${d.errors.length>40?'<br>…':''}</p>`:''}${d.warnings.length?`<p><b>경고</b><br>${d.warnings.map(e).join('<br>')}</p>`:''}${um.length?`<p><b>앱 기사 계정과 이름이 맞지 않는 사람 (${um.length}명, 저장은 가능)</b><br>${um.map(e).join(', ')}</p>`:''}</details></td></tr>`:''}`;}).join('')}</tbody></table></div>`;
   const upd=()=>{$('#dpSave').disabled=!document.querySelector('.dpPick:checked');};
   document.querySelectorAll('.dpPick').forEach(x=>x.onchange=upd);upd();
  }
  const fileKey=f=>`${f.name}|${f.size}|${f.lastModified}`;
  const kb=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
  function drawList(){
   $('#dpList').innerHTML=picked.length?`<div class="dp-files">${picked.map((p,i)=>`<div class="dp-file"><span class="dp-kind ${p.kind==='배차일지'?'kd':p.kind==='CSV'||p.kind==='XLS'?'kc':''}">${e(p.kind||'확인 중')}</span><span class="dp-fn">${e(p.file.name)}</span><span class="muted">${e(p.info||'')}</span><span class="muted">${kb(p.file.size)}</span><button type="button" class="btn secondary" data-rm="${i}">지우기</button></div>`).join('')}</div>`:'';
   document.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{picked.splice(Number(b.dataset.rm),1);scan();});
  }
  async function readFile(item,csvRecs,xlsRecs,dayRecs,dayOff){
   const file=item.file,ext=file.name.split('.').pop().toLowerCase();item.kind='';item.info='';
   try{
    const buf=await file.arrayBuffer();let rows;
    if(ext==='csv'){
     let text=new TextDecoder('euc-kr').decode(buf);
     if(!core.detect(core.parseCsv(text)))text=new TextDecoder('utf-8').decode(buf);
     rows=core.parseCsv(text);
    }else{
     if(!window.XLSX)throw Error('엑셀 읽기 도구를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
     const names=XLSX.read(buf,{type:'array',bookSheets:true}).SheetNames||[];
     if(names.includes(core.DAILY_SHEET)){
      // 배차일지 엑셀: 시각을 숫자로 읽어야 하므로 cellDates 없이 다시 읽는다
      const wb=XLSX.read(buf,{type:'array',raw:true});
      const ws=wb.Sheets[core.DAILY_SHEET];
      let fi=null;
      try{const fr=window.XlsxFill?await window.XlsxFill.read(buf,core.DAILY_SHEET):null;const rg=XLSX.utils.decode_range(ws['!ref']||'A1');if(fr)fi={grid:fr.grid,r0:rg.s.r,c0:rg.s.c};}catch{fi=null;}
      const r=core.dailyRecords(XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''}),file.name,fi);
      item.kind='배차일지';readErrors.push(...r.errors);dayRecs.push(...r.records);
      if(r.date&&r.off)dayOff.set(r.date,r.off);
      item.info=r.date&&r.records.length?`${core.dateLabel(r.date).md} · ${r.records.length}줄${r.off?` · 휴무자 ${r.off.length}명`:''}${fi?' · 색상 읽음':''}`:'읽지 못함';
      return;
     }
     const wb=XLSX.read(buf,{type:'array',cellDates:true,raw:true});
     rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:''});
    }
    const kind=core.detect(rows);
    if(!kind){item.kind='알 수 없음';readErrors.push(`${file.name}: 배차일지 엑셀도 배차시간표(CSV)도 승무원표(XLS)도 아닙니다. 첫 줄의 열 이름을 확인하세요.`);return;}
    const r=core.records(kind,rows,file.name);readErrors.push(...r.errors);(kind==='csv'?csvRecs:xlsRecs).push(...r.records);
    item.kind=kind==='csv'?'CSV':'XLS';
    const ds=[...new Set(r.records.map(x=>x.date))].sort();
    item.info=`${ds.map(d=>core.dateLabel(d).md).join(', ')||'-'} · ${r.records.length}줄`;
   }catch(err){item.kind=item.kind||'읽기 실패';readErrors.push(`${file.name}: ${err.message}`);}
  }
  async function scan(){
   if(busy){again=true;return;}
   busy=true;
   try{
    do{
     again=false;merged=[];readErrors=[];
     const csvRecs=[],xlsRecs=[],dayRecs=[],dayOff=new Map();
     drawList();
     for(const it of picked)await readFile(it,csvRecs,xlsRecs,dayRecs,dayOff);
     if(my!==epoch)return;
     if(picked.length){
      if(!dayRecs.length&&(!csvRecs.length||!xlsRecs.length))readErrors.push('CSV(배차시간표)와 XLS(승무원표)를 함께 올려야 합니다. 배차일지 엑셀은 1개만 올려도 됩니다.');
      else merged=core.merge(csvRecs,xlsRecs,dayRecs,dayOff);
      try{users=await api('users');}catch{users=[];}
      try{const days=await api('dp_days');existing=new Map(days.map(d=>[d.date,d]));}catch{}
     }
     if(my!==epoch)return;
     drawList();drawPreview();
    }while(again);
   }catch(x){ctx.toast(x.message,true);}finally{busy=false;}
  }
  function addFiles(list){
   const bad=[];
   for(const f of list){
    if(!/\.(csv|xls|xlsx)$/i.test(f.name)){bad.push(f.name);continue;}
    if(!picked.some(p=>fileKey(p.file)===fileKey(f)))picked.push({file:f,kind:'',info:''});
   }
   if(bad.length)ctx.toast(`CSV·XLS·XLSX 파일만 올릴 수 있습니다: ${bad.join(', ')}`,true);
   scan();
  }
  $('#dpFiles').onchange=ev=>{const l=[...ev.target.files];ev.target.value='';addFiles(l);};
  const dz=$('#dpDrop');
  ['dragenter','dragover'].forEach(t=>dz.addEventListener(t,ev=>{ev.preventDefault();dz.classList.add('over');}));
  ['dragleave','drop'].forEach(t=>dz.addEventListener(t,ev=>{ev.preventDefault();dz.classList.remove('over');}));
  dz.addEventListener('drop',ev=>addFiles([...(ev.dataTransfer?.files||[])]));
  dz.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();$('#dpFiles').click();}});
  // 영역 밖에 놓은 파일을 브라우저가 열어 버리지 않도록 막는다(이 화면에서만)
  if(!window.__dpDropGuard){window.__dpDropGuard=true;const guard=ev=>{if(document.getElementById('dpDrop')&&ev.dataTransfer&&[...(ev.dataTransfer.types||[])].includes('Files'))ev.preventDefault();};window.addEventListener('dragover',guard);window.addEventListener('drop',guard);}
  $('#dpScan').onclick=run(async()=>{if(!picked.length)throw Error('파일을 올려 주세요.');await scan();});
  $('#dpClear').onclick=()=>{picked=[];merged=[];readErrors=[];drawList();drawPreview();};
  $('#dpSave').onclick=run(async()=>{
   const sel=[...document.querySelectorAll('.dpPick:checked')].map(x=>merged[Number(x.dataset.i)]).filter(d=>d&&!d.errors.length);
   if(!sel.length)throw Error('저장할 날짜를 선택하세요.');
   const over=sel.filter(d=>existing.has(d.date));
   const lost=over.filter(d=>(existing.get(d.date)||{}).changed>0);
   if(over.length&&!confirm(`이미 등록된 ${over.map(d=>core.dateLabel(d.date).md).join(', ')} 배차를 새 파일로 덮어씁니다.`+(over.some(d=>d.src==='배차일지')?'\n(배차일지로 저장한 날짜는 지원노선이 비워집니다)':'')+(lost.length?`\n\n⚠ ${lost.map(d=>core.dateLabel(d.date).md+' '+existing.get(d.date).changed+'줄').join(', ')}의 기사 변경 내용과 변경 표시가 사라집니다.`:'')+`\n계속할까요?`))return;
   const source=picked.map(p=>p.file.name).join(', ').slice(0,300);
   let saved=0;
   for(let i=0;i<sel.length;i+=7){
    const part=sel.slice(i,i+7);
    const r=await api('dp_upload',{days:part.map(d=>({date:d.date,source,rows:d.rows}))});saved+=r.saved.length;
   }
   // v2.10 특이사항·색상·휴무자 표 (실패해도 배차 저장은 그대로 유지)
   let exFail=0;
   for(const d of sel){
    if(!d.extras)continue;
    try{await api('dx_save',{date:d.date,rows:d.extras.rows,off:d.extras.off});}catch(x){exFail++;}
   }
   if(exFail)ctx.toast(`배차는 저장했지만 ${exFail}일치의 특이사항·색상·휴무자 정보는 저장하지 못했습니다. 같은 파일을 한 번 더 올려 주세요.`,true);
   ctx.toast(`${saved}일치 배차를 저장했습니다.`);
   merged=[];readErrors=[];picked=[];drawList();drawPreview();await loadDays();
  });
  loadDays().catch(x=>ctx.toast(x.message,true));
 }
 root.Dispatch={render};
})(typeof window!=='undefined'?window:globalThis);
