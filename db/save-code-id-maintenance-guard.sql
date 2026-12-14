-- Applied to registrant main and A on 2026-12-15.
-- CREATE OR REPLACE preserves the existing owner and EXECUTE grants.
CREATE OR REPLACE FUNCTION public.card_save_code_id(p_id uuid, p_display_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'ログインしてください' USING ERRCODE = '42501';
  END IF;
  PERFORM public.card_album_assert_available();
  IF p_display_id IS NULL OR length(p_display_id) > 200 THEN
    RAISE EXCEPTION 'IDを確認してください';
  END IF;
  UPDATE public.card_save_codes
  SET encrypted_payload = card_private.qr_encrypt(
    card_private.qr_decrypt(encrypted_payload, user_id)
      || jsonb_build_object('display_id', btrim(p_display_id))
  )
  WHERE id = p_id AND user_id = auth.uid() AND series <> 'aikatsu';
  IF NOT FOUND THEN
    RAISE EXCEPTION '登録情報が見つかりません';
  END IF;
END
$function$;
