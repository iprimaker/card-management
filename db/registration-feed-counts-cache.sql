-- Operations DB only. Preserve registration-feed ordering and response fields.
CREATE TABLE IF NOT EXISTS card_private.registration_counts_cache_v182 (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  catalog_version bigint NOT NULL,
  verse_version text NOT NULL,
  counts jsonb NOT NULL CHECK (jsonb_typeof(counts) = 'object'),
  computed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE card_private.registration_counts_cache_v182 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON card_private.registration_counts_cache_v182 FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION card_private.registration_counts_v182()
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO '' SET statement_timeout TO '3s'
AS $function$
DECLARE cv bigint; vv text; result jsonb;
BEGIN
  SELECT version INTO STRICT cv FROM public.card_catalog_revision WHERE id=1;
  SELECT version INTO STRICT vv FROM public.card_verse_revision WHERE id=1;
  SELECT counts INTO result FROM card_private.registration_counts_cache_v182
    WHERE id AND catalog_version=cv AND verse_version=vv;
  IF FOUND THEN RETURN result; END IF;
  -- A single cold reader computes counts; the remaining readers reuse its result.
  PERFORM pg_advisory_xact_lock(182, 150);
  SELECT version INTO STRICT cv FROM public.card_catalog_revision WHERE id=1;
  SELECT version INTO STRICT vv FROM public.card_verse_revision WHERE id=1;
  SELECT counts INTO result FROM card_private.registration_counts_cache_v182
    WHERE id AND catalog_version=cv AND verse_version=vv;
  IF FOUND THEN RETURN result; END IF;
  WITH cards AS (
    SELECT count(*) AS cards,
      count(*) FILTER (WHERE card->>'game'='aikatsu') AS aikatsu,
      count(*) FILTER (WHERE card->>'game'='aipri' AND card->>'family' IN ('おねがい','onegai')) AS onegai,
      count(*) FILTER (WHERE card->>'game'='aipri' AND card->>'family' IN ('ひみつ','himitsu')) AS himitsu
    FROM public.card_catalog
  ), verse AS (
    SELECT count(*) FILTER (WHERE family='onegai') AS verse_onegai,
      count(*) FILTER (WHERE family='himitsu') AS verse_himitsu
    FROM public.card_verse_coordinates
  )
  SELECT (SELECT to_jsonb(c) FROM cards c) || (SELECT to_jsonb(v) FROM verse v)
    || jsonb_build_object('verse_parts',(SELECT count(*) FROM public.card_verse_parts))
  INTO result;
  INSERT INTO card_private.registration_counts_cache_v182(id,catalog_version,verse_version,counts)
  VALUES(true,cv,vv,result)
  ON CONFLICT(id) DO UPDATE SET catalog_version=excluded.catalog_version,
    verse_version=excluded.verse_version,counts=excluded.counts,computed_at=now();
  RETURN result;
END
$function$;
REVOKE ALL ON FUNCTION card_private.registration_counts_v182() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION card_private.ops_admin_read_card_album_registration_feed_v150(
  p_before bigint DEFAULT NULL, p_limit integer DEFAULT 20
)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER
SET search_path TO '' SET statement_timeout TO '3s'
AS $function$
  WITH bounds AS (SELECT greatest(1,least(coalesce(p_limit,20),50)) AS page_size),
  candidates AS MATERIALIZED (
    SELECT u.id,u.display_number,u.updated_on,u.summary,u.details,
      CASE WHEN position('既存登録分' IN u.summary)>0 OR u.batch_key LIKE 'existing-snapshot-%'
        OR u.batch_key='registration-history-launch-20261020' THEN 1 ELSE 0 END AS sort_group
    FROM public.card_registration_updates u
    WHERE u.published AND (p_before IS NULL OR
      (CASE WHEN position('既存登録分' IN u.summary)>0 OR u.batch_key LIKE 'existing-snapshot-%'
        OR u.batch_key='registration-history-launch-20261020' THEN 1 ELSE 0 END,
        -extract(epoch FROM u.updated_on),-u.id) > (
        SELECT CASE WHEN position('既存登録分' IN b.summary)>0 OR b.batch_key LIKE 'existing-snapshot-%'
          OR b.batch_key='registration-history-launch-20261020' THEN 1 ELSE 0 END,
          -extract(epoch FROM b.updated_on),-b.id
        FROM public.card_registration_updates b WHERE b.id=p_before AND b.published))
    ORDER BY sort_group,u.updated_on DESC,u.id DESC LIMIT (SELECT page_size+1 FROM bounds)
  ), page AS (
    SELECT * FROM candidates ORDER BY sort_group,updated_on DESC,id DESC LIMIT (SELECT page_size FROM bounds)
  )
  SELECT jsonb_build_object(
    'counts',card_private.registration_counts_v182(),
    'updates',coalesce((SELECT jsonb_agg(to_jsonb(p)-'sort_group' ORDER BY p.sort_group,p.updated_on DESC,p.id DESC) FROM page p),'[]'::jsonb),
    'next_before',CASE WHEN (SELECT count(*) FROM candidates)>(SELECT page_size FROM bounds)
      THEN (SELECT id FROM page ORDER BY sort_group DESC,updated_on,id LIMIT 1) ELSE NULL END
  );
$function$;
-- Prime the cache before the migration commits, so the first public reader is warm.
SELECT card_private.registration_counts_v182();
