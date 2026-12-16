-- v2.7.2 관리자 메뉴 새 소식 숫자. 추가 전용: 새 표 nw_seen, 새 함수 nw_api. 기존 함수·표는 바꾸지 않는다.
begin;

create table if not exists public.nw_seen(
 user_id uuid not null,
 kind text not null,
 seen_at timestamptz not null default now(),
 primary key(user_id,kind)
);
alter table public.nw_seen enable row level security;
revoke all on public.nw_seen from public,anon,authenticated;

create or replace function public.nw_api(p_token text,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare uid uuid; adm boolean; seen timestamptz; fb int; tt int;
begin
 uid:=public._session_user_id(p_token);
 if uid is null then raise exception '로그인이 만료되었거나 계정이 비활성 상태입니다.'; end if;
 select role='admin' into adm from public.app_users where id=uid;
 if not coalesce(adm,false) then raise exception '관리자 권한 필요'; end if;

 if p_action='counts' then
  -- 피드백: 기사가 보낸 글이 있고 관리자가 아직 안 읽은 대화의 수(인원 단위)
  select count(*)::int into fb from (
   select m.user_id from public.mr_messages m left join public.mr_thread_reads t on t.user_id=m.user_id
   where m.author_id=m.user_id and m.created_at>coalesce(t.last_read_at,'-infinity'::timestamptz)
   group by m.user_id) x;
  -- 운행보고: 관리자가 마지막으로 운행보고 현황을 연 뒤 기사가 새로 입력·수정한 기록(슬롯) 수
  select s.seen_at into seen from public.nw_seen s where s.user_id=uid and s.kind='tt';
  select count(*)::int into tt from public.op_slots o where o.updated_at>coalesce(seen,'-infinity'::timestamptz);
  return jsonb_build_object('fb',coalesce(fb,0),'tt',coalesce(tt,0));

 elsif p_action='tt_seen' then
  insert into public.nw_seen(user_id,kind,seen_at) values(uid,'tt',now())
   on conflict(user_id,kind) do update set seen_at=excluded.seen_at;
  return jsonb_build_object('ok',true);

 else raise exception '지원하지 않는 작업';
 end if;
end $$;
revoke all on function public.nw_api(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.nw_api(text,text,jsonb) to service_role;
commit;

notify pgrst, 'reload schema';
