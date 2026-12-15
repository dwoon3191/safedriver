-- v2.7.0 additive migration: 운행시간표 + 운행 보고 (차량 변경 · 특이사항 · 메모).
-- Adds two NEW tables (op_slots, op_hist) and one NEW function (tr_api). Nothing existing is changed.
-- The tables are reachable only through tr_api (security definer) called by the Netlify gateway.
-- 시간표 자료 자체는 assets/ttdata.js (정적 파일)에 있고, DB에는 기사님이 입력한 내용만 저장합니다.
begin;

create table if not exists public.op_slots(
 service_date date not null,
 route text not null,
 seq int not null,
 slot_min int not null,           -- 출발 시각(분 단위, 초 버림). 시간표 버전이 바뀌어도 같은 키로 유지됩니다.
 car text,                        -- '1234'(변경) / 'default'(기본배차로 복귀) / null(기록 없음)
 tag text,                        -- delay / fault / accident / etc / null(해당없음)
 memo text,
 by_shift text not null,          -- 입력한 기사의 근무조 am / pm
 by_user uuid,
 updated_at timestamptz not null default now(),
 primary key(service_date,route,seq,slot_min)
);
create table if not exists public.op_hist(
 id bigserial primary key,
 service_date date not null,
 route text not null,
 seq int not null,
 slot_min int not null,
 shift text not null,
 user_id uuid,
 kind text not null,              -- car / tag / memo
 val text,
 at timestamptz not null default now()
);
create index if not exists op_hist_day_idx on public.op_hist(service_date,route,seq,at);
alter table public.op_slots enable row level security;
alter table public.op_hist enable row level security;
revoke all on public.op_slots,public.op_hist from public,anon,authenticated;

-- 수정 가능 기한: 근무일 당일부터 다음 날 12:00(한국시간)까지. 미래 날짜는 입력 불가.
create or replace function public._tr_open(dt date) returns boolean language sql stable as $$
 select dt<=(now() at time zone 'Asia/Seoul')::date
    and (now() at time zone 'Asia/Seoul')<((dt+1)::timestamp+interval '12 hours')
$$;
revoke all on function public._tr_open(date) from public,anon,authenticated;

create or replace function public.tr_api(p_token text,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare uid uuid; adm boolean; me text; dt date; d text; days jsonb:='[]'::jsonb; items jsonb; sl jsonb; out jsonb;
 rt text; sq int; sft text; kind text; sm int; v text; r record; ok boolean; cur record;
begin
 uid:=public._session_user_id(p_token);
 if uid is null then raise exception '로그인이 만료되었거나 계정이 비활성 상태입니다.'; end if;
 select role='admin' into adm from public.app_users where id=uid;
 if exists(select 1 from public.app_users where id=uid and must_change_password) then raise exception '먼저 비밀번호를 변경하세요.'; end if;

 if p_action='times' then
  -- 요일 시간표 판정용: 그날 배차의 (노선, 순번, 오전 첫출발, 오후 첫출발)만 돌려준다. 이름·차량은 없다.
  dt:=(p_data->>'date')::date;
  if not exists(select 1 from public.dp_days where service_date=dt) then return jsonb_build_object('registered',false,'rows','[]'::jsonb); end if;
  select coalesce(jsonb_agg(jsonb_build_array(route,seq,
     case when am_time~'^[0-9]{4}$' then substr(am_time,1,2)::int*60+substr(am_time,3,2)::int end,
     case when pm_time~'^[0-9]{4}$' then substr(pm_time,1,2)::int*60+substr(pm_time,3,2)::int end) order by route,seq),'[]'::jsonb)
   into items from public.dp_rows where service_date=dt;
  return jsonb_build_object('registered',true,'rows',items);

 elsif p_action='duty' then
  select normalize(coalesce(nullif(trim(p.etas_name),''),u.display_name),NFC) into me
   from public.app_users u left join public.mr_profiles p on p.user_id=u.id where u.id=uid;
  if me is null then raise exception '기사 정보를 찾을 수 없습니다.'; end if;
  if jsonb_typeof(p_data->'dates')<>'array' or jsonb_array_length(p_data->'dates') not between 1 and 3 then
   raise exception '날짜는 1~3개만 조회할 수 있습니다.'; end if;
  for d in select jsonb_array_elements_text(p_data->'dates') loop
   dt:=d::date;
   if not exists(select 1 from public.dp_days where service_date=dt) then
    days:=days||jsonb_build_object('date',dt,'status','unregistered'); continue; end if;
   select coalesce(jsonb_agg(x order by sh,route,seq),'[]'::jsonb) into items from (
    select s.sh,w.route,w.seq,jsonb_build_object('shift',s.sh,'route',w.route,'seq',w.seq,'car',w.car,
      'am_name',w.am_name,'am_time',w.am_time,'pm_name',w.pm_name,'pm_time',w.pm_time,
      'support_route',w.support_route,'support_seq',w.support_seq,'open',public._tr_open(dt),
      'slots',(select coalesce(jsonb_agg(jsonb_build_object('m',o.slot_min,'car',o.car,'tag',o.tag,'memo',o.memo,'shift',o.by_shift,'at',o.updated_at) order by o.slot_min),'[]'::jsonb)
               from public.op_slots o where o.service_date=dt and o.route=w.route and o.seq=w.seq)) as x
    from public.dp_rows w
    cross join lateral (select 'am' as sh where w.am_name=me union all select 'pm' where w.pm_name=me) s
    where w.service_date=dt
   ) q;
   days:=days||jsonb_build_object('date',dt,'status',case when jsonb_array_length(items)>0 then 'work' else 'off' end,'items',items);
  end loop;
  return jsonb_build_object('name',me,'days',days);

 elsif p_action='set' then
  if adm then raise exception '관리자는 운행 보고를 입력할 수 없습니다.'; end if;
  select normalize(coalesce(nullif(trim(p.etas_name),''),u.display_name),NFC) into me
   from public.app_users u left join public.mr_profiles p on p.user_id=u.id where u.id=uid;
  dt:=(p_data->>'date')::date; rt:=p_data->>'route'; sq:=(p_data->>'seq')::int; sft:=p_data->>'shift';
  kind:=p_data->>'kind'; sm:=(p_data->>'slot_min')::int;
  if sft not in ('am','pm') or kind not in ('car','tag','memo') then raise exception '잘못된 요청입니다.'; end if;
  if sm is null or sm<0 or sm>2200 then raise exception '시각 값이 올바르지 않습니다.'; end if;
  if not exists(select 1 from public.dp_rows w where w.service_date=dt and w.route=rt and w.seq=sq
      and ((sft='am' and w.am_name=me) or (sft='pm' and w.pm_name=me))) then
   raise exception '내 근무가 아니어서 수정할 수 없습니다.'; end if;
  if not public._tr_open(dt) then raise exception '수정 기한(다음 날 12:00)이 지났습니다.'; end if;
  if kind='car' then
   v:=p_data->>'car';
   if v is null or (v<>'default' and v!~'^[0-9]{4}$') then raise exception '차량번호는 숫자 4자리입니다.'; end if;
  elsif kind='tag' then
   v:=coalesce(p_data->>'tag','');
   if v not in ('','delay','fault','accident','etc') then raise exception '특이사항 항목이 올바르지 않습니다.'; end if;
  else
   v:=left(coalesce(p_data->>'memo',''),300);
  end if;
  insert into public.op_slots(service_date,route,seq,slot_min,car,tag,memo,by_shift,by_user,updated_at)
   values(dt,rt,sq,sm,case when kind='car' then v end,case when kind='tag' and v<>'' then v end,case when kind='memo' and btrim(v)<>'' then v end,sft,uid,now())
  on conflict (service_date,route,seq,slot_min) do update set
   car=case when kind='car' then v else public.op_slots.car end,
   tag=case when kind='tag' then nullif(v,'') else public.op_slots.tag end,
   memo=case when kind='memo' then nullif(btrim(v),'') else public.op_slots.memo end,
   by_shift=sft,by_user=uid,updated_at=now();
  delete from public.op_slots where service_date=dt and route=rt and seq=sq and slot_min=sm and car is null and tag is null and memo is null;
  insert into public.op_hist(service_date,route,seq,slot_min,shift,user_id,kind,val) values(dt,rt,sq,sm,sft,uid,kind,left(v,300));
  select o.slot_min as m,o.car,o.tag,o.memo into cur from public.op_slots o where o.service_date=dt and o.route=rt and o.seq=sq and o.slot_min=sm;
  return jsonb_build_object('ok',true,'at',now(),'rec',jsonb_build_object('m',sm,'car',cur.car,'tag',cur.tag,'memo',cur.memo));

 elsif p_action='admin_day' then
  if not adm then raise exception '관리자 권한 필요'; end if;
  dt:=(p_data->>'date')::date;
  select coalesce(jsonb_agg(jsonb_build_object('route',route,'seq',seq,'m',slot_min,'car',car,'tag',tag,'memo',memo,'shift',by_shift,'at',updated_at) order by route,seq,slot_min),'[]'::jsonb)
   into items from public.op_slots where service_date=dt;
  return jsonb_build_object('slots',items,'hist_count',(select count(*) from public.op_hist where service_date=dt));

 elsif p_action='admin_hist' then
  if not adm then raise exception '관리자 권한 필요'; end if;
  dt:=(p_data->>'date')::date; rt:=p_data->>'route'; sq:=(p_data->>'seq')::int;
  select coalesce(jsonb_agg(jsonb_build_object('at',h.at,'m',h.slot_min,'shift',h.shift,'kind',h.kind,'val',h.val,'by',u.display_name) order by h.at desc),'[]'::jsonb)
   into items from (select * from public.op_hist where service_date=dt and route=rt and seq=sq order by at desc limit 200) h
   left join public.app_users u on u.id=h.user_id;
  return jsonb_build_object('hist',items);

 else raise exception '지원하지 않는 작업';
 end if;
end $$;
revoke all on function public.tr_api(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.tr_api(text,text,jsonb) to service_role;
commit;

notify pgrst, 'reload schema';
