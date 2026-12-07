CREATE OR REPLACE FUNCTION public.card_admin_error_records_v180(p_query text DEFAULT ''::text, p_database text DEFAULT 'all'::text, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb; total_count bigint;
BEGIN
 IF public.is_card_admin() IS NOT TRUE THEN RAISE EXCEPTION '管理者権限と二段階認証が必要です' USING ERRCODE='42501'; END IF;
 IF p_query IS NULL OR length(p_query)>100 OR p_database IS NULL OR p_database!~'^(all|operations|main|[A-Z])$' OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION '検索条件を確認してください' USING ERRCODE='22023'; END IF;
 SELECT count(*) INTO total_count FROM card_private.error_reports_v180 r WHERE r.expires_at>clock_timestamp()
 AND (p_database='all' OR r.identity_database=p_database)
 AND (p_query='' OR position(upper(btrim(p_query)) IN upper(r.receipt))>0 OR r.cause_code=upper(btrim(p_query)) OR r.album_id=upper(btrim(p_query)));
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.receipt),'[]'::jsonb) INTO result FROM (
  SELECT r.*,
 case when r.operation='runtime' and r.exception_name='TypeError' then '実行時エラー（原因未確定）'
      when r.operation='card_favorites' and r.telemetry->>'operation_kind'='read' then 'お気に入りの取得失敗'
      when c.title='通信失敗' then '通信応答未確認'
      else c.title end as title,
 case when r.operation='runtime' and r.exception_name='TypeError' then '実行時のTypeErrorです。通信由来かどうかは、この記録だけでは判断できません。'
      when r.operation='card_favorites' and r.telemetry->>'operation_kind'='read' then 'お気に入りの読み取り処理に失敗しました。保存の失敗を示す記録ではありません。'
      when c.title='通信失敗' then 'HTTP応答を取得できない通信例外です。回線・DNS・CORS・画面切替等の原因は未確定です。'
      else c.detail end as detail,c.remedy FROM card_private.error_reports_v180 r JOIN card_private.error_codes_v180 c ON c.code=r.cause_code
  WHERE r.expires_at>clock_timestamp() AND (p_database='all' OR r.identity_database=p_database)
  AND (p_query='' OR position(upper(btrim(p_query)) IN upper(r.receipt))>0 OR r.cause_code=upper(btrim(p_query)) OR r.album_id=upper(btrim(p_query)))
  ORDER BY r.created_at DESC,r.receipt LIMIT 50 OFFSET p_offset
 )x;
 RETURN jsonb_build_object('records',result,'total',total_count,'dictionary',(SELECT jsonb_agg(to_jsonb(c) ORDER BY c.code) FROM card_private.error_codes_v180 c),'retention_days',7);
END $function$
;

