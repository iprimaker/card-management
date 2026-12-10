import { call, OPS } from "./error-report.ts";

export const sources = {
  main: "https://lwbzwxoilpwouwnjgsed.supabase.co",
  A: "https://jalviddujtkkjniawytl.supabase.co",
  operations: OPS,
} as const;
export type Source = keyof typeof sources;
export const isSource = (key: unknown): key is Source =>
  typeof key === "string" && Object.hasOwn(sources, key);

const encoder = new TextEncoder();
export const userIDPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const albumPattern = /^[A-HJ-NP-Z0-9]{12}$/;
type Identity = { identity: string; userID: string | null; albumID: string | null };

export async function identify(url: string, key: string, bearer: string, operations: boolean): Promise<Identity> {
  if (!/^Bearer [A-Za-z0-9_.-]{10,8192}$/.test(bearer))
    return { identity: "anonymous", userID: null, albumID: null };
  try {
    const user = await call(url, key, "/auth/v1/user", undefined, bearer);
    if (typeof user?.id !== "string" || !userIDPattern.test(user.id)) throw Error("INVALID_IDENTITY");
    if (operations) {
      const admin = await call(url, key, "/rest/v1/rpc/card_ops_gateway_authorize_v148", {}, bearer);
      if (admin?.actor !== user.id) throw Error("ADMIN_REQUIRED");
      return { identity: "administrator", userID: user.id, albumID: null };
    }
    const album = await call(url, key, "/rest/v1/rpc/card_album_my_id", {}, bearer);
    if (typeof album !== "string" || !albumPattern.test(album)) throw Error("INVALID_ALBUM");
    return { identity: "verified", userID: user.id, albumID: album };
  } catch {
    return { identity: "unverified", userID: null, albumID: null };
  }
}

export function responseHeaders(request: Request, browser: boolean): Headers | null {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    Vary: "Origin",
  });
  if (!browser) return headers;
  const origin = request.headers.get("Origin");
  const allowed = (Deno.env.get("ALLOWED_ORIGINS") ||
    "https://iprimaker.github.io,http://127.0.0.1:5500,http://localhost:5500")
    .split(",").map(value => value.trim());
  if (!origin || !allowed.includes(origin)) return null;
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Headers", "authorization,apikey,content-type");
  headers.set("Access-Control-Allow-Methods", "POST,OPTIONS");
  return headers;
}

export class BodyTooLarge extends Error {}

export async function readBody(request: Request): Promise<Uint8Array<ArrayBuffer>> {
  const reader = request.body?.getReader();
  if (!reader) throw Error("INVALID_BODY");
  const bytes = new Uint8Array(4096);
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return bytes.subarray(0, size);
    if (size + value.byteLength > bytes.byteLength) {
      void reader.cancel().catch(() => {});
      throw new BodyTooLarge();
    }
    bytes.set(value, size);
    size += value.byteLength;
  }
}

export function parseObject(bytes: Uint8Array, allowed: string[]) {
  const body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (!body || Array.isArray(body) || typeof body !== "object" ||
      Object.keys(body).some(key => !allowed.includes(key))) throw Error("INVALID_BODY");
  return body;
}

export function cleanIP(value: unknown) {
  return typeof value === "string" && /^[a-f0-9:.]{2,45}$/i.test(value) ? value : "unknown";
}

export function requestIP(request: Request) {
  return cleanIP(request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim());
}

export function relaySecret(name: string) {
  const value = Deno.env.get(name);
  if (!value || !/^[a-f0-9]{64}$/.test(value)) throw Error("RELAY_KEY_REQUIRED");
  return new Uint8Array(value.match(/../g)!.map(byte => parseInt(byte, 16)));
}

function signedMessage(source: Source, time: string, bytes: Uint8Array) {
  const prefix = encoder.encode("card-album/error-report/v1\n" + source + "\n" + time + "\n");
  const message = new Uint8Array(prefix.length + bytes.length);
  message.set(prefix);
  message.set(bytes, prefix.length);
  return message;
}

async function hmacKey(key: Uint8Array<ArrayBuffer>, usage: "sign" | "verify") {
  return crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}

function toHex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function sign(secret: Uint8Array<ArrayBuffer>, source: Source, time: string, bytes: Uint8Array) {
  return toHex(await crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), signedMessage(source, time, bytes)));
}

export async function verifySignature(
  secret: Uint8Array<ArrayBuffer>, source: Source, time: string, bytes: Uint8Array, hex: string,
) {
  const signature = new Uint8Array(hex.match(/../g)!.map(byte => parseInt(byte, 16)));
  return crypto.subtle.verify("HMAC", await hmacKey(secret, "verify"), signature, signedMessage(source, time, bytes));
}

export async function rateDigest(secret: string, ip: string) {
  const key = await hmacKey(encoder.encode(secret), "sign");
  const bytes = encoder.encode("error-v180|" + new Date().toISOString().slice(0, 13) + "|" + ip);
  return toHex(await crypto.subtle.sign("HMAC", key, bytes));
}

