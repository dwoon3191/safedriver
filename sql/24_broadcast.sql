-- v2.7.1 전체 기사 일괄발송 (관리자 전용). 추가 전용: 기존 함수는 변경하지 않는다.
-- 운영 DB에는 2026-12-15 적용·검증 완료 (batch_id 열 1, bc_api 1, anon 실행 false, service_role 실행 true).
begin;

alter table public.mr_messages add column if not exists batch_id uuid;
create index if not exists mr_messages_batch_idx on public.mr_messages(batch_id) where batch_id is not null;

create or replace function public.bc_api(p_token text,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare uid uuid; adm boolean; bid uuid; msg text; ids uuid[]; n int; res jsonb; r record;
begin
 uid:=public._session_user_id(p_token);
 if uid is null then raise exception '로그인이 만료되었거나 계정이 비활성 상태입니다.'; end if;
 select role='admin' into adm from public.app_users where id=uid;
 if not coalesce(adm,false) then raise exception '관리자 권한 필요'; end if;

 if p_action='targets' then
  select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',coalesce(nullif(trim(p.etas_name),''),u.display_name),'login_id',u.login_id,'employment',coalesce(p.employment,'재직'))
         order by coalesce(nullif(trim(p.etas_name),''),u.display_name)),'[]'::jsonb) into res
   from public.app_users u left join public.mr_profiles p on p.user_id=u.id
   where u.role='driver' and u.active;
  return res;

 elsif p_action='send' then
  msg:=trim(coalesce(p_data->>'body',''));
  if length(msg)<1 or length(msg)>1000 then raise exception '내용은 1~1000자로 입력하세요.'; end if;
  bid:=(p_data->>'batch_id')::uuid;
  if bid is null then raise exception '잘못된 요청입니다.'; end if;
  select count(*) into n from public.mr_messages where batch_id=bid;
  if n>0 then return jsonb_build_object('ok',true,'batch_id',bid,'count',n,'duplicate',true); end if;
  select coalesce(array_agg(distinct x::uuid),'{}') into ids from jsonb_array_elements_text(coalesce(p_data->'user_ids','[]'::jsonb)) x;
  if coalesce(array_length(ids,1),0)<1 then raise exception '받는 기사를 선택하세요.'; end if;
  if array_length(ids,1)>500 then raise exception '한 번에 보낼 수 있는 인원을 넘었습니다.'; end if;
  insert into public.mr_messages(user_id,report_id,author_id,body,internal,kind,batch_id)
   select u.id,null,uid,msg,false,'피드백',bid from public.app_users u where u.id=any(ids) and u.role='driver' and u.active;
  get diagnostics n=row_count;
  if n<1 then raise exception '받을 수 있는 기사가 없습니다.'; end if;
  perform public._audit(uid,'MR_BROADCAST','mr_message',bid::text,jsonb_build_object('count',n,'requested',array_length(ids,1),'body',left(msg,200)));
  return jsonb_build_object('ok',true,'batch_id',bid,'count',n,'duplicate',false);

 elsif p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into res from (
   select batch_id,min(created_at) created_at,count(*)::int cnt,max(left(body,120)) body
   from public.mr_messages where batch_id is not null group by batch_id order by min(created_at) desc limit 30) x;
  return res;

 elsif p_action='delete' then
  bid:=(p_data->>'batch_id')::uuid;
  select count(*)::int,max(body) into r from public.mr_messages where batch_id=bid and author_id=uid;
  if coalesce(r.count,0)=0 then raise exception '삭제할 발송 내역이 없습니다.'; end if;
  delete from public.mr_messages where batch_id=bid and author_id=uid;
  perform public._audit(uid,'MR_BROADCAST_DELETE','mr_message',bid::text,jsonb_build_object('count',r.count,'body',left(r.max,200)));
  return jsonb_build_object('ok',true,'count',r.count);

 else raise exception '지원하지 않는 작업';
 end if;
end $$;
revoke all on function public.bc_api(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.bc_api(text,text,jsonb) to service_role;
commit;

notify pgrst, 'reload schema';
