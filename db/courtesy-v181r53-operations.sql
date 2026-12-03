begin;
do $guard$ begin if to_regprocedure('public.card_visibility_courtesy_catalog_v1(boolean)') is not null then raise exception '配慮表示RPCが既にあります。再確認してください';end if;end $guard$;
create function public.card_visibility_courtesy_catalog_v1(p_include boolean)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare moment timestamptz:=clock_timestamp(); state jsonb; cards jsonb;
begin
 if p_include is distinct from true then return jsonb_build_object('cards','[]'::jsonb);end if;
 if auth.role() is distinct from 'service_role' and not coalesce(public.is_card_admin(),false)
 and not public.card_ops_catalog_is_public_v155() then raise exception '公開用カタログは準備中です' using errcode='42501';end if;
 state:=card_private.ops_admin_read_card_visibility_public_status_v150();
 select coalesce(jsonb_agg(c.card||coalesce(o.patch,'{}'::jsonb)||jsonb_build_object('_visibility',jsonb_build_object('image',false,'name',false,'details',false,'reason',v.reason,'until',v.ends_at,'courtesy_revealed',true)) order by c.id),'[]'::jsonb)
 into cards from public.card_catalog c
 join public.card_visibility_reviews v on v.card_id=c.id
 left join public.card_catalog_overrides o on o.card_id=c.id
 where v.state='approved' and v.starts_at<=moment and moment<v.ends_at
 and v.reason in ('parallel','secret','prerelease')
 and (v.hide_image or v.hide_name or v.hide_details);
 return jsonb_build_object('cards',cards,'fingerprint',state->>'fingerprint','server_time',moment,'next_transition',state->'next_transition');
end $function$;
revoke all on function public.card_visibility_courtesy_catalog_v1(boolean) from public,anon,authenticated;
grant execute on function public.card_visibility_courtesy_catalog_v1(boolean) to anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
