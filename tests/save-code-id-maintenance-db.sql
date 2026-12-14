-- Administrative integration test. Temporary control changes are rolled back
-- inside the exception block. No user records or QR contents are read or written.
DO $test$
DECLARE
  controls_before jsonb;
  old_claims text := current_setting('request.jwt.claims', true);
  old_sub text := current_setting('request.jwt.claim.sub', true);
  old_role text := current_setting('request.jwt.claim.role', true);
  test_user uuid := '00000000-0000-4000-8000-000000000005';
  missing_id uuid := '00000000-0000-4000-8000-000000000006';
  denied_anonymous boolean := false;
  denied_maintenance boolean := false;
  normal_available boolean := false;
  validated_input boolean := false;
  rejected_missing_target boolean := false;
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users WHERE id = test_user)
     OR EXISTS (SELECT 1 FROM public.card_save_codes WHERE id = missing_id) THEN
    RAISE EXCEPTION 'Synthetic test identifiers are already used';
  END IF;
  SELECT to_jsonb(c) INTO STRICT controls_before
  FROM public.card_site_controls c WHERE id = 1;

  PERFORM set_config('request.jwt.claims', '{}', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', 'anon', true);
  BEGIN
    PERFORM public.card_save_code_id(missing_id, 'security-test');
  EXCEPTION WHEN SQLSTATE '42501' THEN
    denied_anonymous := SQLERRM = 'ログインしてください';
  END;
  IF NOT denied_anonymous THEN RAISE EXCEPTION 'Anonymous guard failed'; END IF;

  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', test_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', test_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  BEGIN
    UPDATE public.card_site_controls SET maintenance_enabled = true WHERE id = 1;
    BEGIN
      PERFORM public.card_save_code_id(missing_id, NULL);
    EXCEPTION WHEN SQLSTATE '42501' THEN
      denied_maintenance := SQLERRM = 'CARD_ALBUM_MAINTENANCE';
    END;
    IF NOT denied_maintenance THEN RAISE EXCEPTION 'Maintenance guard failed'; END IF;

    UPDATE public.card_site_controls SET maintenance_enabled = false WHERE id = 1;
    normal_available := public.card_album_available();
    IF normal_available THEN
      BEGIN
        PERFORM public.card_save_code_id(missing_id, NULL);
      EXCEPTION WHEN SQLSTATE 'P0001' THEN
        validated_input := SQLERRM = 'IDを確認してください';
      END;
      BEGIN
        PERFORM public.card_save_code_id(missing_id, 'security-test');
      EXCEPTION WHEN SQLSTATE 'P0001' THEN
        rejected_missing_target := SQLERRM = '登録情報が見つかりません';
      END;
      IF NOT validated_input OR NOT rejected_missing_target THEN
        RAISE EXCEPTION 'Normal validation failed';
      END IF;
    END IF;
    RAISE EXCEPTION USING ERRCODE = 'PZ001', MESSAGE = 'Rollback temporary controls';
  EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
  END;

  IF controls_before IS DISTINCT FROM (SELECT to_jsonb(c) FROM public.card_site_controls c WHERE id = 1) THEN
    RAISE EXCEPTION 'Controls were not restored';
  END IF;
  PERFORM set_config('request.jwt.claims', coalesce(old_claims, ''), true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(old_sub, ''), true);
  PERFORM set_config('request.jwt.claim.role', coalesce(old_role, ''), true);
  PERFORM set_config('card_security_test.result', jsonb_build_object(
    'anonymous_denied', denied_anonymous,
    'maintenance_denied', denied_maintenance,
    'normal_available', normal_available,
    'invalid_input_rejected', validated_input,
    'missing_target_rejected', rejected_missing_target,
    'controls_restored', true
  )::text, true);
END
$test$;
SELECT current_setting('card_security_test.result')::jsonb AS verification;
