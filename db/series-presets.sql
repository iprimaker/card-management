-- Retain existing preset IDs, conditions and names. Only internal slot allocation changes.
create function public.card_album_preset_series(p_scope text) returns text
language sql immutable security invoker set search_path='' as $$
 select case split_part(p_scope,':',2)
 when 'aipri' then 'himitsu' when 'himitsu' then 'himitsu'
 when 'onegai' then 'onegai' when 'encore' then 'encore'
 when 'verse-onegai' then 'verse-onegai' when 'verse-himitsu' then 'verse-himitsu'
 when 'verse-primagi' then 'primagi' when 'primagi' then 'primagi'
 when 'all' then case when split_part(p_scope,':',3) in ('cardlist','stars','friends','onparade','planet','academy') then 'all:'||split_part(p_scope,':',3) else 'all' end
 else 'other' end;
$$;
revoke all on function public.card_album_preset_series(text) from public,anon;
grant execute on function public.card_album_preset_series(text) to authenticated,service_role;
alter table public.card_album_filter_presets add column series_key text generated always as (public.card_album_preset_series(scope)) stored;
do $$begin
 if exists(select 1 from public.card_album_filter_presets group by user_id,series_key having count(*)>5) then raise exception 'Existing presets exceed series limit; abort without deleting data';end if;
end$$;
alter table public.card_album_filter_presets drop constraint card_album_filter_presets_user_id_slot_key;
alter table public.card_album_filter_presets drop constraint card_album_filter_presets_slot_check;
alter table public.card_album_filter_presets drop constraint card_album_filter_presets_user_id_scope_name_key;
with ranked as(select id,row_number() over(partition by user_id,series_key order by slot,id)::smallint as new_slot from public.card_album_filter_presets)
update public.card_album_filter_presets p set slot=r.new_slot from ranked r where p.id=r.id and p.slot<>r.new_slot;
alter table public.card_album_filter_presets add constraint card_album_filter_presets_slot_check check(slot between 1 and 5);
alter table public.card_album_filter_presets add constraint card_album_filter_presets_series_slot_key unique(user_id,series_key,slot);
alter table public.card_album_filter_presets add constraint card_album_filter_presets_series_name_key unique(user_id,series_key,name);
create or replace function public.card_album_preset_save(p_id uuid,p_scope text,p_name text,p_conditions jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result public.card_album_filter_presets; next_slot smallint; target_series text:=public.card_album_preset_series(p_scope);
begin
 if auth.uid() is null or public.card_album_available() is not true then raise exception 'Unauthorized' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||target_series,148));
 if p_id is null then
 select n into next_slot from generate_series(1,5) n where not exists(select 1 from public.card_album_filter_presets p where p.user_id=auth.uid() and p.series_key=target_series and p.slot=n) order by n limit 1;
 if next_slot is null then raise exception 'PRESET_SERIES_LIMIT';end if;
 insert into public.card_album_filter_presets(user_id,slot,scope,name,conditions) values(auth.uid(),next_slot,p_scope,btrim(p_name),p_conditions) returning * into result;
 else
 update public.card_album_filter_presets set name=btrim(p_name),conditions=p_conditions,updated_at=now() where id=p_id and user_id=auth.uid() and scope=p_scope returning * into result;
 if not found then raise exception 'Preset not found' using errcode='42501';end if;
 end if;
 return to_jsonb(result);
end $$;
-- Add one global page-size key, keeping all existing saved preference keys and RPC behavior.
do $patch$
declare definition text;
begin
 select pg_get_functiondef('public.card_album_extra_save(jsonb)'::regprocedure) into definition;
 if position('''pageOnegai'',''pageHimitsu'',''pageAikatsu'',''pageVerse'',''pagePrimagi''' in definition)=0 then raise exception 'Unexpected settings RPC definition';end if;
 definition:=replace(definition,'''pageOnegai'',''pageHimitsu'',''pageAikatsu'',''pageVerse'',''pagePrimagi''','''pageSize'',''pageOnegai'',''pageHimitsu'',''pageAikatsu'',''pageVerse'',''pagePrimagi''');
 execute definition;
end $patch$;
