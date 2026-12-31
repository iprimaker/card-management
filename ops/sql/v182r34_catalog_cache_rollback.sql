-- Roll back only if this exactly matches the staged replacement.
BEGIN;
SET LOCAL lock_timeout = '3s';
DO $guard$
BEGIN
  IF pg_get_functiondef('card_private.ops_admin_read_card_visibility_display_catalog_v150()'::regprocedure) <> $expected$CREATE OR REPLACE FUNCTION card_private.ops_admin_read_card_visibility_display_catalog_v150()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  moment timestamptz;
  state jsonb;
  data jsonb;
  valid timestamptz;
  attempt integer;
BEGIN
  -- v182r34 cache fast path: valid readers never wait for the scheduled warmer.
  moment := clock_timestamp();
  state := card_private.ops_admin_read_card_visibility_public_status_v150();
  SELECT c.payload, c.valid_until INTO data, valid
    FROM card_private.display_response_cache_v24 c
   WHERE c.id
     AND c.fingerprint = state->>'fingerprint'
     AND (c.valid_until IS NULL OR c.valid_until > moment);
  IF FOUND THEN
    IF state->>'fingerprint' =
       card_private.ops_admin_read_card_visibility_public_status_v150()->>'fingerprint'
       AND (valid IS NULL OR valid > clock_timestamp()) THEN
      RETURN data || jsonb_build_object(
        'server_time', clock_timestamp(),
        'next_transition', state->'next_transition'
      );
    END IF;
  END IF;

  -- Generate only while holding the same transaction-scoped lock as the warmer.
  IF NOT pg_try_advisory_xact_lock(897674, 24) THEN
    RAISE EXCEPTION '公開カタログを更新中です。少し待って再試行してください。'
      USING ERRCODE = 'PT503';
  END IF;

  FOR attempt IN 1..2 LOOP
    moment := clock_timestamp();
    state := card_private.ops_admin_read_card_visibility_public_status_v150();

    SELECT c.payload INTO data
      FROM card_private.display_response_cache_v24 c
     WHERE c.id
       AND c.fingerprint = state->>'fingerprint'
       AND (c.valid_until IS NULL OR c.valid_until > moment);

    IF FOUND THEN
      RETURN data || jsonb_build_object(
        'server_time', moment,
        'next_transition', state->'next_transition'
      );
    END IF;

    -- Build only after the cache miss is confirmed while holding the warmer lock.
    data := card_private.display_catalog_build_v24();
    valid := (data->>'next_transition')::timestamptz;

    -- Never publish a payload if catalog/visibility state changed while it was built.
    IF state->>'fingerprint' =
       card_private.ops_admin_read_card_visibility_public_status_v150()->>'fingerprint'
       AND (valid IS NULL OR valid > clock_timestamp()) THEN
      INSERT INTO card_private.display_response_cache_v24
        (id, fingerprint, payload, valid_until)
      VALUES
        (true, state->>'fingerprint', data, valid)
      ON CONFLICT (id) DO UPDATE
        SET fingerprint = EXCLUDED.fingerprint,
            payload = EXCLUDED.payload,
            valid_until = EXCLUDED.valid_until;

      moment := clock_timestamp();
      state := card_private.ops_admin_read_card_visibility_public_status_v150();

      SELECT c.payload INTO data
        FROM card_private.display_response_cache_v24 c
       WHERE c.id
         AND c.fingerprint = state->>'fingerprint'
         AND (c.valid_until IS NULL OR c.valid_until > moment);

      IF FOUND THEN
        RETURN data || jsonb_build_object(
          'server_time', moment,
          'next_transition', state->'next_transition'
        );
      END IF;
    END IF;
  END LOOP;

  RAISE EXCEPTION '公開カタログの更新が続いています。時間をおいて、もう一度お試しください。'
    USING ERRCODE = 'PT503';
END;
$function$
$expected$ THEN
    RAISE EXCEPTION 'Unexpected catalog function revision; inspect before rollback';
  END IF;
END;
$guard$;
CREATE OR REPLACE FUNCTION card_private.ops_admin_read_card_visibility_display_catalog_v150()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  moment timestamptz;
  state jsonb;
  data jsonb;
  valid timestamptz;
  attempt integer;
BEGIN
  -- Serialize on-demand generation with the existing scheduled warmer.
  -- The same transaction-scoped lock is used by catalog_warm_v24().
  PERFORM pg_advisory_xact_lock(897674, 24);

  FOR attempt IN 1..2 LOOP
    moment := clock_timestamp();
    state := card_private.ops_admin_read_card_visibility_public_status_v150();

    SELECT c.payload INTO data
      FROM card_private.display_response_cache_v24 c
     WHERE c.id
       AND c.fingerprint = state->>'fingerprint'
       AND (c.valid_until IS NULL OR c.valid_until > moment);

    IF FOUND THEN
      RETURN data || jsonb_build_object(
        'server_time', moment,
        'next_transition', state->'next_transition'
      );
    END IF;

    -- Build only after the cache miss is confirmed while holding the warmer lock.
    data := card_private.display_catalog_build_v24();
    valid := (data->>'next_transition')::timestamptz;

    -- Never publish a payload if catalog/visibility state changed while it was built.
    IF state->>'fingerprint' =
       card_private.ops_admin_read_card_visibility_public_status_v150()->>'fingerprint'
       AND (valid IS NULL OR valid > clock_timestamp()) THEN
      INSERT INTO card_private.display_response_cache_v24
        (id, fingerprint, payload, valid_until)
      VALUES
        (true, state->>'fingerprint', data, valid)
      ON CONFLICT (id) DO UPDATE
        SET fingerprint = EXCLUDED.fingerprint,
            payload = EXCLUDED.payload,
            valid_until = EXCLUDED.valid_until;

      moment := clock_timestamp();
      state := card_private.ops_admin_read_card_visibility_public_status_v150();

      SELECT c.payload INTO data
        FROM card_private.display_response_cache_v24 c
       WHERE c.id
         AND c.fingerprint = state->>'fingerprint'
         AND (c.valid_until IS NULL OR c.valid_until > moment);

      IF FOUND THEN
        RETURN data || jsonb_build_object(
          'server_time', moment,
          'next_transition', state->'next_transition'
        );
      END IF;
    END IF;
  END LOOP;

  RAISE EXCEPTION '公開カタログの更新が続いています。時間をおいて、もう一度お試しください。'
    USING ERRCODE = 'PT503';
END;
$function$;
COMMIT;
