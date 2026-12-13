begin isolation level repeatable read;
do $test$
declare u uuid;other_user uuid;p jsonb;v jsonb;i integer;series text;blocked boolean;before_digest text;after_digest text;
begin
 select id into u from auth.users a where not exists(select 1 from public.card_album_filter_presets p where p.user_id=a.id) order by id limit 1;
 select id into other_user from auth.users where id<>u order by id limit 1;
 select md5(string_agg(to_jsonb(snap)::text,'' order by user_id)) into before_digest from public.card_album_display_preferences snap;
 perform set_config('request.jwt.claim.sub',u::text,true);execute 'set local role authenticated';
 v:=public.card_album_extra_save('{"startup":"qr","pageOnegai":"50"}');v:=public.card_album_extra_save('{"pageSize":"100"}');
 if v->>'startup'<>'qr' or v->>'pageOnegai'<>'50' or v->>'pageSize'<>'100' then raise exception 'Settings preservation failed';end if;
 foreach series in array array['onegai','aipri','encore'] loop
 for i in 1..5 loop p:=public.card_album_preset_save(null,'filter-panel:'||series,'Test '||i,'{"query":{"value":"fixture"}}');end loop;
 blocked:=false;
 begin perform public.card_album_preset_save(null,'trade-filter-panel:'||series,'Test 6','{}');exception when others then blocked:=sqlerrm like '%PRESET_SERIES_LIMIT%';end;
 if not blocked then raise exception 'Series cap failed for %',series;end if;
 end loop;
 if (select count(*) from public.card_album_filter_presets)<>15 then raise exception 'Account-wide cap still active';end if;
 p:=public.card_album_preset_save((p->>'id')::uuid,p->>'scope','Renamed','{}');
 blocked:=false;
 begin insert into public.card_album_filter_presets(user_id,slot,scope,name,conditions) values(u,6,'trade-filter-panel:onegai','Direct insert','{}');exception when check_violation then blocked:=true;end;
 if not blocked then raise exception 'Direct API cap bypass';end if;
 blocked:=false;
 begin update public.card_album_filter_presets set user_id=other_user where id=(p->>'id')::uuid;exception when insufficient_privilege then blocked:=true;end;
 if not blocked then raise exception 'Ownership transfer';end if;
 perform set_config('request.jwt.claim.sub',other_user::text,true);
 if exists(select 1 from public.card_album_filter_presets where user_id=u) then raise exception 'Cross user read';end if;
 delete from public.card_album_filter_presets where user_id=u;
 perform set_config('request.jwt.claim.sub',u::text,true);
 if (select count(*) from public.card_album_filter_presets)<>15 then raise exception 'Cross user delete';end if;
 execute 'reset role';
 select md5(string_agg(to_jsonb(snap)::text,'' order by user_id)) into after_digest from public.card_album_display_preferences snap;
 if before_digest is distinct from after_digest then raise exception 'Legacy changed';end if;
 if has_function_privilege('anon','public.card_album_preset_save(uuid,text,text,jsonb)','execute') then raise exception 'Anon privilege';end if;
end $test$;
rollback;
select 'PASS: 5 per series, 15 across 3 series, main/trade share cap, direct insert rejected, overwrite at cap, RLS, pageSize patch preserves old keys, legacy unchanged; all writes rolled back' as result;