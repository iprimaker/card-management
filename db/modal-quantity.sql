-- Absolute modal edits share the existing operation ledger and user locks.
create or replace function card_quantity_private.set_modal_once(
 p_expected_user uuid,p_operation_id uuid,p_kind text,p_target text,p_part integer,p_before integer,p_quantity integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); prior jsonb; n integer; ids integer[];
begin
 if u is null or u is distinct from p_expected_user then raise exception 'ログイン状態を確認してください' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('card','all','verse') or p_target is null or p_before is null or p_quantity is null
 or p_before<0 or p_quantity<0 or p_before>(case when p_kind='verse' then 9999 else 1000000 end)
 or p_quantity>(case when p_kind='verse' then 9999 else 1000000 end) or (p_kind<>'verse' and p_part is not null)
 then raise exception '枚数は範囲内の整数で入力してください' using errcode='22023';end if;
 prior:=card_quantity_private.claim(p_expected_user,p_operation_id,jsonb_build_array('modal-set',p_kind,p_target,p_part,p_before,p_quantity));
 if prior is not null then return prior;end if;
 perform public.card_album_lock_current_user();
 perform public.card_album_assert_available();
 if p_kind='all' then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,847));
  if p_target !~ '^aikatsu-all:(cardlist|stars|friends|onparade|planet|academy):[a-f0-9]{20}$' then raise exception 'カードを確認してください' using errcode='22023';end if;
  if not card_private.allow_request('all-ownership',u::text,120,60) then raise exception '時間をおいてお試しください' using errcode='54000';end if;
  select quantity into n from public.card_all_ownership where user_id=u and card_id=p_target for update;
 elsif p_kind='card' then
  if not exists(select 1 from public.card_personal_catalog_v158 where id=p_target) then raise exception 'カード情報が見つかりません' using errcode='22023';end if;
  select quantity into n from public.card_ownership where user_id=u and card_id=p_target for update;
 else
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('card-verse:'||u::text,0));
  select part_ids into ids from public.card_personal_coordinates_v158 where id=p_target;
  if ids is null or (p_part is not null and not p_part=any(ids)) then raise exception 'コーデ・パーツを確認してください' using errcode='22023';end if;
  if p_part is null then select quantity into n from public.card_verse_coordinate_ownership where user_id=u and coordinate_id=p_target for update;
  else select quantity into n from public.card_verse_ownership where user_id=u and part_id=p_part for update;end if;
 end if;
 if coalesce(n,0)<>p_before then raise exception '別の操作で枚数が変わりました。所持状況を更新してから入力し直してください' using errcode='P0001';end if;
 if p_kind='all' and n is null and p_quantity>0 and (select count(*) from public.card_all_ownership where user_id=u)>=12000 then raise exception '登録件数の上限です' using errcode='54000';end if;
 if p_kind='card' then
  if p_quantity=0 then delete from public.card_ownership where user_id=u and card_id=p_target;
  else insert into public.card_ownership(user_id,card_id,quantity) values(u,p_target,p_quantity) on conflict(user_id,card_id) do update set quantity=excluded.quantity;end if;
 elsif p_kind='all' then
  if p_quantity=0 then delete from public.card_all_ownership where user_id=u and card_id=p_target;
  else insert into public.card_all_ownership(user_id,card_id,quantity,updated_at) values(u,p_target,p_quantity,now()) on conflict(user_id,card_id) do update set quantity=excluded.quantity,updated_at=excluded.updated_at;end if;
 elsif p_part is null then
  if p_quantity=0 then delete from public.card_verse_coordinate_ownership where user_id=u and coordinate_id=p_target;
  else insert into public.card_verse_coordinate_ownership(user_id,coordinate_id,quantity) values(u,p_target,p_quantity) on conflict(user_id,coordinate_id) do update set quantity=excluded.quantity;end if;
 else
  if p_quantity=0 then delete from public.card_verse_ownership where user_id=u and part_id=p_part;
  else insert into public.card_verse_ownership(user_id,part_id,quantity) values(u,p_part,p_quantity) on conflict(user_id,part_id) do update set quantity=excluded.quantity;end if;
 end if;
 return card_quantity_private.finish(p_operation_id,to_jsonb(p_quantity));
end; $$;
revoke all on function card_quantity_private.set_modal_once(uuid,uuid,text,text,integer,integer,integer) from public,anon;
grant execute on function card_quantity_private.set_modal_once(uuid,uuid,text,text,integer,integer,integer) to authenticated;
create or replace function public.card_quantity_set_once(p_expected_user uuid,p_operation_id uuid,p_kind text,p_target text,p_part integer,p_before integer,p_quantity integer)
returns jsonb language sql security invoker set search_path=''
begin atomic
 select card_quantity_private.set_modal_once(p_expected_user,p_operation_id,p_kind,p_target,p_part,p_before,p_quantity);
end;
revoke all on function public.card_quantity_set_once(uuid,uuid,text,text,integer,integer,integer) from public,anon;
grant execute on function public.card_quantity_set_once(uuid,uuid,text,text,integer,integer,integer) to authenticated;
notify pgrst,'reload schema';
