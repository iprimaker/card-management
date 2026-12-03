begin;
create table public.card_system_notices (
 id uuid primary key default gen_random_uuid(), revision integer not null default 1,
 content jsonb not null, status text not null default 'draft' check(status in ('draft','published','stopped','ended')),
 starts_at timestamptz not null default now(), ends_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(ends_at is null or ends_at>starts_at)
);
create table public.card_system_notice_history (
 id bigint generated always as identity primary key, notice_id uuid not null references public.card_system_notices(id),
 actor uuid not null, recorded_at timestamptz not null default now(), snapshot jsonb not null
);
alter table public.card_system_notices enable row level security;
alter table public.card_system_notice_history enable row level security;
revoke all on public.card_system_notices,public.card_system_notice_history from public,anon,authenticated;
create index on public.card_system_notices(status,starts_at);
create function public.card_system_notices_public() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('server_time',now(),'notices',coalesce(jsonb_agg(content || jsonb_build_object('id',id,'revision',revision,'starts',starts_at,'ends',ends_at,'enabled',true) order by (content->>'priority')::int desc,starts_at) filter(where status='published' and starts_at<=now() and (ends_at is null or ends_at>now())),'[]'::jsonb)) from public.card_system_notices;
$$;
create function public.card_system_notices_admin_list() returns jsonb language plpgsql security definer set search_path='' as $$
begin perform public.card_visibility_assert_admin(); return (select coalesce(jsonb_agg(to_jsonb(n) order by updated_at desc),'[]'::jsonb) from public.card_system_notices n); end $$;
create function public.card_system_notices_admin_history(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin perform public.card_visibility_assert_admin(); return (select coalesce(jsonb_agg(to_jsonb(h) order by id desc),'[]'::jsonb) from public.card_system_notice_history h where notice_id=p_id); end $$;
create function public.card_system_notices_admin_save(p_notice jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare n public.card_system_notices; old public.card_system_notices; c jsonb:=p_notice->'content'; ident uuid:=coalesce((p_notice->>'id')::uuid,gen_random_uuid());
begin
 perform public.card_visibility_assert_admin();
 if jsonb_typeof(c) is distinct from 'object' or octet_length(c::text)>16000 or
 (c-array['type','title','message','priority','audience','series','database','min_version','max_version','url','repeat','repeat_hours','supplement'])<>'{}'::jsonb or
 coalesce(c->>'type','') not in ('congestion','outage','recovery','emergency','terms','privacy','feature','bug','important') or
 length(coalesce(c->>'title','')) not between 1 and 150 or length(coalesce(c->>'message','')) not between 1 and 6000 or
 coalesce(c->>'priority','') not in ('0','1','2') or coalesce(c->>'audience','') not in ('all','signed_in','signed_out') or
 coalesce(c->>'repeat','') not in ('once','session','interval','revision') or
 coalesce(c->>'repeat_hours','24') !~ '^[0-9]{1,4}$' or coalesce((c->>'repeat_hours')::int,24) not between 1 and 8760 or
 coalesce(c->>'database','') not in ('','main','A') or
 coalesce(c->>'series','') not in ('','aipri','onegai','encore','primagi','verse-himitsu','verse-onegai','verse-primagi','all') or
 (coalesce(c->>'url','')<>'' and c->>'url' !~ '^https://[^[:space:]]+$') or
 (coalesce(c->>'min_version','')<>'' and c->>'min_version' !~ '^v[0-9]{1,5}r[0-9]{1,5}$') or
 (coalesce(c->>'max_version','')<>'' and c->>'max_version' !~ '^v[0-9]{1,5}r[0-9]{1,5}$') or
 coalesce(p_notice->>'status','') not in ('draft','published','stopped','ended') then raise exception '通知の入力内容を確認してください' using errcode='22023'; end if;
 select * into old from public.card_system_notices where id=ident for update;
 if found and old.revision is distinct from (p_notice->>'revision')::int then raise exception '別の更新があります。再取得してください' using errcode='40001'; end if;
 insert into public.card_system_notices(id,content,status,starts_at,ends_at) values(ident,c,p_notice->>'status',coalesce((p_notice->>'starts_at')::timestamptz,now()),(p_notice->>'ends_at')::timestamptz)
 on conflict(id) do update set content=excluded.content,status=excluded.status,starts_at=excluded.starts_at,ends_at=excluded.ends_at,revision=card_system_notices.revision+1,updated_at=now() returning * into n;
 insert into public.card_system_notice_history(notice_id,actor,snapshot) values(n.id,auth.uid(),to_jsonb(n));
 return to_jsonb(n);
end $$;
revoke all on function public.card_system_notices_public(),public.card_system_notices_admin_list(),public.card_system_notices_admin_history(uuid),public.card_system_notices_admin_save(jsonb) from public,anon,authenticated;
grant execute on function public.card_system_notices_public() to anon,authenticated;
grant execute on function public.card_system_notices_admin_list(),public.card_system_notices_admin_history(uuid),public.card_system_notices_admin_save(jsonb) to authenticated;
commit;
