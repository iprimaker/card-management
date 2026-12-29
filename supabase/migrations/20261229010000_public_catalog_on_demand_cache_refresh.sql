-- Avoid brief public catalog PT503 windows after catalog/visibility transitions.
-- Reuse the same transaction advisory lock as catalog_warm_v24() so on-demand
-- generation cannot race the scheduled warmer. Never publish a stale fingerprint.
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

    data := card_private.display_catalog_build_v24();
    valid := (data->>'next_transition')::timestamptz;

    IF state->>'fingerprint' =
       card_private.ops_admin_read_card_visibility_public_status_v150()->>'fingerprint'
       AND (valid IS NULL OR valid > clock_timestamp()) THEN
      INSERT INTO card_private.display_response_cache_v24
        (id, fingerprint, payload, valid_until)
      VALUES (true, state->>'fingerprint', data, valid)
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
