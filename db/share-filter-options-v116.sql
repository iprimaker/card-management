-- Optional public filters default to private for every existing share.
alter table public.card_album_shares add column if not exists share_favorites boolean not null default false;
alter table public.card_album_shares add column if not exists share_trade boolean not null default false;
create or replace function card_private.share_filter_payload_v116(
 p_user uuid, p_scope text, p_ids text[], p_parts integer[], p_favorites boolean, p_trade boolean
) returns jsonb language plpgsql stable security invoker set search_path = ''
as $fn$
declare favorites jsonb := '[]'; trades jsonb := '[]';
begin
 if p_favorites then
  if p_scope like 'verse-%' then
   select coalesce(jsonb_agg(f.coordinate_id order by f.coordinate_id),'[]') into favorites
    from public.card_verse_favorites f where f.user_id=p_user and f.coordinate_id=any(p_ids);
  elsif p_scope like 'all-%' then
   select coalesce(jsonb_agg(f.card_id order by f.card_id),'[]') into favorites
    from public.card_all_favorites f where f.user_id=p_user and f.card_id=any(p_ids);
  else
   select coalesce(jsonb_agg(f.card_id order by f.card_id),'[]') into favorites
    from public.card_favorites f where f.user_id=p_user and f.card_id=any(p_ids);
  end if;
 end if;
 if p_trade then
  select coalesce(jsonb_agg(jsonb_build_object('kind',t.kind,'target_id',t.target_id,'side',t.side)
    order by t.kind,t.target_id,t.side),'[]') into trades
   from public.card_trade_requests t where t.user_id=p_user and (
    (t.kind=case when p_scope like 'verse-%' then 'coordinate' else 'card' end and t.target_id=any(p_ids))
    or (p_scope like 'verse-%' and t.kind='part' and t.target_id=any(p_parts::text[])));
 end if;
 return jsonb_build_object('share_favorites',p_favorites,'share_trade',p_trade)
   || case when p_favorites then jsonb_build_object('favorites',favorites) else '{}'::jsonb end
   || case when p_trade then jsonb_build_object('trades',trades) else '{}'::jsonb end;
end
$fn$;
revoke all on function card_private.share_filter_payload_v116(uuid,text,text[],integer[],boolean,boolean) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.card_album_share_settings()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.card_album_shares;
begin
 if auth.uid() is null then raise exception 'ログインが必要です' using errcode='42501'; end if;
 perform public.card_album_assert_available();
 select * into r from public.card_album_shares where user_id=auth.uid();
 return jsonb_build_object('scopes',coalesce(r.scopes,'{}'::text[]),'has_link',r.token_hash is not null,'token',r.share_token,'series_filters',coalesce(r.series_filters,'{}'::jsonb),'share_favorites',coalesce(r.share_favorites,false),'share_trade',coalesce(r.share_trade,false));
end $function$
;
create or replace function public.card_album_share_set_options(p_option text,p_enabled boolean)
returns jsonb language plpgsql security definer set search_path=''
as $fn$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'ログインが必要です' using errcode='42501'; end if;
 perform public.card_album_assert_available();
 if p_option is null or p_option not in ('favorites','trade') or p_enabled is null then
  raise exception '公開設定を確認してください' using errcode='22023';
 end if;
 insert into public.card_album_shares(user_id) values(uid) on conflict(user_id) do nothing;
 update public.card_album_shares set
  share_favorites=case when p_option='favorites' then p_enabled else share_favorites end,
  share_trade=case when p_option='trade' then p_enabled else share_trade end
 where user_id=uid;
 return public.card_album_share_settings();
end
$fn$;
revoke all on function public.card_album_share_set_options(text,boolean) from public,anon;
grant execute on function public.card_album_share_set_options(text,boolean) to authenticated;

CREATE OR REPLACE FUNCTION public.card_album_share_read(p_token text, p_scope text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
<<share_read>>
declare r public.card_album_shares; scope text; target_family text; result jsonb; nickname text; selection jsonb; visible_ids text[]; visible_parts integer[];
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' or not public.card_album_available() then return jsonb_build_object('available',false); end if;
 select * into r from public.card_album_shares where token_hash=encode(extensions.digest(p_token,'sha256'),'hex') for share;
 if not found or cardinality(r.scopes)=0 then return jsonb_build_object('available',false); end if;
 select coalesce(nullif(u.raw_user_meta_data->>'nickname',''),'ゲスト') into nickname from auth.users u where u.id=r.user_id;
 scope:=coalesce(p_scope,r.scopes[1]);
 if not scope=any(r.scopes) then return jsonb_build_object('available',false); end if;
 -- 有効かつ公開中のURLだけを数え、架空トークンによる行の増加を避けます。
 -- IP判定は使いません。同じ共有URLの全シリーズ・全閲覧者で600回/60秒。
 if not card_private.allow_request('share-read-token',r.token_hash,600,60) then
  return jsonb_build_object('available',false,'rate_limited',true,'retry_after',60);
 end if;
 selection:=r.series_filters->scope;
 if scope in ('all-cardlist','all-stars','all-friends','all-onparade','all-planet','all-academy') then
  select coalesce(array_agg(c.card_id),'{}'::text[]) into visible_ids
    from public.card_personal_all_v158 c
    where c.scope=share_read.scope and public.card_album_share_series_matches(c.series,selection);
  select coalesce(jsonb_agg(jsonb_build_object('card_id',o.card_id,'quantity',o.quantity) order by o.card_id),'[]'::jsonb) into result
    from public.card_all_ownership o
    where o.user_id=r.user_id and o.quantity>0 and o.card_id=any(visible_ids);
  return jsonb_build_object('available',true,'nickname',nickname,'scope',scope,'scopes',r.scopes,
    'cards',result,'visible_ids',to_jsonb(visible_ids),'series_filter',selection) || card_private.share_filter_payload_v116(r.user_id,scope,visible_ids,'{}'::integer[],r.share_favorites,r.share_trade);
 end if;
 if scope in ('aikatsu','onegai','himitsu') then
  select coalesce(array_agg(c.id),'{}'::text[]) into visible_ids from public.card_personal_catalog_v158 c
  where ((scope='aikatsu' and c.card->>'game'='aikatsu') or (scope='onegai' and c.card->>'game'='aipri' and c.card->>'family' in ('おねがい','onegai')) or (scope='himitsu' and c.card->>'game'='aipri' and c.card->>'family' in ('ひみつ','himitsu')))
   and public.card_album_share_series_matches(c.card->'series',selection);
  select coalesce(jsonb_agg(jsonb_build_object('card_id',o.card_id,'quantity',o.quantity) order by o.card_id),'[]'::jsonb) into result
   from public.card_ownership o where o.user_id=r.user_id and o.quantity>0 and o.card_id=any(visible_ids);
  return jsonb_build_object('available',true,'nickname',nickname,'scope',scope,'scopes',r.scopes,'cards',result,'visible_ids',case when selection is null then null::jsonb else to_jsonb(visible_ids) end,'series_filter',selection) || card_private.share_filter_payload_v116(r.user_id,scope,visible_ids,'{}'::integer[],r.share_favorites,r.share_trade);
 end if;
 target_family:=case when scope='verse-onegai' then 'onegai' when scope='verse-primagi' then 'primagi' else 'himitsu' end;
 select coalesce(array_agg(c.id),'{}'::text[]) into visible_ids from public.card_personal_coordinates_v158 c where c.family=target_family and
 (selection is null or exists(select 1 from jsonb_array_elements(c.appearances) a where selection ? (a->>'series')));
 select coalesce(array_agg(distinct p),'{}'::integer[]) into visible_parts from public.card_personal_coordinates_v158 c cross join lateral unnest(c.part_ids) p where c.id=any(visible_ids);
 return jsonb_build_object('available',true,'nickname',nickname,'scope',scope,'scopes',r.scopes,'visible_ids',case when selection is null then null::jsonb else to_jsonb(visible_ids) end,'series_filter',selection,
  'parts',(select coalesce(jsonb_agg(jsonb_build_object('part_id',o.part_id,'quantity',o.quantity) order by o.part_id),'[]'::jsonb) from public.card_verse_ownership o where o.user_id=r.user_id and o.part_id=any(visible_parts) and o.quantity>0),
  'coordinates',(select coalesce(jsonb_agg(jsonb_build_object('coordinate_id',o.coordinate_id,'quantity',o.quantity) order by o.coordinate_id),'[]'::jsonb) from public.card_verse_coordinate_ownership o where o.user_id=r.user_id and o.coordinate_id=any(visible_ids) and o.quantity>0)) || card_private.share_filter_payload_v116(r.user_id,scope,visible_ids,visible_parts,r.share_favorites,r.share_trade);
end $function$
;

-- Keep the minimal-sync integrity baseline aligned with the function replaced above.
-- This is intentionally scoped to share_read; other unexpected changes still fail.
do $baseline$
begin
 if to_regclass('card_private.consumer_functions_v158') is not null then
  update card_private.consumer_functions_v158
   set modified_hash=md5(pg_get_functiondef('public.card_album_share_read(text,text)'::regprocedure))
   where signature='public.card_album_share_read(text, text)';
 end if;
end
$baseline$;

notify pgrst,'reload schema';
