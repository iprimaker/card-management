CREATE OR REPLACE FUNCTION public.card_contact_submit(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 uid uuid:=auth.uid();
 aid text;
 clean jsonb;
 ident uuid:=gen_random_uuid();
 key_value text;
 email_value text;
 message_value text;
 series_value text;
 category_value text;
begin
 perform public.card_album_assert_available();
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>16000 then
  raise exception '入力を確認してください';
 end if;

 if uid is not null then
  select a.album_id into aid
  from public.card_album_ids a
  join auth.users u on u.id=a.user_id
  where a.user_id=uid;
  if aid is null then
   raise exception '再ログインしてください' using errcode='42501';
  end if;
 elsif coalesce(p_payload->>'album_id','')<>'' then
  raise exception '再ログインしてください' using errcode='42501';
 end if;

 email_value:=trim(coalesce(p_payload->>'email',''));
 message_value:=trim(coalesce(p_payload->>'message',''));
 category_value:=coalesce(p_payload->>'category','');
 series_value:=trim(coalesce(p_payload->>'series',''));

 if (uid is null and email_value !~ '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$')
    or length(email_value)>254
    or length(coalesce(p_payload->>'name',''))>40
    or category_value not in ('question','correction','coordinate','bug','feature','other')
    or length(message_value) not between 10 and 3000
    or p_payload->>'consent' is distinct from 'true'
    or coalesce(p_payload->>'website','')<>'' then
  raise exception 'お問い合わせ内容と同意欄を確認してください';
 end if;

 if category_value in ('correction','coordinate') then
  if series_value not in ('アイカツ！','ひみつのアイプリ','おねがいアイプリ','ワッチャプリマジ！') then
   raise exception 'シリーズを選択してください';
  end if;
 else
  series_value:='';
 end if;

 if not card_private.allow_request('contact',card_private.request_bucket(),5,3600)
    or not card_private.allow_request('contact-global','all',100,3600) then
  return jsonb_build_object('error','送信回数が多いため、時間をおいてお試しください。');
 end if;
 if uid is not null and not card_private.allow_request('contact-account',uid::text,5,3600) then
  return jsonb_build_object('error','送信回数が多いため、時間をおいてお試しください。');
 end if;

 clean:=jsonb_build_object(
  'email',case when uid is null then email_value else '' end,
  'album_id',aid,
  'name',trim(coalesce(p_payload->>'name','')),
  'category',category_value,
  'series',series_value,
  'message',message_value
 );

 select value into key_value from card_private.secrets where name='contact';
 insert into public.card_contacts(id,user_id,encrypted_payload)
 values(ident,uid,extensions.pgp_sym_encrypt(clean::text,key_value,'cipher-algo=aes256,compress-algo=1'));

 return jsonb_build_object('id',ident);
end
$function$;
