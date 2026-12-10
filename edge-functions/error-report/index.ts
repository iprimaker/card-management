import {
  BodyTooLarge, cleanIP, identify, isSource, parseObject, rateDigest, readBody,
  relaySecret, requestIP, responseHeaders, verifySignature, albumPattern, userIDPattern,
} from "../_shared/relay.ts";
import type { Source } from "../_shared/relay.ts";
import { call, OPS, validateReport } from "../_shared/error-report.ts";

function classify(r: any) {
  const op = r.operation,
    c = r.upstream,
    s = r.status,
    h = r.stage;
  if (c === "invalid_credentials") return null;
  if (op === "bulk_partial") return "E-P2D8H6";
  if (op === "auth_token") {
    if (c === "user_banned") return "E-H6N2VP";
    if (c === "email_not_confirmed") return "E-9D5K7M";
    if (s === 429) return "E-4R9W6C";
    if (r.exception === "TimeoutError" || c === "57014") return "E-M8T3HX";
    if (s >= 500) return "E-7K4Q9D";
  }
  if (op === "auth_refresh") return "E-X9F6R2";
  if (op === "auth_logout") return "E-N2K8V4";
  if (
    s === 401 ||
    /^(session_expired|refresh_token_not_found|PGRST30[123])$/.test(c)
  )
    return "E-5W7M3H";
  if (s === 403 || c === "42501") return "E-V4M7K9";
  if (s === 404) return "E-8X2N5D";
  if (c === "40001") return /^card_admin_/.test(op) ? "E-7Q5C9T" : "E-7F2M9K";
  if (c === "57014" || r.exception === "TimeoutError") return "E-6H9Q2W";
  if (h === "storage") return "E-3P8Y5K";
  if (h === "resource") return "E-W6P2R8";
  if (h === "camera") return "E-K4W9P7";
  if (h === "image") return "E-R9H4Q2";
  if (h === "share") return "E-9M6F4C";
  // A filename identifies where a browser exception happened, not an API operation.
  // In particular, qr-tools.js also renders notices and account information.
  if (h === "runtime" && /^asset_/.test(op)) return "E-9X4W7N";
  if (op === "card_album_login_identifier") return "E-Q3X8F6";
  if (op === "card_album_my_id") return "E-6V2J9R";
  if (/site_status|maintenance|registration_status/.test(op)) return "E-7N3F5X";
  if (/invitation|invite/.test(op)) return "E-6T4Q9H";
  if (op === "auth_signup") return "E-3K9R7V";
  if (/reservation|reserve/.test(op)) return "E-9P4N6T";
  if (/share_read/.test(op)) return "E-X7N2H9";
  if (/share/.test(op))
    return /issue|revoke|delete/.test(op) ? "E-3W8K5R" : "E-T4V9D6";
  if (/trade/.test(op)) return "E-6C5P8M";
  if (/contact_submit|contact_send/.test(op)) return "E-C3H9K5";
  if (/contact|notification|announcement|registration_feed/.test(op))
    return "E-6P8W2D";
  if (/qr|save_code/.test(op)) return "E-N7Q3C9";
  if (/favorite/.test(op)) return "E-H3X9P6";
  if (op === "card_quantity_set_once" || /change_quantity|clear_quantity|ownership.*save|ownership.*set/.test(op))
    return "E-8M4T7Q";
  if (/inventory|ownership/.test(op)) return "E-D9K5R3";
  if (/settings|display_/.test(op)) return "E-5N7C2V";
  if (/verse_catalog|verse_parts|verse_coordinates/.test(op)) return "E-2V8H6N";
  if (/catalog|visibility/.test(op)) return "E-P7C3W9";
  if (op === "admin_gateway") return "E-4N7X3Q";
  if (s === 0 && r.exception === "TypeError") return "E-C8R3T6";
  return "E-9X4W7N";
}
function legacyDatabases() {
  const entries = JSON.parse(Deno.env.get("REGISTRANT_DATABASES_JSON") || "[]");
  if (!Array.isArray(entries) || !entries.length || entries.length > 27)
    throw Error("REGISTRY_REQUIRED");
  const keys = new Set();
  for (const r of entries) {
    if (
      !/^(main|[A-Z])$/.test(r.key) ||
      keys.has(r.key) ||
      r.prefix !== (r.key === "main" ? "" : r.key) ||
      !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(r.url) ||
      r.url === OPS ||
      typeof r.serviceKey !== "string" ||
      !r.serviceKey ||
      r.serviceKey.startsWith("sb_publishable_")
    )
      throw Error("INVALID_REGISTRY");
    keys.add(r.key);
  }
  return entries;
}
const knownIdentity = new Set(["anonymous", "unverified", "verified", "administrator"]);

function relayIdentity(source: Source, payload: any) {
  const { identity, userID, albumID } = payload;
  if (!knownIdentity.has(identity)) throw Error("INVALID_IDENTITY");
  if (identity === "verified") {
    if (source === "operations" || typeof userID !== "string" || !userIDPattern.test(userID) ||
        typeof albumID !== "string" || !albumPattern.test(albumID)) throw Error("INVALID_IDENTITY");
    return { identity, userID, albumID: (source === "A" ? "A" : "") + albumID };
  }
  if (identity === "administrator") {
    if (source !== "operations" || typeof userID !== "string" || !userIDPattern.test(userID) || albumID !== null)
      throw Error("INVALID_IDENTITY");
    return { identity, userID, albumID: null };
  }
  if (userID !== null || albumID !== null) throw Error("INVALID_IDENTITY");
  return { identity, userID: null, albumID: null };
}

Deno.serve(async (request: Request) => {
  const relayed = request.headers.has("x-card-relay-source") ||
    request.headers.has("x-card-relay-time") || request.headers.has("x-card-relay-signature");
  const headers = responseHeaders(request, !relayed);
  if (!headers) return new Response(null, { status: 403 });
  if (request.method === "OPTIONS" && !relayed)
    return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return new Response(null, { status: 405, headers });
  if (!relayed && Deno.env.get("ERROR_REPORT_LEGACY_ENABLED") === "false")
    return new Response(null, { status: 410, headers });
  try {
    if (Deno.env.get("SUPABASE_URL") !== OPS) throw Error("OPERATIONS_ONLY");
    const bytes = await readBody(request);
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!key) throw Error("SERVER_KEY_REQUIRED");
    let database: string;
    let body: any;
    let ip: string;
    let verified: Awaited<ReturnType<typeof identify>> | undefined;
    let legacyRow: { url: string; serviceKey: string } | undefined;
    if (relayed) {
      const source = request.headers.get("x-card-relay-source");
      const time = request.headers.get("x-card-relay-time") || "";
      const signature = request.headers.get("x-card-relay-signature") || "";
      if (!isSource(source) || !/^\d{13}$/.test(time) || Math.abs(Date.now() - Number(time)) > 120000 ||
          !/^[a-f0-9]{64}$/.test(signature) || request.headers.has("Authorization"))
        return new Response(null, { status: 403, headers });
      const secret = relaySecret("CARD_DIAGNOSTIC_RELAY_KEY_" + source.toUpperCase());
      if (!await verifySignature(secret, source, time, bytes, signature))
        return new Response(null, { status: 403, headers });
      body = parseObject(bytes, ["report", "ip", "identity", "userID", "albumID"]);
      database = source;
      ip = cleanIP(body.ip);
      verified = relayIdentity(source, body);
    } else {
      body = parseObject(bytes, ["report", "database"]);
      const row = body.database === "operations"
        ? { key: "operations", url: OPS, serviceKey: key }
        : legacyDatabases().find((d: any) => d.key === body.database);
      if (!row) throw Error("INVALID_DATABASE");
      legacyRow = row;
      database = row.key;
      ip = requestIP(request);
    }
    const r = validateReport(body.report);
    const cause = classify(r);
    if (cause === null) return Response.json({ accepted: false }, { headers });
    const rateKey = await rateDigest(key, ip);
    const permit = await call(OPS, key, "/rest/v1/rpc/card_error_permit_v180", {
      p_rate_key: rateKey,
    });
    if (permit !== true) return Response.json({ accepted: false }, { headers });
    if (legacyRow) {
      verified = await identify(legacyRow.url, legacyRow.serviceKey,
        request.headers.get("Authorization") || "", database === "operations");
      if (verified.identity === "verified" && database !== "main")
        verified.albumID = database + verified.albumID;
    }
    if (!verified) throw Error("IDENTITY_REQUIRED");
    const { identity, userID, albumID } = verified;
    // Test markers are derived from verified identities on the server, never from browser input.
    const testAlbums = (Deno.env.get("ERROR_TEST_ALBUM_IDS") || "").split(",").map(s => s.trim()).filter(Boolean);
    const test_account = identity === "verified" && albumID !== null && testAlbums.includes(albumID);
    const result = await call(OPS, key, "/rest/v1/rpc/card_error_ingest_v180", {
      p_report: { ...r, telemetry: { ...r.telemetry, test_account } },
      p_cause: cause,
      p_identity_database: database,
      p_album_id: albumID,
      p_user_id: userID,
      p_identity_status: identity,
      p_rate_key: rateKey,
    });
    return Response.json(
      { accepted: result?.accepted === true, receipt: r.receipt },
      { headers },
    );
  } catch (error) {
    return Response.json({ accepted: false }, { status: error instanceof BodyTooLarge ? 413 : 400, headers });
  }
});

