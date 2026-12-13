-- Additive only: existing display/list-text preferences and RPCs are untouched.
create table public.card_album_extra_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 settings jsonb not null default '{}'::jsonb check(jsonb_typeof(settings)='object' and octet_length(settings::text)<=8192),
 updated_at timestamptz not null default now()
);
create table public.card_album_filter_presets (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 slot smallint not null check(slot between 1 and 10),
 scope text not null check(length(scope) between 1 and 120),
 name text not null check(name=btrim(name) and length(name) between 1 and 24),
 conditions jsonb not null check(jsonb_typeof(conditions)='object' and octet_length(conditions::text)<=16384),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(user_id,slot),unique(user_id,scope,name)
);
alter table public.card_album_extra_preferences enable row level security;
alter table public.card_album_filter_presets enable row level security;
create policy own_extra on public.card_album_extra_preferences for all to authenticated
 using(user_id=(select auth.uid()) and (select public.card_album_available()) is true)
 with check(user_id=(select auth.uid()) and (select public.card_album_available()) is true);
create policy own_presets on public.card_album_filter_presets for all to authenticated
 using(user_id=(select auth.uid()) and (select public.card_album_available()) is true)
 with check(user_id=(select auth.uid()) and (select public.card_album_available()) is true);
revoke all on public.card_album_extra_preferences,public.card_album_filter_presets from anon,public;
grant select,insert,update,delete on public.card_album_extra_preferences,public.card_album_filter_presets to authenticated,service_role;
create function public.card_album_extra_save(p_patch jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb; k text; v jsonb;
begin
 if auth.uid() is null or public.card_album_available() is not true then raise exception 'Unauthorized' using errcode='42501'; end if;
 if jsonb_typeof(p_patch) is distinct from 'object' or octet_length(p_patch::text)>8192 then raise exception 'Invalid settings';end if;
 for k,v in select * from jsonb_each(p_patch) loop
 if k in ('hideTop','includeParallel','includeSecret','includePromo','includeFuture','longPress','favoriteFirst','groupSeries') then
 if jsonb_typeof(v)<>'boolean' then raise exception 'Invalid boolean';end if;
 elsif k='startup' then if v#>>'{}' not in ('previous','edit','view','qr') or jsonb_typeof(v)<>'string' then raise exception 'Invalid mode';end if;
 elsif k='tap' then if v#>>'{}' not in ('detail','qr') or jsonb_typeof(v)<>'string' then raise exception 'Invalid tap';end if;
 elsif k='initialSide' then if v#>>'{}' not in ('front','previous') or jsonb_typeof(v)<>'string' then raise exception 'Invalid side';end if;
 elsif k='qrInfo' then if v#>>'{}' not in ('code','name','detail') or jsonb_typeof(v)<>'string' then raise exception 'Invalid info';end if;
 elsif k='delay' then if v#>>'{}' not in ('500','800','1200') or jsonb_typeof(v)<>'string' then raise exception 'Invalid delay';end if;
 elsif k in ('pageOnegai','pageHimitsu','pageAikatsu','pageVerse','pagePrimagi') then if v#>>'{}' not in ('20','50','100','all') or jsonb_typeof(v)<>'string' then raise exception 'Invalid page size';end if;
 else raise exception 'Unknown setting';end if;
 end loop;
 insert into public.card_album_extra_preferences(user_id,settings) values(auth.uid(),p_patch)
 on conflict(user_id) do update set settings=card_album_extra_preferences.settings||excluded.settings,updated_at=now() returning settings into result;
 return result;
end $$;
create function public.card_album_preset_save(p_id uuid,p_scope text,p_name text,p_conditions jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result public.card_album_filter_presets; next_slot smallint;
begin
 if auth.uid() is null or public.card_album_available() is not true then raise exception 'Unauthorized' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,145));
 if p_id is null then
 select n into next_slot from generate_series(1,10) n where not exists(select 1 from public.card_album_filter_presets p where p.user_id=auth.uid() and p.slot=n) order by n limit 1;
 if next_slot is null then raise exception 'PRESET_LIMIT';end if;
 insert into public.card_album_filter_presets(user_id,slot,scope,name,conditions) values(auth.uid(),next_slot,p_scope,btrim(p_name),p_conditions) returning * into result;
 else
 update public.card_album_filter_presets set name=btrim(p_name),conditions=p_conditions,updated_at=now() where id=p_id and user_id=auth.uid() and scope=p_scope returning * into result;
 if not found then raise exception 'Preset not found' using errcode='42501';end if;
 end if;
 return to_jsonb(result);
end $$;
revoke all on function public.card_album_extra_save(jsonb), public.card_album_preset_save(uuid,text,text,jsonb) from public,anon;
grant execute on function public.card_album_extra_save(jsonb),public.card_album_preset_save(uuid,text,text,jsonb) to authenticated,service_role;
