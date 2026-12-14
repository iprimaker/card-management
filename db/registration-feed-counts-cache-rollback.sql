-- Operations DB rollback. Restore the original read helper before dropping its cache.
CREATE OR REPLACE FUNCTION card_private.ops_admin_read_card_album_registration_feed_v150(p_before bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '3s'
AS $function$
 with bounds as (select greatest(1,least(coalesce(p_limit,20),50)) as page_size),
 candidates as materialized (
  select u.id,u.display_number,u.updated_on,u.summary,u.details,
    case when position('既存登録分' in u.summary)>0 or u.batch_key like 'existing-snapshot-%' or u.batch_key='registration-history-launch-20261020' then 1 else 0 end as sort_group
   from public.card_registration_updates u
  where u.published and (p_before is null or (case when position('既存登録分' in u.summary)>0 or u.batch_key like 'existing-snapshot-%' or u.batch_key='registration-history-launch-20261020' then 1 else 0 end,
     -extract(epoch from u.updated_on),-u.id)>(
    select case when position('既存登録分' in b.summary)>0 or b.batch_key like 'existing-snapshot-%' or b.batch_key='registration-history-launch-20261020' then 1 else 0 end,
      -extract(epoch from b.updated_on),-b.id from public.card_registration_updates b where b.id=p_before and b.published))
  order by sort_group,u.updated_on desc,u.id desc limit(select page_size+1 from bounds)
 ), page as (
  select * from candidates order by sort_group,updated_on desc,id desc limit(select page_size from bounds)
 ), cards as (
  select count(*) as cards,
   count(*) filter(where c.card->>'game'='aikatsu') as aikatsu,
   count(*) filter(where c.card->>'game'='aipri' and c.card->>'family' in('おねがい','onegai')) as onegai,
   count(*) filter(where c.card->>'game'='aipri' and c.card->>'family' in('ひみつ','himitsu')) as himitsu
  from public.card_catalog c
 ), verse as (
  select count(*) filter(where family='onegai') as verse_onegai,
   count(*) filter(where family='himitsu') as verse_himitsu from public.card_verse_coordinates
 )
 select jsonb_build_object(
  'counts',(select to_jsonb(c) from cards c)||(select to_jsonb(v) from verse v)
   ||jsonb_build_object('verse_parts',(select count(*) from public.card_verse_parts)),
  'updates',coalesce((select jsonb_agg(to_jsonb(p)-'sort_group' order by p.sort_group,p.updated_on desc,p.id desc) from page p),'[]'::jsonb),
  'next_before',case when(select count(*) from candidates)>(select page_size from bounds)
   then(select id from page order by sort_group desc,updated_on,id limit 1) else null end
 );
$function$

DROP FUNCTION IF EXISTS card_private.registration_counts_v182();
DROP TABLE IF EXISTS card_private.registration_counts_cache_v182;
