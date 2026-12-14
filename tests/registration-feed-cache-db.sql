-- Operations DB only. Revision changes and cache writes in test blocks roll back.
DO $test$
DECLARE expected jsonb; actual jsonb; cv bigint; vv text; stamp timestamptz;
BEGIN
  expected := card_private.registration_counts_v182();
  SELECT version INTO cv FROM public.card_catalog_revision WHERE id=1;
  SELECT version INTO vv FROM public.card_verse_revision WHERE id=1;
  SELECT computed_at INTO stamp FROM card_private.registration_counts_cache_v182 WHERE id;
  actual := card_private.registration_counts_v182();
  IF actual IS DISTINCT FROM expected OR stamp IS DISTINCT FROM
    (SELECT computed_at FROM card_private.registration_counts_cache_v182 WHERE id) THEN
    RAISE EXCEPTION 'Warm cache was not reused';
  END IF;
  BEGIN
    UPDATE public.card_catalog_revision SET version=version+1 WHERE id=1;
    actual := card_private.registration_counts_v182();
    IF actual IS DISTINCT FROM expected OR NOT EXISTS (
      SELECT 1 FROM card_private.registration_counts_cache_v182
      WHERE id AND catalog_version=cv+1 AND verse_version=vv
    ) THEN RAISE EXCEPTION 'Card revision invalidation failed'; END IF;
    RAISE EXCEPTION USING ERRCODE='PZ001', MESSAGE='Rollback card revision fixture';
  EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
  END;
  BEGIN
    UPDATE public.card_verse_revision SET version=md5(version||':cache-test') WHERE id=1;
    actual := card_private.registration_counts_v182();
    IF actual IS DISTINCT FROM expected OR NOT EXISTS (
      SELECT 1 FROM card_private.registration_counts_cache_v182
      WHERE id AND catalog_version=cv AND verse_version=md5(vv||':cache-test')
    ) THEN RAISE EXCEPTION 'Verse revision invalidation failed'; END IF;
    RAISE EXCEPTION USING ERRCODE='PZ001', MESSAGE='Rollback verse revision fixture';
  EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
  END;
  IF cv IS DISTINCT FROM (SELECT version FROM public.card_catalog_revision WHERE id=1)
    OR vv IS DISTINCT FROM (SELECT version FROM public.card_verse_revision WHERE id=1)
    OR stamp IS DISTINCT FROM (SELECT computed_at FROM card_private.registration_counts_cache_v182 WHERE id) THEN
    RAISE EXCEPTION 'Test fixtures were not restored';
  END IF;
  IF card_private.ops_admin_read_card_album_registration_feed_v150(NULL,20)->'counts' IS DISTINCT FROM expected
    OR jsonb_array_length(card_private.ops_admin_read_card_album_registration_feed_v150(NULL,0)->'updates')<>1
    OR jsonb_array_length(card_private.ops_admin_read_card_album_registration_feed_v150(NULL,100)->'updates')<>50
    OR card_private.ops_admin_read_card_album_registration_feed_v150(NULL,NULL) IS DISTINCT FROM
      card_private.ops_admin_read_card_album_registration_feed_v150(NULL,20) THEN
    RAISE EXCEPTION 'Feed count/limit contract failed';
  END IF;
  IF has_table_privilege('anon','card_private.registration_counts_cache_v182','SELECT')
    OR has_table_privilege('authenticated','card_private.registration_counts_cache_v182','SELECT')
    OR has_function_privilege('anon','card_private.registration_counts_v182()','EXECUTE')
    OR has_function_privilege('authenticated','card_private.registration_counts_v182()','EXECUTE') THEN
    RAISE EXCEPTION 'Private cache privileges are exposed';
  END IF;
END
$test$;
SELECT 'PASS warm reuse, both revision invalidations, restored fixtures, limits, counts and private privileges' AS verification;
