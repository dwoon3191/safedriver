-- v2.10.0 전체 배차표용 추가 자료. 추가 전용: 새 표 dp_extra·dp_extra_day, 새 함수 dx_api. 기존 표·함수(dp_api 등)는 바꾸지 않는다.
-- 배차일지 엑셀의 특이사항 열(마·진·창…), 셀 배경색(변경·주의 표시), 파일 휴무자 목록을 날짜별로 보관한다.
-- 관리자가 배차를 올린 뒤 dx_save로 저장하고, 기사·관리자는 dx_day로 읽는다. 모든 함수는 service_role(넷리파이 서버)만 실행할 수 있다.
-- dp_upload가 배차를 다시 올리면 dp_days.uploaded_at이 갱신된다. 그보다 오래된 추가 자료는 읽을 때 무시한다(예전 줄과 어긋나는 것을 막기 위해).
begin;

create table if not exists public.dp_extra(
 service_date date not null references public.dp_days(service_date) on delete cascade,
 route text not null,
 seq int not null,
 note text,
 fills text[] not null default '{}',
 primary key(service_date,route,seq)
);
create table if not exists public.dp_extra_day(
 service_date date primary key references public.dp_days(service_date) on delete cascade,
 off jsonb,
 saved_by uuid,
 saved_at timestamptz not null default now()
);
alter table public.dp_extra enable row level security;
alter table public.dp_extra_day enable row level security;
revoke all on public.dp_extra,public.dp_extra_day from public,anon,authenticated;

create or replace function public.dx_api(p_token text,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare uid uuid; adm boolean; dt date; me text; upl timestamptz; ok boolean; items jsonb; offf jsonb; offa jsonb; n int;
begin
 uid:=public._session_user_id(p_token);
 if uid is null then raise exception '로그인이 만료되었거나 계정이 비활성 상태입니다.'; end if;
 select role='admin' into adm from public.app_users where id=uid;
 if exists(select 1 from public.app_users where id=uid and must_change_password) then raise exception '먼저 비밀번호를 변경하세요.'; end if;

 if p_action='save' then
  if not adm then raise exception '관리자 권한 필요'; end if;
  dt:=(p_data->>'date')::date;
  if not exists(select 1 from public.dp_days where service_date=dt) then raise exception '먼저 이 날짜의 배차를 저장하세요.'; end if;
  if jsonb_typeof(p_data->'rows')<>'array' or jsonb_array_length(p_data->'rows')>400 then raise exception '줄 수는 400 이하여야 합니다.'; end if;
  if p_data->'off' is not null and jsonb_typeof(p_data->'off') not in ('array','null') then raise exception '휴무자 형식이 올바르지 않습니다.'; end if;
  if jsonb_typeof(p_data->'off')='array' and jsonb_array_length(p_data->'off')>600 then raise exception '휴무자는 600명 이하여야 합니다.'; end if;
  if exists(select 1 from jsonb_array_elements(coalesce(case when jsonb_typeof(p_data->'off')='array' then p_data->'off' end,'[]'::jsonb)) x where jsonb_typeof(x)<>'string' or length(x #>> '{}')>30) then
   raise exception '휴무자 이름 형식이 올바르지 않습니다.'; end if;
  if exists(
   select 1 from jsonb_to_recordset(p_data->'rows') as x(route text,seq int,note text,fills jsonb)
   where coalesce(trim(route),'')='' or length(route)>12 or seq is null or seq<1 or seq>999
      or length(coalesce(note,''))>20
      or (fills is not null and (jsonb_typeof(fills)<>'array' or jsonb_array_length(fills)>12))
  ) or exists(
   select 1 from jsonb_to_recordset(p_data->'rows') as x(route text,seq int,note text,fills jsonb),
        lateral jsonb_array_elements_text(case when jsonb_typeof(x.fills)='array' then x.fills else '[]'::jsonb end) f(v)
   where v<>'' and v!~'^[0-9A-Fa-f]{6}$'
  ) then raise exception '특이사항·색상 자료에 형식이 올바르지 않은 줄이 있습니다.'; end if;
  delete from public.dp_extra where service_date=dt;
  insert into public.dp_extra(service_date,route,seq,note,fills)
   select dt,trim(x.route),x.seq,nullif(trim(x.note),''),
     coalesce((select array_agg(upper(v) order by o) from jsonb_array_elements_text(case when jsonb_typeof(x.fills)='array' then x.fills else '[]'::jsonb end) with ordinality f(v,o)),'{}')
   from jsonb_to_recordset(p_data->'rows') as x(route text,seq int,note text,fills jsonb)
   on conflict (service_date,route,seq) do nothing;
  insert into public.dp_extra_day(service_date,off,saved_by,saved_at)
   values(dt,case when jsonb_typeof(p_data->'off')='array' then p_data->'off' else null end,uid,now())
   on conflict (service_date) do update set off=excluded.off,saved_by=excluded.saved_by,saved_at=excluded.saved_at;
  perform public._audit(uid,'DX_SAVE','dispatch','extras',jsonb_build_object('date',dt,'rows',jsonb_array_length(p_data->'rows')));
  return jsonb_build_object('ok',true);

 elsif p_action='day' then
  dt:=(p_data->>'date')::date;
  select uploaded_at into upl from public.dp_days where service_date=dt;
  if upl is null then return jsonb_build_object('registered',false); end if;
  select normalize(coalesce(nullif(trim(p.etas_name),''),u.display_name),NFC) into me
   from public.app_users u left join public.mr_profiles p on p.user_id=u.id where u.id=uid;
  select exists(select 1 from public.dp_extra_day e where e.service_date=dt and e.saved_at>=upl) into ok;
  select coalesce(jsonb_agg(jsonb_build_object('route',w.route,'seq',w.seq,'car',w.car,'am_name',w.am_name,'am_time',w.am_time,'pm_name',w.pm_name,'pm_time',w.pm_time,
     'note',case when ok then x.note end,'fills',case when ok then to_jsonb(coalesce(x.fills,'{}'::text[])) else '[]'::jsonb end) order by w.ord,w.route,w.seq),'[]'::jsonb)
   into items from public.dp_rows w left join public.dp_extra x on x.service_date=w.service_date and x.route=w.route and x.seq=w.seq
   where w.service_date=dt;
  offf:=null;
  if ok then select e.off into offf from public.dp_extra_day e where e.service_date=dt; end if;
  offa:=null;
  if adm then
   select coalesce(jsonb_agg(nm order by nm),'[]'::jsonb) into offa from (
    select normalize(coalesce(nullif(trim(p.etas_name),''),u.display_name),NFC) as nm
    from public.app_users u left join public.mr_profiles p on p.user_id=u.id
    where u.role='driver' and u.active and length(trim(coalesce(nullif(trim(p.etas_name),''),u.display_name,'')))>0
      and not exists(select 1 from public.dp_rows w where w.service_date=dt
         and normalize(coalesce(nullif(trim(p.etas_name),''),u.display_name),NFC) in (coalesce(w.am_name,''),coalesce(w.pm_name,'')))
   ) q;
  end if;
  return jsonb_build_object('registered',true,'me',me,'extras',ok,'rows',items,'off_file',offf,'off_app',offa,'uploaded_at',upl);

 else raise exception '지원하지 않는 작업';
 end if;
end $$;
revoke all on function public.dx_api(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.dx_api(text,text,jsonb) to service_role;
commit;

notify pgrst, 'reload schema';
