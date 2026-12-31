const CARD_ERROR_OPERATIONS_V180 = [
  "card_album_archive_summary_v181",
  "card_qr_priority_load",
  "card_qr_priority_save",
  "card_system_notices_public",
  "card_quantity_set_once",
  "card_emergency_update_status",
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
  "card_album_extra_save",
  "card_album_extra_preferences",
  "card_album_preset_save",
  "card_album_preset_delete",
  "card_album_filter_presets",
  "card_album_ids",
  "card_album_invitation_claim",
  "card_album_list_text_preferences",
  "card_album_login_identifier",
  "card_album_maintenance_warning_schedule",
  "card_album_my_id",
  "card_album_ownership_image_settings",
  "card_album_registration_feed",
  "card_album_registration_notices_v182",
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
  "card_album_site_status",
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
];
/* Failure receipts only. No error messages, request bodies, URLs or credentials are stored. */
(() => {
  "use strict";
  if (window.CARD_DIAGNOSTICS) return;
  const operations = new Set(CARD_ERROR_OPERATIONS_V180);
  const readRPCs = new Set([
    "card_album_display_load", "card_qr_registered_list", "card_qr_list", "card_qr_status", "card_save_code_list",
    "card_visibility_public_status", "card_guest_browse_status", "card_album_site_status",
    "card_album_registration_feed",
    "card_album_registration_notices_v182",
    "card_qr_limit_notices",
    "card_contact_replies",
    "card_qr_priority_load",
    "card_system_notices_public",
    "card_emergency_update_status",
    "card_visibility_courtesy_catalog_v1",
    "card_quantity_operation_status_v24",
    "card_visibility_display_catalog",
    "card_album_maintenance_warning_schedule",
    "card_album_share_read",
    "card_album_login_identifier",
    "card_album_registration_status_v3",
    "card_album_shard_status_v1",
  "card_album_archive_summary_v181",
  "card_ops_admin_runtime_status_v147",
  "card_visibility_admin_state",
  "is_card_admin",
]);
  function isReadRequest(method,rpcName="",reservationRead=false){
    return reservationRead||["GET","HEAD"].includes(method)||!!(rpcName&&(readRPCs.has(rpcName)||
      /(?:_list|_status|_load|_count|_counts|_cached|_my_inventory|_my_id|_ownership|_favorites|_trade_requests)$/.test(rpcName)));
  }
  let leavingPage = false;
  window.addEventListener("pagehide", () => { leavingPage = true; });
  window.addEventListener("pageshow", () => { leavingPage = false; });
  const OPS = "https://dwhlljqfredkiijrimwe.supabase.co";
  const relays = new Map([
    ["main", ["https://lwbzwxoilpwouwnjgsed.supabase.co", "sb_publishable_jlUX1NvdSld0LhweVMuUBg_nKQZ_xPG"]],
    ["A", ["https://jalviddujtkkjniawytl.supabase.co", "sb_publishable_Q2Mvjn5JCjvA3ilgU1sSDQ_ZshVcevN"]],
    ["operations", [OPS, "sb_publishable_DI0p9r9UnHDZXryphpWCxg_ZhO8Bc8u"]],
  ]);
  const nativeFetch = window.fetch.bind(window),
    seen = new Map(),
    byReceipt = new Map(),
    transportReceipts = new WeakMap(),
    recent = [];
  const names = new Set([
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
  ]);
  const upstreams = new Set([
    "invalid_credentials",
    "user_banned",
    "email_not_confirmed",
    "unexpected_failure",
    "over_request_rate_limit",
    "over_email_send_rate_limit",
    "session_expired",
    "session_not_found",
    "user_not_found",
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
    "42883",
    "55P03",
    "PT503",
    "53300",
    "57P01",
  ]);
  let perMinute = 0,
    minute = 0;
  function transportException(error, signal) {
    if (signal?.aborted) {
      return signal.reason?.name === "TimeoutError" ? "TimeoutError" : "AbortError";
    }
    if (error?.name === "AbortError" || error?.name === "TimeoutError") return error.name;
    if (/^Request was aborted \(/i.test(error?.hint || "") ||
        /^AbortError:/i.test(error?.message || "")) return "AbortError";
    if (/^TimeoutError:/i.test(error?.message || "")) return "TimeoutError";
    if (/^(?:TypeError: )?(?:Failed to fetch|Load failed|NetworkError|Network request failed)/i.test(error?.message || ""))
      return "TypeError";
    return "";
  }
  const receiptPattern = /\bE-[A-F0-9]{24}\b/;
  function credentials(error) {
    return (
      error?.code === "invalid_credentials" ||
      /Invalid login credentials|ID(?:または|か)パスワードが(?:異なります|正しくありません)/i.test(
        typeof error === "string" ? error : error?.message || "",
      )
    );
  }
  function tokenClaims(bearer, source) {
    if (!/^Bearer eyJ[A-Za-z0-9_.-]{10,8189}$/.test(bearer)) return null;
    try {
      const claims = JSON.parse(atob(bearer.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      const url = relays.get(source)?.[0];
      return url && claims.iss === url + "/auth/v1" && claims.role === "authenticated" ? claims : null;
    } catch {
      return null;
    }
  }
  function identity(context) {
    const cfg = window.APP_CONFIG || {};
    const host = window.CARD_SHARE_HOST || window.CARD_CONTACT_HOST || window.CARD_VISIBILITY_ADMIN_HOST;
    const session = host?.session?.();
    const selected = cfg.operationsAdmin ? "operations" : window.CARD_DB?.key || "main";
    const requestBearer = context.bearer || "";
    const requestClaims = tokenClaims(requestBearer, context.target);
    // A request token can only return to its own project's relay.
    if (requestClaims && (context.target !== "operations" || cfg.operationsAdmin)) {
      return { database: context.target, bearer: requestBearer, scope: requestClaims.sub || "anonymous" };
    }
    const bearer = session?.access_token ? "Bearer " + session.access_token : "";
    return {
      database: selected,
      bearer: tokenClaims(bearer, selected) ? bearer : "",
      scope: session?.user?.id || "anonymous",
    };
  }
  function target(url) {
    if (url.origin === OPS) return "operations";
    if (url.origin === "https://lwbzwxoilpwouwnjgsed.supabase.co")
      return "main";
    if (url.origin === window.APP_CONFIG?.supabaseUrl)
      return window.CARD_DB?.key || "main";
    if (url.origin === "https://jalviddujtkkjniawytl.supabase.co") return "A";
    return "unknown";
  }
  function getReceipt() {
    const b = new Uint8Array(12);
    crypto.getRandomValues(b);
    return (
      "E-" +
      Array.from(b, (n) => n.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase()
    );
  }
  const assetPattern =
    /^asset_(app|album|db_shards|common|public|contact|account_tools|image_export|image_share|qr_tools|qr_encoder|list|login|archive|qr|admin|admin_errors|admin_operations|admin_shards|operations_connection|private_qr_admin)_(js|css)_l[0-9]{1,7}_c[0-9]{1,7}$/;
  const allowedOperation = (value) =>
    operations.has(value) || assetPattern.test(value || "");
  function assetOperation(path, line = 0, column = 0) {
    try {
      const name = new URL(path, location.href).pathname
        .split("/")
        .at(-1)
        .replace(/[-.]/g, "_");
      const value =
        "asset_" +
        name +
        "_l" +
        Math.max(0, Math.min(9999999, Number(line) || 0)) +
        "_c" +
        Math.max(0, Math.min(9999999, Number(column) || 0));
      return assetPattern.test(value) ? value : "runtime";
    } catch {
      return "runtime";
    }
  }
  // Enable only after all upstream telemetry validators accept the field.
  let assetTelemetryEnabled = false;
  const assetBuildPattern = /^v[0-9]{1,5}(?:-?r[0-9]{1,5})?$/;
  function assetBuild(url, operation) {
    if (!assetPattern.test(operation || "")) return "";
    const fromURL = raw => {
      try {
        const address = new URL(raw, location.href);
        if (address.origin !== location.origin) return "";
        const version = address.searchParams.get("v");
        return assetBuildPattern.test(version || "") ? version : "";
      } catch { return ""; }
    };
    const direct = url && fromURL(url);
    if (direct) return direct;
    const match = /^asset_(.+)_(js|css)_l\d+_c\d+$/.exec(operation);
    if (!match) return "";
    const filename = match[1].replace(/_/g, "-") + "." + match[2];
    const versions = new Set([...document.querySelectorAll("script[src],link[href]")].map(node => {
      try {
        const address = new URL(node.src || node.href, location.href);
        return address.pathname.split("/").at(-1) === filename ? fromURL(address.href) : "";
      } catch { return ""; }
    }).filter(Boolean));
    return versions.size === 1 ? [...versions][0] : "";
  }
  function expectedLocalLogout(operation, scope, status, code) {
    return operation === "auth_logout" && scope === "local" &&
      [401, 403, 404].includes(status) &&
      ["user_not_found","session_not_found","session_expired"].includes(code);
  }
  function sendReport(record, who) {
    const relay = relays.get(who.database);
    if (!relay) return;
    const currentMinute = Math.floor(Date.now() / 60000);
    if (currentMinute !== minute) {
      minute = currentMinute;
      perMinute = 0;
    }
    if (++perMinute > 10) return;
    const [url, key] = relay;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 22000);
    return nativeFetch(url + "/functions/v1/error-report-relay", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        ...(who.bearer ? { Authorization: who.bearer } : {}),
      },
      body: JSON.stringify({ report: assetTelemetryEnabled ? record :
        {...record, telemetry: Object.fromEntries(Object.entries(record.telemetry || {}).filter(([key]) => key !== "asset_build"))} }),
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
      keepalive: true,
      redirect: "error",
    })
      .then(response => response.body?.cancel().catch(() => {}))
      .catch(() => {})
      .finally(() => clearTimeout(timer));
  }
  function flush(entry) {
    clearTimeout(entry.timer);
    entry.timer = null;
    entry.flushAt = 0;
    if (!entry.dirty) return;
    entry.dirty = false;
    entry.delivery=Promise.resolve(entry.delivery).catch(()=>{}).then(()=>sendReport(entry.record,entry.who));
  }
  function changed(entry, delay = 60000) {
    entry.dirty = true;
    const flushAt = Date.now() + delay;
    if (!entry.timer || flushAt < entry.flushAt) {
      clearTimeout(entry.timer);
      entry.flushAt = flushAt;
      entry.timer = setTimeout(() => flush(entry), delay);
    }
  }
  function retryOutcome(receipt, count, outcome) {
    if (!["recovered", "failed"].includes(outcome)) return;
    const entry=byReceipt.get(receipt);
    if (!entry) return;
    entry.record.telemetry.retry_count = Math.max(0, Math.min(3, count | 0));
    entry.record.telemetry.retry_outcome = outcome;
    changed(entry, 1500);
  }
  window.addEventListener("pagehide", () => { for (const entry of byReceipt.values()) flush(entry); });
  function report(error, context = {}) {
    try {
      if (
        credentials(error) ||
        window.CARD_ERROR?.isExpected?.(error) ||
        error?.message === "CARD_ALBUM_MAINTENANCE"
      )
        return null;
      const existing = receiptPattern.exec(
        typeof error === "string" ? error : error?.card_receipt || error?.message || "",
      );
      if (existing) return existing[0];
      if (transportException(error, context.signal) === "AbortError") return null;
      const who = identity(context);
      const up = upstreams.has(error?.code) ? error.code : "",
        status = Number(
          error?.status || error?.statusCode || context.status || 0,
        );
      const exception = names.has(error?.name)
        ? error.name
        : error?.name
          ? "other"
          : "";
      const candidates = [
        ...new Set(
          recent
            .filter(
              (r) =>
                Date.now() - r.time < 10000 &&
                r.scope === who.scope &&
                r.database === who.database &&
                (!up || r.upstream === up) &&
                (!status || r.status === status),
            )
            .map((r) => r.receipt),
        ),
      ];
      if (!context.operation && candidates.length === 1 && (up || status)) {
        return candidates[0];
      }
      const operation = allowedOperation(context.operation)
        ? context.operation
        : "other";
      const stage = [
        "request",
        "response",
        "feedback",
        "runtime",
        "resource",
        "share",
        "camera",
        "image",
        "storage",
      ].includes(context.stage)
        ? context.stage
        : "feedback";
      const record = {
        operation,
        stage,
        status:
          Number.isInteger(status) && status >= 0 && status <= 599 ? status : 0,
        upstream: up,
        exception,
        version: /^v[0-9]{1,5}(?:-?r[0-9]{1,5})?$/.test(window.CARD_BUILD || "") ? window.CARD_BUILD : "v0",
        target_database: context.target || "unknown",
      };
      // Timing and network state must not split the same failure into separate groups.
      const telemetry = context.telemetry || {};
      const operationID = /^[0-9a-f-]{36}$/i.test(telemetry.operation_id || "") ? telemetry.operation_id : "";
      const loadedAsset = assetPattern.test(operation) ? assetBuild(context.assetURL, operation) : "";
      const dedup = JSON.stringify([who.database, who.scope, record, operationID, telemetry.operation_kind || "unknown", loadedAsset]);
      record.telemetry = {
        ...(loadedAsset ? {asset_build: loadedAsset} : {}),
        duration_ms: Math.max(0, Math.min(3600000, Math.round(Number(telemetry.duration_ms) || 0))),
        timeout_ms: Math.max(0, Math.min(3600000, Math.round(Number(telemetry.timeout_ms) || 0))),
        duration_known: Number.isFinite(telemetry.duration_ms)&&telemetry.duration_ms>=0,
        timeout_known: Number.isFinite(telemetry.timeout_ms)&&telemetry.timeout_ms>0,
        online: navigator.onLine !== false,
        visibility: document.hidden ? "hidden" : "visible",
        operation_kind: ["read", "write", "auth", "static"].includes(telemetry.operation_kind) ? telemetry.operation_kind : stage === "resource" ? "static" : "unknown",
        abort_reason: ["timeout", "superseded", "cancelled"].includes(telemetry.abort_reason) ? telemetry.abort_reason : "none",
        client_request_id: /^[0-9a-f-]{36}$/i.test(telemetry.client_request_id || "") ? telemetry.client_request_id : "",
        server_request_id: /^[A-Za-z0-9_-]{1,128}$/.test(telemetry.server_request_id || "") ? telemetry.server_request_id : "",
        operation_id: operationID,
        save_outcome: telemetry.operation_kind === "write" &&
          !["card_account_presence_touch", "card_album_touch_activity"].includes(operation) ? "unconfirmed" : "not_applicable",
        first_seen: new Date().toISOString(), last_seen: new Date().toISOString(),
        occurrences: 1, retry_count: 0, retry_outcome: "not_retried",
      };
      if(context.stage==="response"&&!status){
        const transport=context.signal&&transportReceipts.get(context.signal);
        if(transport&&transport.operation===operation&&transport.target===record.target_database&&transport.scope===who.scope)return transport.receipt;
        // Without a shared signal, only pair a unique, very recent request
        // failure with the same account, shard, operation and operation ID.
        const matches=[...new Set(recent.filter(r=>Date.now()-r.time<2000&&r.scope===who.scope&&r.database===who.database&&r.operation===operation&&r.target_database===record.target_database&&r.stage==="request"&&(r.telemetry?.operation_id||"")===operationID).map(r=>r.receipt))];
        if(matches.length===1)return matches[0];
      }
      const previous = telemetry.operation_kind==="write"&&!operationID ? null : seen.get(dedup);
      if (previous && Date.now() - previous.time < 60000 &&
          previous.record.telemetry.retry_outcome==="not_retried" &&
          !["saved","not_saved"].includes(previous.record.telemetry.save_outcome)) {
        previous.record.telemetry.occurrences = Math.min(10000, previous.record.telemetry.occurrences + 1);
        previous.record.telemetry.last_seen = new Date().toISOString();
        // Preserve a matched pair when an earlier occurrence had no server request ID.
        if (!previous.record.telemetry.server_request_id && record.telemetry.server_request_id) {
          previous.record.telemetry.server_request_id = record.telemetry.server_request_id;
          previous.record.telemetry.client_request_id = record.telemetry.client_request_id;
        }
        changed(previous);
        return previous.receipt;
      }
      const receipt = getReceipt();
      record.receipt = receipt;
      const created={receipt,time:Date.now(),record,who,dirty:false,timer:null,delivery:null};
      seen.set(dedup,created);byReceipt.set(receipt,created);
      if(seen.size>100)seen.delete(seen.keys().next().value);
      if(byReceipt.size>200){const oldest=byReceipt.keys().next().value;flush(byReceipt.get(oldest));byReceipt.delete(oldest);}
      recent.push({
        ...record,
        scope: who.scope,
        database: who.database,
        time: Date.now(),
      });
      if (recent.length > 30) recent.shift();
      const entry = seen.get(dedup);
      entry.record = record;
      entry.who = who;
      entry.delivery=sendReport(record,who);
      return receipt;
    } catch {
      return null;
    }
  }
  function feedback(error) {
    if (credentials(error) || window.CARD_ERROR?.isExpected?.(error))
      return null;
    const text = typeof error === "string" ? error : error?.message || "";
    const existing = receiptPattern.exec(error?.card_receipt || text);
    if (existing) return existing[0];
    if (
      typeof error === "string" && !/画像|image|canvas|blob|カメラ|camera|localStorage|sessionStorage/.test(text)
    )
      return null;
    const stage = /画像|image|canvas|blob/i.test(text)
      ? "image"
      : /カメラ|camera/i.test(text)
        ? "camera"
        : /localStorage|sessionStorage|保存機能/.test(text)
          ? "storage"
          : "feedback";
    return report(error, { stage, operation:stage==="image"?"image_export":stage==="camera"?"camera":stage==="storage"?"storage":undefined });
  }
  async function smallError(response) {
    const clone = response.clone(),
      reader = clone.body?.getReader();
    if (!reader) return null;
    let text = "",
      size = 0;
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 8192) {
          void reader.cancel();
          return null;
        }
        text += decoder.decode(value, { stream: true });
      }
      const data = JSON.parse(text);
      return data && typeof data === "object" && !Array.isArray(data)
        ? data
        : null;
    } catch {
      return null;
    }
  }
  window.fetch = async function (input, options = {}) {
    let url,
      operation = "",
      bearer = "";
    try {
      url = new URL(
        typeof input === "string" || input instanceof URL ? input : input.url,
        location.href,
      );
      if (
        url.protocol !== "https:" ||
        !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) ||
        /\/error-report(?:-relay)?$/.test(url.pathname)
      )
        return nativeFetch(input, options);
      const last = url.pathname.split("/").at(-1);
      if (url.pathname.startsWith("/auth/v1/"))
        operation =
          last === "token"
            ? url.searchParams.get("grant_type") === "refresh_token"
              ? "auth_refresh"
              : "auth_token"
            : last === "signup"
              ? "auth_signup"
              : last === "logout"
                ? "auth_logout"
                : "other";
      else if (url.pathname.includes("/functions/v1/"))
        operation = last === "admin-databases" ? "admin_gateway" : "other";
      else if (url.pathname.startsWith("/rest/v1/"))
        operation = operations.has(last) ? last : "other";
      else return nativeFetch(input, options);
      bearer =
        new Headers(
          options.headers ||
            (typeof input === "object" ? input.headers : undefined),
        ).get("Authorization") || "";
    } catch {
      return nativeFetch(input, options);
    }
    const began = performance.now();
    let operationID = "";
    try {
      if (typeof options.body === "string" &&
          (operation.endsWith("_once") || operation === "card_quantity_operation_status_v24"))
        operationID = JSON.parse(options.body).p_operation_id || "";
    } catch {}
    const clientRequestID = crypto.randomUUID();
    const method = (options.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    let reservationRead = false;
    try { reservationRead = operation === "card_album_reservation_v1" && typeof options.body === "string" && JSON.parse(options.body).p_issue === false; } catch {}
    const isRead=isReadRequest(method,url.pathname.startsWith("/rest/v1/rpc/")?url.pathname.split("/").at(-1):"",reservationRead);
    const signal = options.signal ?? (input instanceof Request ? input.signal : null);
    const telemetry = (response) => ({
      duration_ms: performance.now() - began,
      timeout_ms: window.CARD_NETWORK?.timeoutFor(signal) || Number(signal?.reason?.timeoutMs) || 0,
      operation_kind: url.pathname.startsWith("/auth/v1/") ? "auth" : isRead ? "read" : "write",
      operation_id: operationID,
      abort_reason: signal?.aborted ? (signal.reason?.name === "TimeoutError" ? "timeout" :
        signal.reason?.message === "CardAlbumSuperseded" ? "superseded" : "cancelled") : "none",
      client_request_id: clientRequestID,
      server_request_id: response?.headers.get("sb-request-id") || response?.headers.get("x-request-id") || "",
    });
    try {
      const response = await nativeFetch(input, options);
      try{recordMetric(operation,telemetry(response).operation_kind,response.ok,performance.now()-began);}catch{}
      try {
        if (!response.ok) {
          const data = await smallError(response);
          const rawCode = data?.code || data?.error_code || data?.error;
          // Map only a known, fixed server message; never send arbitrary error text.
          const missingCard = rawCode === "P0001" && data?.message === "カード情報が見つかりません" &&
            /^card_album_(?:change|clear)_quantity(?:_once)?$/.test(operation);
          const code = missingCard ? "CARD_CATALOG_NOT_FOUND" : upstreams.has(rawCode) ? rawCode : "";
          if (
            expectedLocalLogout(operation, url.searchParams.get("scope"), response.status, code) ||
            code === "invalid_credentials" ||
            data?.message === "Invalid login credentials" ||
            data?.error_description === "Invalid login credentials" ||
            data?.message === "CARD_ALBUM_MAINTENANCE" ||
            window.CARD_ERROR?.isExpected?.(data)
          )
            return response;
          const originalReceipt = receiptPattern.exec(data?.card_receipt || data?.message || "")?.[0];
          const receipt = originalReceipt || report(
            { code, status: response.status },
            { operation, stage: "response", target: target(url), bearer, telemetry: telemetry(response) },
          );
          if (data && receipt) {
            const headers = new Headers(response.headers);
            headers.delete("Content-Length");
            headers.delete("Content-Encoding");
            headers.set("Content-Type", "application/json");
            const message =
              "操作を完了できませんでした。 エラーコード：" + receipt;
            return new Response(
              JSON.stringify({
                code: code || "other",
                error_code: code || "other",
                error: code || "other",
                message,
                msg: message,
                error_description: message,
                details: null,
                hint: null,
                card_receipt: receipt,
                card_auth_invalid: response.status === 401 || (code === "42501" &&
                  ["認証が必要です", "認証セッションが無効です"].includes(String(data.message || "").trim())),
              }),
              {
                status: response.status,
                statusText: response.statusText,
                headers,
              },
            );
          }
        }
      } catch {
        /* Reporting must never replace a valid fetch response with an exception. */
      }
      return response;
    } catch (error) {
      const name = transportException(error, signal) || error?.name;
      if(name!=="AbortError")try{recordMetric(operation,telemetry().operation_kind,false,performance.now()-began);}catch{}
      if (name !== "AbortError" && (!leavingPage || name === "TimeoutError")) {
        const receipt = report({ name, code: error?.code }, {
          operation,
          stage: "request",
          target: target(url),
          bearer,
          signal,
          telemetry: telemetry(),
        });
        try {
          if(receipt&&error)error.card_receipt=receipt;
          if(receipt&&signal){const who=identity({bearer,target:target(url)});transportReceipts.set(signal,{receipt,operation,target:target(url),scope:who.scope});}
        }catch{}
      }
      throw error;
    }
  };
  window.addEventListener("unhandledrejection", (e) => {
    if (e.reason?.name !== "AbortError")
      report(e.reason, { operation: "runtime", stage: "runtime" });
  });
  window.addEventListener(
    "error",
    (e) => {
      if (e.target?.dataset?.cardAssetManaged === "true") return;
      if (e.target && ["SCRIPT", "LINK"].includes(e.target.tagName))
        report(null, {
          operation: assetOperation(e.target.src || e.target.href), assetURL: e.target.src || e.target.href,
          stage: "resource",
        });
      else if (e.error || e.filename) {
        // Browser cross-origin script errors may hide Error objects. Record
        // only the already-allowlisted asset and coordinate, not message/stack.
        report(e.error || {name:"Error"}, {
          operation: assetOperation(e.filename, e.lineno, e.colno), assetURL: e.filename,
          stage: "runtime",
        });
      }
    },
    true,
  );
  const aggregate=new Map();
  function recordMetric(operation,kind,ok,ms){
    const key=operation+"|"+kind;
    if(!aggregate.has(key)&&aggregate.size>=200)aggregate.delete(aggregate.keys().next().value);
    const m=aggregate.get(key)||{operation,kind,success:0,failure:0,total_ms:0};
    m[ok?"success":"failure"]++;m.total_ms+=Math.round(Math.max(0,ms));aggregate.set(key,m);
  }
  const clients = new WeakMap(),
    queries = new WeakMap();
  function wrapQuery(query, operation, origin, operationID = "", rpcName = "", reservationRead = false) {
    if (!query || typeof query.then !== "function") return query;
    if (queries.has(query)) return queries.get(query);
    let flight;
    const run = () => {
      const began = performance.now();
      const clientRequestID = crypto.randomUUID();
      return (flight ||= Promise.resolve(query).then((result) => {
        if (
          !result?.error ||
          receiptPattern.test(result.error.card_receipt || result.error.message || "") ||
          (leavingPage && result.status === 0 && transportException(result.error, query.signal) !== "TimeoutError") ||
          transportException(result.error, query.signal) === "AbortError" ||
          credentials(result.error) ||
          result.error.message === "CARD_ALBUM_MAINTENANCE"
        )
          return result;
        const name = result.status === 0
          ? transportException(result.error, query.signal)
          : "";
        const receipt = report(name ? { ...result.error, name } : result.error, {
          status: result.status,
          operation,
          stage: "response",
          signal: query.signal,
          target: target(new URL(query.url || origin)),
          telemetry: {
            duration_ms: performance.now() - began,
            timeout_ms: window.CARD_NETWORK?.timeoutFor(query.signal) || Number(query.signal?.reason?.timeoutMs) || 0,
            abort_reason:query.signal?.aborted?(query.signal.reason?.name==="TimeoutError"?"timeout":query.signal.reason?.message==="CardAlbumSuperseded"?"superseded":"cancelled"):"none",
            client_request_id: clientRequestID,
            operation_id: operationID,
            operation_kind: isReadRequest(query.method,rpcName,reservationRead)?"read":"write",
          },
        });
        if (!receipt) return result;
        return {
          ...result,
          error: {
            ...result.error,
            message: "操作を完了できませんでした。 エラーコード：" + receipt,
            details: null,
            hint: null,
            card_receipt: receipt,
          },
        };
      }));
    };
    const proxy = new Proxy(query, {
      get(object, key) {
        if (key === "then") return (yes, no) => run().then(yes, no);
        if (key === "catch") return (no) => run().catch(no);
        if (key === "finally") return (done) => run().finally(done);
        const value = object[key];
        return typeof value === "function"
          ? (...args) => wrapQuery(value.apply(object, args), operation, origin, operationID, rpcName, reservationRead)
          : value;
      },
    });
    queries.set(query, proxy);
    return proxy;
  }
  function wrapClient(client, origin) {
    if (clients.has(client)) return clients.get(client);
    const proxy = new Proxy(client, {
      get(object, key) {
        if (key === "rpc")
          return (name, ...args) =>
            wrapQuery(
              object.rpc(name, ...args),
              operations.has(name) ? name : "other",
              origin,
              name.endsWith("_once") || name === "card_quantity_operation_status_v24"
                ? args[0]?.p_operation_id
                : "",
              name,
              name === "card_album_reservation_v1" && args[0]?.p_issue === false,
            );
        if (key === "from")
          return (name) => {
            const builder = object.from(name);
            // Routed catalog builders expose a frozen, read-only select method.
            // A facade avoids Proxy invariants on non-configurable properties.
            return new Proxy(Object.create(null), {
              get(_facade, method) {
                const table = builder;
                const value = table[method];
                return typeof value === "function"
                  ? (...args) =>
                      wrapQuery(
                        value.apply(table, args),
                        operations.has(name) ? name : "other",
                        origin,
                      )
                  : value;
              },
            });
          };
        const value = object[key];
        return typeof value === "function" ? value.bind(object) : value;
      },
    });
    clients.set(client, proxy);
    return proxy;
  }
  function saveOutcome(error,outcome){
    if(!["saved","not_saved","unconfirmed"].includes(outcome))return;
    const receipt=receiptPattern.exec(error?.card_receipt||error?.message||"")?.[0];
    const entry=byReceipt.get(receipt);
    if(entry?.record.telemetry.operation_kind!=="write")return;
    entry.record.telemetry.save_outcome=outcome;changed(entry,1500);
  }
  function quantityOutcome(id, outcome) {
    if (!["saved", "not_saved", "unconfirmed"].includes(outcome)) return;
    for (const entry of byReceipt.values()) {
      if (entry.record.telemetry.operation_id !== id ||
          entry.record.telemetry.operation_kind !== "write") continue;
      entry.record.telemetry.save_outcome = outcome;
      changed(entry, 1500);
    }
  }
  function assetFailure(url, error, duration, timeout) {
    return report(error, {operation: assetOperation(url), assetURL: url, stage: "resource", telemetry: {
      duration_ms: duration, timeout_ms: timeout, operation_kind: "static",
      abort_reason: error?.name === "TimeoutError" ? "timeout" : "none",
    }});
  }
  async function responseError(response) {
    const data = await smallError(response);
    const receipt = receiptPattern.exec(data?.card_receipt || data?.message || "")?.[0];
    return {status: response.status,
      ...(upstreams.has(data?.code) ? {code: data.code} : {}),
      ...(receipt ? {card_receipt: receipt} : {})};
  }
  window.CARD_DIAGNOSTICS = Object.freeze({ report, feedback, wrapClient, retryOutcome, quantityOutcome, saveOutcome, assetFailure, responseError,
    setAssetTelemetryEnabled(value) { assetTelemetryEnabled = value === true; },
    localMetrics:()=>[...aggregate.values()].map(v=>({...v})) });
})();
