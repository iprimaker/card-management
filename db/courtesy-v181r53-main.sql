begin;
do $guard$ begin
if replace(pg_get_functiondef('public.card_album_display_load(jsonb)'::regprocedure),chr(13),'') is distinct from replace($previous$CREATE OR REPLACE FUNCTION public.card_album_display_load(p_initial jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); r public.card_album_display_preferences;
begin
 if u is null then raise exception 'ログインしてください' using errcode='42501';end if;
 if public.card_album_available() is distinct from true then raise exception '現在アルバムを利用できません' using errcode='42501';end if;
 if p_initial is null or jsonb_typeof(p_initial)<>'object' or octet_length(p_initial::text)>256 then raise exception '設定形式が不正です' using errcode='22023';end if;
 if exists(select 1 from jsonb_each(p_initial) e(k,v) where e.k not in ('grayscale','hideText','hideRates','versePartsAsOwned','fadeUnowned','playQuantity') or jsonb_typeof(e.v)<>'boolean') then raise exception '設定項目が不正です' using errcode='22023';end if;
 select * into r from public.card_album_display_preferences where user_id=u;
 if not found then
  insert into public.card_album_display_preferences(user_id,grayscale,hide_text,hide_rates,verse_parts_as_owned,fade_unowned,play_quantity)
  values(u,coalesce((p_initial->>'grayscale')::boolean,false),coalesce((p_initial->>'hideText')::boolean,false),coalesce((p_initial->>'hideRates')::boolean,false),coalesce((p_initial->>'versePartsAsOwned')::boolean,true),coalesce((p_initial->>'fadeUnowned')::boolean,false),coalesce((p_initial->>'playQuantity')::boolean,false)) on conflict(user_id) do nothing;
  select * into strict r from public.card_album_display_preferences where user_id=u;
 end if;
 return jsonb_build_object('grayscale',r.grayscale,'hideText',r.hide_text,'hideRates',r.hide_rates,'versePartsAsOwned',r.verse_parts_as_owned,'fadeUnowned',r.fade_unowned,'playQuantity',r.play_quantity);
end $function$
$previous$,chr(13),'') then raise exception '表示設定RPCが変更されています。再確認してください';end if;
if replace(pg_get_functiondef('public.card_album_display_save(jsonb)'::regprocedure),chr(13),'') is distinct from replace($previous$CREATE OR REPLACE FUNCTION public.card_album_display_save(p_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); r public.card_album_display_preferences;
begin
 if u is null then raise exception 'ログインしてください' using errcode='42501';end if;
 if public.card_album_available() is distinct from true then raise exception '現在アルバムを利用できません' using errcode='42501';end if;
 if p_patch is null or jsonb_typeof(p_patch)<>'object' or octet_length(p_patch::text)>256 or p_patch='{}'::jsonb then raise exception '設定形式が不正です' using errcode='22023';end if;
 if exists(select 1 from jsonb_each(p_patch) e(k,v) where e.k not in ('grayscale','hideText','hideRates','versePartsAsOwned','fadeUnowned','playQuantity') or jsonb_typeof(e.v)<>'boolean') then raise exception '設定項目が不正です' using errcode='22023';end if;
 insert into public.card_album_display_preferences(user_id) values(u) on conflict(user_id) do nothing;
 update public.card_album_display_preferences d set
 grayscale=case when p_patch ? 'grayscale' then (p_patch->>'grayscale')::boolean else d.grayscale end,
 hide_text=case when p_patch ? 'hideText' then (p_patch->>'hideText')::boolean else d.hide_text end,
 hide_rates=case when p_patch ? 'hideRates' then (p_patch->>'hideRates')::boolean else d.hide_rates end,
 verse_parts_as_owned=case when p_patch ? 'versePartsAsOwned' then (p_patch->>'versePartsAsOwned')::boolean else d.verse_parts_as_owned end,
 fade_unowned=case when p_patch ? 'fadeUnowned' then (p_patch->>'fadeUnowned')::boolean else d.fade_unowned end,
 play_quantity=case when p_patch ? 'playQuantity' then (p_patch->>'playQuantity')::boolean else d.play_quantity end,
 updated_at=now() where d.user_id=u returning * into strict r;
 return jsonb_build_object('grayscale',r.grayscale,'hideText',r.hide_text,'hideRates',r.hide_rates,'versePartsAsOwned',r.verse_parts_as_owned,'fadeUnowned',r.fade_unowned,'playQuantity',r.play_quantity);
end $function$
$previous$,chr(13),'') then raise exception '表示設定RPCが変更されています。再確認してください';end if;
end $guard$;
alter table public.card_album_display_preferences add column if not exists show_courtesy_cards boolean not null default false;
CREATE OR REPLACE FUNCTION public.card_album_display_load(p_initial jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); r public.card_album_display_preferences;
begin
 if u is null then raise exception 'ログインしてください' using errcode='42501';end if;
 if public.card_album_available() is distinct from true then raise exception '現在アルバムを利用できません' using errcode='42501';end if;
 if p_initial is null or jsonb_typeof(p_initial)<>'object' or octet_length(p_initial::text)>256 then raise exception '設定形式が不正です' using errcode='22023';end if;
 if exists(select 1 from jsonb_each(p_initial) e(k,v) where e.k not in ('grayscale','hideText','hideRates','versePartsAsOwned','fadeUnowned','playQuantity','showCourtesyCards') or jsonb_typeof(e.v)<>'boolean') then raise exception '設定項目が不正です' using errcode='22023';end if;
 select * into r from public.card_album_display_preferences where user_id=u;
 if not found then
  insert into public.card_album_display_preferences(user_id,grayscale,hide_text,hide_rates,verse_parts_as_owned,fade_unowned,play_quantity,show_courtesy_cards)
  values(u,coalesce((p_initial->>'grayscale')::boolean,false),coalesce((p_initial->>'hideText')::boolean,false),coalesce((p_initial->>'hideRates')::boolean,false),coalesce((p_initial->>'versePartsAsOwned')::boolean,true),coalesce((p_initial->>'fadeUnowned')::boolean,false),coalesce((p_initial->>'playQuantity')::boolean,false),coalesce((p_initial->>'showCourtesyCards')::boolean,false)) on conflict(user_id) do nothing;
  select * into strict r from public.card_album_display_preferences where user_id=u;
 end if;
 return jsonb_build_object('grayscale',r.grayscale,'hideText',r.hide_text,'hideRates',r.hide_rates,'versePartsAsOwned',r.verse_parts_as_owned,'fadeUnowned',r.fade_unowned,'playQuantity',r.play_quantity,'showCourtesyCards',r.show_courtesy_cards);
end $function$
;
CREATE OR REPLACE FUNCTION public.card_album_display_save(p_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); r public.card_album_display_preferences;
begin
 if u is null then raise exception 'ログインしてください' using errcode='42501';end if;
 if public.card_album_available() is distinct from true then raise exception '現在アルバムを利用できません' using errcode='42501';end if;
 if p_patch is null or jsonb_typeof(p_patch)<>'object' or octet_length(p_patch::text)>256 or p_patch='{}'::jsonb then raise exception '設定形式が不正です' using errcode='22023';end if;
 if exists(select 1 from jsonb_each(p_patch) e(k,v) where e.k not in ('grayscale','hideText','hideRates','versePartsAsOwned','fadeUnowned','playQuantity','showCourtesyCards') or jsonb_typeof(e.v)<>'boolean') then raise exception '設定項目が不正です' using errcode='22023';end if;
 insert into public.card_album_display_preferences(user_id) values(u) on conflict(user_id) do nothing;
 update public.card_album_display_preferences d set
 grayscale=case when p_patch ? 'grayscale' then (p_patch->>'grayscale')::boolean else d.grayscale end,
 hide_text=case when p_patch ? 'hideText' then (p_patch->>'hideText')::boolean else d.hide_text end,
 hide_rates=case when p_patch ? 'hideRates' then (p_patch->>'hideRates')::boolean else d.hide_rates end,
 verse_parts_as_owned=case when p_patch ? 'versePartsAsOwned' then (p_patch->>'versePartsAsOwned')::boolean else d.verse_parts_as_owned end,
 fade_unowned=case when p_patch ? 'fadeUnowned' then (p_patch->>'fadeUnowned')::boolean else d.fade_unowned end,
 play_quantity=case when p_patch ? 'playQuantity' then (p_patch->>'playQuantity')::boolean else d.play_quantity end,
 show_courtesy_cards=case when p_patch ? 'showCourtesyCards' then (p_patch->>'showCourtesyCards')::boolean else d.show_courtesy_cards end,
 updated_at=now() where d.user_id=u returning * into strict r;
 return jsonb_build_object('grayscale',r.grayscale,'hideText',r.hide_text,'hideRates',r.hide_rates,'versePartsAsOwned',r.verse_parts_as_owned,'fadeUnowned',r.fade_unowned,'playQuantity',r.play_quantity,'showCourtesyCards',r.show_courtesy_cards);
end $function$
;
notify pgrst, 'reload schema';
commit;
