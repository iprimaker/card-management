-- Store only the ID of the owner's preferred save/friend QR. Never store QR payloads here.
create table public.card_qr_priorities (
 user_id uuid not null references auth.users(id) on delete cascade,
 series text not null check (series in ('aikatsu','aipri','primagi','friend')),
 save_id uuid not null references public.card_save_codes(id) on delete cascade,
 updated_at timestamptz not null default now(),
 primary key(user_id,series)
);
create index card_qr_priorities_save_id_idx on public.card_qr_priorities(save_id);
alter table public.card_qr_priorities enable row level security;
revoke all on table public.card_qr_priorities from public,anon,authenticated;

create function public.card_qr_priority_load(p_initial jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path=''
as $fn$
declare u uuid:=auth.uid(); result jsonb; entry record;
begin
 if u is null then raise exception 'ログインしてください' using errcode='42501'; end if;
 perform public.card_album_assert_available();
 if p_initial is null or jsonb_typeof(p_initial)<>'object' or octet_length(p_initial::text)>1024 then raise exception '設定形式が不正です' using errcode='22023'; end if;
 for entry in select key,value from jsonb_each(p_initial) loop
  if entry.key not in ('aikatsu','aipri','primagi','friend') or jsonb_typeof(entry.value)<>'string' or (entry.value#>>'{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception '設定項目が不正です' using errcode='22023'; end if;
  insert into public.card_qr_priorities(user_id,series,save_id)
  select u,entry.key,s.id from public.card_save_codes s where s.id=(entry.value#>>'{}')::uuid and s.user_id=u and s.series=entry.key
  on conflict(user_id,series) do nothing;
 end loop;
 select coalesce(jsonb_object_agg(p.series,p.save_id::text),'{}'::jsonb) into result
 from public.card_qr_priorities p join public.card_save_codes s on s.id=p.save_id
 where p.user_id=u and s.user_id=u and s.series=p.series;
 return result;
end $fn$;

create function public.card_qr_priority_save(p_series text,p_save_id uuid) returns jsonb
language plpgsql security definer set search_path=''
as $fn$
declare u uuid:=auth.uid();
begin
 if u is null then raise exception 'ログインしてください' using errcode='42501'; end if;
 perform public.card_album_assert_available();
 if p_series is null or p_series not in ('aikatsu','aipri','primagi','friend') then
  raise exception 'QRの種類を確認してください' using errcode='22023';
 end if;
 if p_save_id is null then
  delete from public.card_qr_priorities where user_id=u and series=p_series;
 else
  perform 1 from public.card_save_codes where id=p_save_id and user_id=u and series=p_series for key share;
  if not found then raise exception '本人の登録済みQRを選択してください' using errcode='42501'; end if;
  insert into public.card_qr_priorities(user_id,series,save_id) values(u,p_series,p_save_id)
  on conflict(user_id,series) do update set save_id=excluded.save_id,updated_at=now();
 end if;
 return jsonb_build_object('series',p_series,'id',p_save_id);
end $fn$;
revoke all on function public.card_qr_priority_load(jsonb) from public,anon,authenticated;
revoke all on function public.card_qr_priority_save(text,uuid) from public,anon,authenticated;
grant execute on function public.card_qr_priority_load(jsonb) to authenticated,service_role;
grant execute on function public.card_qr_priority_save(text,uuid) to authenticated,service_role;
