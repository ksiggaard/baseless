// Minimal S3-compatible API client (AWS Signature Version 4) for workspace
// large-file storage. Uses Node's global fetch and supports path-style and
// virtual-hosted endpoints; no provider-specific SDK is required.
import { createHash, createHmac } from "node:crypto";

function sha256Hex(data) {
  return createHash("sha256").update(data == null ? Buffer.alloc(0) : data).digest("hex");
}

function hmac(key, data) {
  return createHmac("sha256", key).update(data).digest();
}

function encodeRfc3986(str) {
  return encodeURIComponent(String(str)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function encodeKey(key) {
  const s = String(key || "").replace(/^\/+/, "");
  if (!s) return "";
  return s.split("/").map((seg) => encodeRfc3986(seg)).join("/");
}

export function normalizeS3Endpoint(endpoint) {
  let value = String(endpoint || "").trim();
  if (!value) return "";
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  return value.replace(/\/+$/, "");
}

/** Build the request URL for a bucket/key (path-style or virtual-hosted). */
export function buildS3Url(config, key = "", query = null) {
  const endpoint = normalizeS3Endpoint(config && config.endpoint);
  if (!endpoint) throw new Error("S3 endpoint is required");
  const base = new URL(endpoint);
  const bucket = String((config && config.bucket) || "").trim();
  const pathStyle = !config || config.pathStyle !== false;
  const encodedKey = encodeKey(key);
  const basePath = base.pathname && base.pathname !== "/" ? base.pathname.replace(/\/+$/, "") : "";
  let url;
  if (pathStyle) {
    if (!bucket) throw new Error("S3 bucket is required");
    url = `${base.protocol}//${base.host}${basePath}/${encodeRfc3986(bucket)}${encodedKey ? `/${encodedKey}` : ""}`;
  } else {
    if (!bucket) throw new Error("S3 bucket is required");
    const host = `${bucket}.${base.host}`;
    url = `${base.protocol}//${host}${basePath}${encodedKey ? `/${encodedKey}` : "/"}`;
  }
  const u = new URL(url);
  if (query && typeof query === "object") {
    const entries = Object.entries(query)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => [String(k), String(v)])
      .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : (a[0] < b[0] ? -1 : 1)));
    if (entries.length) {
      u.search = entries.map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`).join("&");
    }
  }
  return u.toString();
}

/** Sign a request with AWS Signature Version 4 (S3 service). Returns the
 *  headers object including Authorization (and x-amz-* signing headers). */
export function signAwsV4({
  method = "GET",
  url,
  region = "us-east-1",
  accessKeyId = "",
  secretAccessKey = "",
  sessionToken = "",
  headers = {},
  body = null,
  now = new Date(),
} = {}) {
  const u = url instanceof URL ? url : new URL(String(url));
  const when = now instanceof Date ? now : new Date(now);
  const amzDate = when.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body == null ? Buffer.alloc(0) : (Buffer.isBuffer(body) ? body : Buffer.from(String(body))));
  const lower = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (v === undefined || v === null) continue;
    lower[String(k).toLowerCase()] = String(v).replace(/\s+/g, " ").trim();
  }
  lower.host = u.host;
  lower["x-amz-date"] = amzDate;
  lower["x-amz-content-sha256"] = payloadHash;
  if (sessionToken) lower["x-amz-security-token"] = String(sessionToken);
  const signedHeaderNames = Object.keys(lower).sort();
  const canonicalHeaders = signedHeaderNames.map((k) => `${k}:${lower[k]}\n`).join("");
  const signedHeaders = signedHeaderNames.join(";");
  const canonicalUri = "/" + (u.pathname.split("/").slice(1).map((seg) => {
    try { return encodeRfc3986(decodeURIComponent(seg)); } catch { return encodeRfc3986(seg); }
  }).join("/"));
  const queryEntries = [...u.searchParams.entries()]
    .map(([k, v]) => [String(k), String(v)])
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : (a[0] < b[0] ? -1 : 1)));
  const canonicalQuery = queryEntries.map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`).join("&");
  const canonicalRequest = [
    String(method || "GET").toUpperCase(),
    canonicalUri || "/",
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const regionValue = String(region || "us-east-1");
  const credentialScope = `${dateStamp}/${regionValue}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, regionValue);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  const out = { ...(headers || {}) };
  out["x-amz-date"] = amzDate;
  out["x-amz-content-sha256"] = payloadHash;
  if (sessionToken) out["x-amz-security-token"] = String(sessionToken);
  out.Authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return out;
}

function toBufferBody(body) {
  if (body == null) return null;
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body);
  if (typeof body === "string") return Buffer.from(body, "utf8");
  return Buffer.from(JSON.stringify(body), "utf8");
}

/** Issue a signed S3 request. Returns {ok,status,headers,body} or {ok:false,error,status}. */
export async function s3Request(config = {}, {
  method = "GET",
  key = "",
  query = null,
  body = null,
  headers = {},
  fetchImpl = fetch,
  now = new Date(),
} = {}) {
  if (!config || !normalizeS3Endpoint(config.endpoint)) return { ok: false, status: 0, error: "S3 endpoint is required" };
  if (!String(config.bucket || "").trim()) return { ok: false, status: 0, error: "S3 bucket is required" };
  if (!config.accessKeyId || !config.secretAccessKey) return { ok: false, status: 0, error: "S3 credentials are required (access key id and secret access key)" };
  let url;
  try { url = buildS3Url(config, key, query); } catch (e) { return { ok: false, status: 0, error: String((e && e.message) || e) }; }
  const buf = toBufferBody(body);
  const signed = signAwsV4({
    method,
    url: new URL(url),
    region: config.region || "us-east-1",
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    sessionToken: config.sessionToken || "",
    headers,
    body: buf,
    now,
  });
  let res;
  try {
    const init = { method: String(method || "GET").toUpperCase(), headers: signed };
    if (buf != null) init.body = buf;
    res = await fetchImpl(url, init);
  } catch (e) {
    return { ok: false, status: 0, error: `S3 request failed: ${String((e && e.message) || e)}` };
  }
  let responseBody = Buffer.alloc(0);
  try {
    const ab = await res.arrayBuffer();
    responseBody = Buffer.from(ab);
  } catch { /* empty body */ }
  const outHeaders = {};
  try { res.headers.forEach((v, k) => { outHeaders[String(k).toLowerCase()] = String(v); }); } catch { /* ignore */ }
  if (!res.ok) {
    const text = responseBody.toString("utf8").replace(/\s+/g, " ").trim().slice(0, 400);
    return { ok: false, status: res.status, headers: outHeaders, error: `S3 ${res.status}${text ? `: ${text}` : ` ${res.statusText || "request failed"}`}` };
  }
  return { ok: true, status: res.status, headers: outHeaders, body: responseBody };
}

export async function putObject(config, key, body, opts = {}) {
  const buf = toBufferBody(body) || Buffer.alloc(0);
  const headers = { ...(opts.headers || {}) };
  if (opts.contentType) headers["content-type"] = opts.contentType;
  const r = await s3Request(config, { method: "PUT", key, body: buf, headers, fetchImpl: opts.fetchImpl, now: opts.now });
  if (!r.ok) return r;
  return { ok: true, status: r.status, etag: r.headers?.etag || "" };
}

export async function getObject(config, key, opts = {}) {
  const r = await s3Request(config, { method: "GET", key, fetchImpl: opts.fetchImpl, now: opts.now });
  if (!r.ok) return r;
  return { ok: true, status: r.status, body: r.body, contentType: r.headers?.["content-type"] || "" };
}

export async function deleteObject(config, key, opts = {}) {
  const r = await s3Request(config, { method: "DELETE", key, fetchImpl: opts.fetchImpl, now: opts.now });
  if (!r.ok) return r;
  return { ok: true, status: r.status };
}

/** Verify endpoint, bucket and credentials by listing at most one object. */
export async function testConnection(config = {}, opts = {}) {
  const r = await s3Request(config, {
    method: "GET",
    key: "",
    query: { "list-type": "2", "max-keys": "1" },
    fetchImpl: opts.fetchImpl,
    now: opts.now,
  });
  if (!r.ok) return { ok: false, error: r.error || "S3 connection failed" };
  return { ok: true, status: r.status };
}
