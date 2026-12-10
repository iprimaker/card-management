const operations = new Set([
  "card_album_site_status",
  "card_emergency_update_status",
  "card_qr_priority_load",
  "card_qr_priority_save",
  "card_quantity_set_once",
  "card_system_notices_public",
  "card_visibility_courtesy_catalog_v1",
  "admin_gateway",
  "auth_logout",
  "auth_refresh",
  "auth_signup",
  "auth_token",
  "bulk_partial",
  "camera",
  "card_account_presence_touch",
  "card_admin_catalog_delete_v1",
  "card_admin_catalog_delete_v2",
  "card_admin_cleanup_save_v179",
  "card_admin_contact_",
  "card_admin_contact_delete",
  "card_admin_contact_list",
  "card_admin_contact_reply_delete",
  "card_admin_contact_reply_list",
  "card_admin_contact_reply_save",
  "card_admin_contact_status",
  "card_admin_contact_summary",
  "card_admin_database_traffic",
  "card_admin_delete_account",
  "card_admin_error_records_v180",
  "card_admin_guest_browse_save",
  "card_admin_import_cards",
  "card_admin_import_history",
  "card_admin_invitation_create",
  "card_admin_invitation_list",
  "card_admin_invitation_revoke",
  "card_admin_log",
  "card_admin_mfa_identity",
  "card_admin_pending_cards",
  "card_admin_primagi_user_counts",
  "card_admin_publish_pending",
  "card_admin_registration_capacity_get",
  "card_admin_registration_capacity_save",
  "card_admin_save_pending",
  "card_admin_set_maintenance",
  "card_admin_set_registration",
  "card_admin_set_registration_mode",
  "card_admin_shard_config_save_v1",
  "card_admin_shard_config_v1",
  "card_admin_usage",
  "card_admin_usage_details",
  "card_admin_users_",
  "card_admin_users_detail",
  "card_admin_users_fast_v1",
  "card_admin_users_filtered",
  "card_admin_users_presence",
  "card_admin_users_qr_filtered",
  "card_admin_users_shared_filtered",
  "card_admin_users_sorted",
  "card_admin_users_with_verse",
  "card_admin_verse_create_v1",
  "card_admin_verse_history",
  "card_admin_verse_list",
  "card_admin_verse_save",
  "card_album_change_quantity",
  "card_quantity_operation_status_v24",
  "card_album_change_quantity_once",
  "card_album_clear_quantity",
  "card_album_clear_quantity_once",
  "card_album_command_execute",
  "card_album_command_prepare",
  "card_album_delete_self",
  "card_album_display_load",
  "card_album_display_save",
  "card_album_ids",
  "card_album_invitation_claim",
  "card_album_list_text_preferences",
  "card_album_login_identifier",
  "card_album_maintenance_warning_schedule",
  "card_album_my_id",
  "card_album_ownership_image_settings",
  "card_album_registration_feed",
  "card_album_registration_status_v3",
  "card_album_reservation_v1",
  "card_album_reset_records",
  "card_album_set_favorite",
  "card_album_set_records",
  "card_album_set_trade_priority",
  "card_album_shard_status_v1",
  "card_album_share_delete",
  "card_album_share_issue",
  "card_album_share_notify",
  "card_album_share_read",
  "card_album_share_restore",
  "card_album_share_set_scope",
  "card_album_share_set_series",
  "card_album_share_settings",
  "card_album_shares",
  "card_album_touch_activity",
  "card_all_change_quantity",
  "card_all_change_quantity_once",
  "card_all_favorites",
  "card_all_ownership",
  "card_all_set_favorite",
  "card_announcements",
  "card_catalog",
  "card_catalog_overrides",
  "card_catalog_revision",
  "card_contact_replies",
  "card_contact_submit",
  "card_contacts",
  "card_favorites",
  "card_guest_browse_status",
  "card_id",
  "card_metadata_notes",
  "card_ops_registration_status_v150",
  "card_ownership",
  "card_personal_metadata",
  "card_primagi_catalog_counts",
  "card_private_qr",
  "card_qr_admin_global_settings_v150",
  "card_qr_admin_limit",
  "card_qr_admin_user_limit",
  "card_qr_admin_user_list",
  "card_qr_admin_user_settings",
  "card_qr_delete",
  "card_qr_delete_all",
  "card_qr_limit_notices",
  "card_qr_list",
  "card_qr_registered_list",
  "card_qr_save",
  "card_qr_status",
  "card_save_code_add",
  "card_save_code_birthday",
  "card_save_code_delete",
  "card_save_code_list",
  "card_save_codes",
  "card_trade_requests",
  "card_verse_catalog_cached",
  "card_verse_catalog_family_cached",
  "card_verse_catalog_related_count",
  "card_verse_change_quantity",
  "card_verse_change_quantity_once",
  "card_verse_coordinate_ownership",
  "card_verse_coordinates",
  "card_verse_favorites",
  "card_verse_my_inventory",
  "card_verse_ownership",
  "card_verse_parts",
  "card_verse_set_favorite",
  "card_visibility_display_catalog",
  "card_visibility_public_status",
  "file_load",
  "image_export",
  "other",
  "runtime",
  "share",
  "storage",
  "card_admin_maintenance_warning_save",
  "card_album_archive_summary_v181",
  "card_ops_admin_runtime_status_v147",
  "card_visibility_admin_save",
  "card_visibility_admin_state",
  "is_card_admin",
]);
export const OPS = "https://dwhlljqfredkiijrimwe.supabase.co";
const upstreams = new Set([
  "invalid_credentials",
  "user_banned",
  "email_not_confirmed",
  "unexpected_failure",
  "over_request_rate_limit",
  "over_email_send_rate_limit",
  "session_expired",
  "refresh_token_not_found",
  "refresh_token_already_used",
  "PGRST301",
  "PGRST302",
  "PGRST303",
  "PGRST202",
  "PGRST204",
  "PGRST000",
  "PGRST001",
  "PGRST002",
  "P0001",
  "CARD_CATALOG_NOT_FOUND",
  "42501",
  "40001",
  "23505",
  "23503",
  "22023",
  "42P01",
  "42703",
  "57014",
  "PT503",
  "53300",
  "57P01",
  "other",
  "",
]);
const exceptions = new Set([
  "",
  "Error",
  "TypeError",
  "SyntaxError",
  "AbortError",
  "TimeoutError",
  "NotAllowedError",
  "NotFoundError",
  "QuotaExceededError",
  "SecurityError",
  "AuthApiError",
  "AuthRetryableFetchError",
  "other",
]);
function cleanTelemetry(value: any) {
  if (value === undefined) return {};
  if (!value || Array.isArray(value) || typeof value !== "object") throw Error("INVALID_TELEMETRY");
  const allowed = ["duration_ms", "timeout_ms", "online", "visibility", "operation_kind", "abort_reason",
    "client_request_id", "server_request_id", "occurrences", "retry_count", "retry_outcome",
    "operation_id", "save_outcome", "first_seen", "last_seen"];
  if (Object.keys(value).some(k => !allowed.includes(k))) throw Error("INVALID_TELEMETRY");
  const bounded = (key: string, max: number) => {
    const n = value[key];
    if (!Number.isInteger(n) || n < 0 || n > max) throw Error("INVALID_TELEMETRY");
    return n;
  };
  if (typeof value.online !== "boolean" || !["visible", "hidden"].includes(value.visibility) ||
      !["read", "write", "auth", "static", "unknown"].includes(value.operation_kind) ||
      !["none", "timeout", "superseded", "cancelled"].includes(value.abort_reason) ||
      !["not_retried", "recovered", "failed"].includes(value.retry_outcome) ||
      typeof value.client_request_id !== "string" || typeof value.server_request_id !== "string" ||
      !/^(?:[0-9a-f-]{36})?$/i.test(value.client_request_id) ||
      !/^[A-Za-z0-9_-]{0,128}$/.test(value.server_request_id || "")) throw Error("INVALID_TELEMETRY");
  if (value.operation_id !== undefined &&
      (typeof value.operation_id !== "string" || !/^(?:[0-9a-f-]{36})?$/i.test(value.operation_id)))
    throw Error("INVALID_TELEMETRY");
  if (value.save_outcome !== undefined &&
      !["saved", "not_saved", "unconfirmed", "not_applicable"].includes(value.save_outcome))
    throw Error("INVALID_TELEMETRY");
  for (const key of ["first_seen", "last_seen"]) {
    if (value[key] !== undefined && (typeof value[key] !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value[key]) ||
        !Number.isFinite(Date.parse(value[key])))) throw Error("INVALID_TELEMETRY");
  }
  return {
    ...(value.operation_id === undefined ? {} : { operation_id: value.operation_id }),
    ...(value.save_outcome === undefined ? {} : { save_outcome: value.save_outcome }),
    ...(value.first_seen === undefined ? {} : { first_seen: value.first_seen }),
    ...(value.last_seen === undefined ? {} : { last_seen: value.last_seen }),
    duration_ms: bounded("duration_ms", 3600000), timeout_ms: bounded("timeout_ms", 3600000),
    online: value.online, visibility: value.visibility, operation_kind: value.operation_kind,
    abort_reason: value.abort_reason, client_request_id: value.client_request_id || "",
    server_request_id: value.server_request_id || "", occurrences: Math.max(1, bounded("occurrences", 10000)),
    retry_count: bounded("retry_count", 3), retry_outcome: value.retry_outcome };
}
export function validateReport(report: unknown) {
  if (!report || Array.isArray(report) || typeof report !== "object")
    throw Error("INVALID_BODY");
  const r = report as Record<string, unknown>;
  const { receipt, operation, stage, status, upstream, exception, version, target_database, telemetry } = r;
  if (
    Object.keys(r).some(key => ![
      "receipt", "operation", "stage", "status", "upstream", "exception",
      "version", "target_database", "telemetry",
    ].includes(key)) ||
    typeof receipt !== "string" || !/^E-[A-F0-9]{24}$/.test(receipt) ||
    typeof operation !== "string" || !(
      operations.has(operation) ||
      /^asset_(app|album|db_shards|common|public|contact|account_tools|image_export|image_share|qr_tools|qr_encoder|list|login|archive|qr|admin|admin_errors|admin_operations|admin_shards|operations_connection|private_qr_admin)_(js|css)_l[0-9]{1,7}_c[0-9]{1,7}$/.test(operation)
    ) ||
    typeof stage !== "string" || ![
      "request", "response", "feedback", "runtime", "resource", "share", "camera", "image", "storage",
    ].includes(stage) ||
    typeof status !== "number" || !Number.isInteger(status) || status < 0 || status > 599 ||
    typeof upstream !== "string" || !upstreams.has(upstream) ||
    typeof exception !== "string" || !exceptions.has(exception) ||
    typeof version !== "string" || !/^v[0-9]{1,5}(?:-?r[0-9]{1,5})?$/.test(version) ||
    typeof target_database !== "string" || !/^(operations|main|[A-Z]|unknown)$/.test(target_database)
  ) throw Error("INVALID_BODY");
  return {
    receipt, operation, stage, status, upstream, exception, version, target_database,
    telemetry: telemetry === undefined ? undefined : cleanTelemetry(telemetry),
  };
}
export async function call(
  url: string,
  key: string,
  path: string,
  body?: any,
  bearer?: string,
) {
  const headers: any = { apikey: key };
  if (bearer) headers.Authorization = bearer;
  else if (!key.startsWith("sb_secret_") && !key.startsWith("sb_publishable_"))
    headers.Authorization = "Bearer " + key;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(url + path, {
    method: body === undefined ? "GET" : "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw Error("UPSTREAM_FAILED");
  return response.json();
}

