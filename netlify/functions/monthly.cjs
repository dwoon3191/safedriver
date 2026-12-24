const {createHash,randomUUID}=require('node:crypto');
const ALLOWED=new Set(['list','users','user_save','user_delete','prepare','verify','publish','unpublish','ack','opened','messages','message_add','upload','download','link_all','link_one','open_ack','dp_upload','dp_days','dp_day','dp_mine','download_bytes','message_delete','dp_row_set','sign','sign_status','sign_sheet','report_delete','thread_list','thread_read','home','notice_list','notice_save','notice_delete','feedback_seen','tr_times','tr_duty','tr_set','tr_admin_day','tr_admin_hist','bc_targets','bc_send','bc_list','bc_delete','nw_counts','nw_tt_seen','n2_tt_open','ud_open','ud_list','wd_month','te_me','mx_elig','mx_all','mx_confirm_max','lf_list','mg_open','mg_submit','mg_surveys','mg_defaults','mg_save','mg_list','mg_detail','mg_add','mg_confirm','mg_confirm_latest','mg_export','dx_save','dx_day','la_locked','la_unlock','la_admins','la_admin_create','la_admin_update','la_admin_set_password','nc_news_home','nc_news_list','nc_news_save','nc_news_delete','nc_ct_get','nc_ct_save']);
const V2=new Set(['link_all','link_one','open_ack','message_delete']);
const V3=new Set(['sign','sign_status','sign_sheet','thread_list','thread_read']);
const V4=new Set(['home','notice_list','notice_save','notice_delete','feedback_seen']);
const TR=new Set(['tr_times','tr_duty','tr_set','tr_admin_day','tr_admin_hist']);
const BC=new Set(['bc_targets','bc_send','bc_list','bc_delete']);
const NW=new Set(['nw_counts','nw_tt_seen']);
const N2=new Set(['n2_tt_open']);
const MG=new Set(['mg_open','mg_submit','mg_surveys','mg_defaults','mg_save','mg_list','mg_detail','mg_add','mg_confirm','mg_confirm_latest','mg_export']);
const DX=new Set(['dx_save','dx_day']);
const LA=new Set(['la_locked','la_unlock','la_admins','la_admin_create','la_admin_update','la_admin_set_password']);
const NC=new Set(['nc_news_home','nc_news_list','nc_news_save','nc_news_delete','nc_ct_get','nc_ct_save']);
const UD=new Set(['ud_open','ud_list']);
const WD=new Set(['wd_month']);
const TE=new Set(['te_me']);
const MX=new Set(['mx_elig','mx_all','mx_confirm_max']);
const LF=new Set(['lf_list']);
const DP=new Set(['dp_upload','dp_days','dp_day','dp_mine','dp_row_set']);
const BUCKET='driver-monthly-private';
exports.handler=async event=>{
 const reply=(statusCode,body)=>({statusCode,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify(body)});
 if(event.httpMethod!=='POST')return reply(405,{error:'POST required'});
 try{
  const base=process.env.SUPABASE_URL?.replace(/\/$/,''); const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!key)return reply(503,{error:'Netlify 서버 환경변수 설정이 필요합니다. 설명서를 확인하세요.'});
  const {token,action,data={}}=JSON.parse(event.body||'{}');
  if(typeof token!=='string'||!token||!ALLOWED.has(action))return reply(400,{error:'잘못된 요청'});
  async function request(path,body,method='POST',headers={}){
   const res=await fetch(base+path,{method,headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json',...headers},body:Buffer.isBuffer(body)?body:JSON.stringify(body)});
   const txt=await res.text(); let val;try{val=JSON.parse(txt);}catch{val={message:txt};}
   if(!res.ok)throw new Error(val.message||val.error||`HTTP ${res.status}`);return val;
  }
  const rpc=(a,d)=>request('/rest/v1/rpc/mr_api',{p_token:token,p_action:a,p_data:d});
  const rpc2=(a,d)=>request('/rest/v1/rpc/mr_api2',{p_token:token,p_action:a,p_data:d});
  const rpc3=(a,d)=>request('/rest/v1/rpc/mr_api3',{p_token:token,p_action:a,p_data:d});
  const rpc4=(a,d)=>request('/rest/v1/rpc/mr_api4',{p_token:token,p_action:a,p_data:d});
  const rpcDp=(a,d)=>request('/rest/v1/rpc/dp_api',{p_token:token,p_action:a,p_data:d});
  const rpcTr=(a,d)=>request('/rest/v1/rpc/tr_api',{p_token:token,p_action:a,p_data:d});
  const rpcBc=(a,d)=>request('/rest/v1/rpc/bc_api',{p_token:token,p_action:a,p_data:d});
  const rpcNw=(a,d)=>request('/rest/v1/rpc/nw_api',{p_token:token,p_action:a,p_data:d});
  const rpcMg=(a,d)=>request('/rest/v1/rpc/mg_api',{p_token:token,p_action:a,p_data:d});
  const rpcN2=(a,d)=>request('/rest/v1/rpc/nw2_api',{p_token:token,p_action:a,p_data:d});
  const rpcDx=(a,d)=>request('/rest/v1/rpc/dx_api',{p_token:token,p_action:a,p_data:d});
  const rpcLa=(a,d)=>request('/rest/v1/rpc/la_api',{p_token:token,p_action:a,p_data:d});
  const rpcMx=(a,d)=>request('/rest/v1/rpc/mx_api',{p_token:token,p_action:a,p_data:d});
  const rpcLf=(a,d)=>request('/rest/v1/rpc/lf_api',{p_token:token,p_action:a,p_data:d});
  const rpcTe=(a,d)=>request('/rest/v1/rpc/te_api',{p_token:token,p_action:a,p_data:d});
  const rpcNc=(a,d)=>request('/rest/v1/rpc/nc_api',{p_token:token,p_action:a,p_data:d});
  const rpcUd=(a,d)=>request('/rest/v1/rpc/ud_api',{p_token:token,p_action:a,p_data:d});
  const rpcWd=(a,d)=>request('/rest/v1/rpc/wd_api',{p_token:token,p_action:a,p_data:d});
  if(V2.has(action))return reply(200,await rpc2(action,data));
  if(V3.has(action))return reply(200,await rpc3(action,data));
  if(V4.has(action))return reply(200,await rpc4(action,data));
  if(TR.has(action))return reply(200,await rpcTr(action.slice(3),data));
  if(BC.has(action))return reply(200,await rpcBc(action.slice(3),data));
  if(NW.has(action))return reply(200,await rpcNw(action.slice(3),data));
  if(MG.has(action))return reply(200,await rpcMg(action.slice(3),data));
  if(N2.has(action))return reply(200,await rpcN2(action.slice(3),data));
  if(DX.has(action))return reply(200,await rpcDx(action.slice(3),data));
  if(LA.has(action))return reply(200,await rpcLa(action.slice(3),data));
  if(MX.has(action))return reply(200,await rpcMx(action.slice(3),data));
  if(LF.has(action))return reply(200,await rpcLf(action.slice(3),data));
  if(TE.has(action))return reply(200,await rpcTe(action.slice(3),data));
  if(NC.has(action))return reply(200,await rpcNc(action.slice(3),data));
  if(UD.has(action))return reply(200,await rpcUd(action.slice(3),data));
  if(WD.has(action))return reply(200,await rpcWd(action.slice(3),data));
  if(action==='report_delete'){
   // DB row first (admin check + audit happen there), then the stored files of every revision of that report.
   const r=await rpc3('report_delete',{id:data.id});
   let left=0;
   try{
    const found=new Set(r.paths||[]);
    const list=await request(`/storage/v1/object/list/${BUCKET}`,{prefix:`${r.user_id}/${r.id}`,limit:100,offset:0});
    for(const o of Array.isArray(list)?list:[])if(o?.name)found.add(`${r.user_id}/${r.id}/${o.name}`);
    const paths=[...found].filter(x=>typeof x==='string'&&x.startsWith(r.user_id+'/'));
    if(paths.length)await request(`/storage/v1/object/${BUCKET}`,{prefixes:paths},'DELETE');
   }catch(err){left=1;}
   return reply(200,{ok:true,file_cleanup_failed:!!left});
  }
  if(DP.has(action))return reply(200,await rpcDp(action.slice(3),data));
  if(action==='download_bytes'){
   // Same permission check as 'download'; the PDF is returned through this same-origin function so the
   // in-app viewer needs no cross-site file access. PDFs only, size capped.
   if(data.kind!=='pdf')throw Error('PDF만 앱에서 볼 수 있습니다.');
   const r=await rpc('file_get',data);if(!r.path)throw Error('등록된 파일이 없습니다.');
   const signed=await request(`/storage/v1/object/sign/${BUCKET}/${r.path}`,{expiresIn:60});
   const url=signed.signedURL||signed.signedUrl;if(!url)throw Error('파일 링크 생성 실패');
   const res=await fetch(base+'/storage/v1'+url);if(!res.ok)throw Error('파일을 불러오지 못했습니다.');
   const buf=Buffer.from(await res.arrayBuffer());
   if(!buf.length||buf.length>4*1024*1024)throw Error('파일 크기가 앱에서 볼 수 있는 범위를 넘습니다.');
   if(buf.subarray(0,5).toString()!=='%PDF-')throw Error('PDF 파일이 아닙니다.');
   return reply(200,{base64:buf.toString('base64')});
  }
  if(action==='upload'){
   const kind=data.kind,ext=String(data.ext||'').toLowerCase();
   if(!((kind==='pdf'&&ext==='pdf')||(kind==='excel'&&['xls','xlsx'].includes(ext))))throw Error('지원 파일: PDF, XLS, XLSX');
   const b=Buffer.from(String(data.base64||''),'base64');
   if(!b.length||b.length>3*1024*1024)throw Error('파일당 최대 3MB입니다. 초과 자료는 별도 확인이 필요합니다.');
   const ok=ext==='pdf'?b.subarray(0,5).toString()==='%PDF-':ext==='xls'?b.subarray(0,8).toString('hex')==='d0cf11e0a1b11ae1':b.subarray(0,4).toString('hex')==='504b0304';
   if(!ok)throw Error('확장자와 파일 형식이 일치하지 않습니다.');
   const r=await rpc('prepare',{user_id:data.user_id,month:data.month});
   const hash=createHash('sha256').update(b).digest('hex');
   if(r[kind+'_hash']===hash)return reply(200,{duplicate:true});
   const path=`${r.user_id}/${r.id}/${randomUUID()}.${ext}`;
   await request(`/storage/v1/object/${BUCKET}/${path}`,b,'POST',{'Content-Type':ext==='pdf'?'application/pdf':ext==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/vnd.ms-excel'});
   try{const result=await rpc('file_commit',{id:r.id,revision:r.revision,kind,ext,path,hash});return reply(200,result);}
   catch(e){await request(`/storage/v1/object/${BUCKET}`,{prefixes:[path]},'DELETE').catch(()=>{});throw e;}
  }
  if(action==='download'){
   if(!['pdf','excel'].includes(data.kind))throw Error('파일 종류 오류');
   const r=await rpc('file_get',data);if(!r.path)throw Error('등록된 파일이 없습니다.');
   const signed=await request(`/storage/v1/object/sign/${BUCKET}/${r.path}`,{expiresIn:60});
   const url=signed.signedURL||signed.signedUrl;if(!url)throw Error('파일 링크 생성 실패');
   return reply(200,{url:base+'/storage/v1'+url});
  }
  return reply(200,await rpc(action,data));
 }catch(e){return reply(400,{error:String(e.message).slice(0,500)});}
};
