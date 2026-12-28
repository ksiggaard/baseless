import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildS3Url,
  signAwsV4,
  s3Request,
  putObject,
  getObject,
  deleteObject,
  testConnection,
} from "../electron/s3-client.js";

const cfg = {
  endpoint: "http://localhost:9000",
  region: "eu-central-1",
  bucket: "baseless",
  pathStyle: true,
  accessKeyId: "AKIA-TEST",
  secretAccessKey: "secret-test-key",
};

function fakeFetch(handler: (req: { url: string; method: string; headers: Record<string, string>; body: Buffer }) => Response | Promise<Response>) {
  const calls: Array<{ url: string; method: string; headers: Record<string, string>; body: Buffer }> = [];
  const fetchImpl = async (url: string | URL, init: any = {}) => {
    const headers: Record<string, string> = {};
    const h = init.headers || {};
    if (typeof h.forEach === "function") h.forEach((v: string, k: string) => { headers[String(k).toLowerCase()] = String(v); });
    else for (const [k, v] of Object.entries(h)) headers[k.toLowerCase()] = String(v);
    let body = init.body;
    if (body == null) body = Buffer.alloc(0);
    else if (typeof body === "string") body = Buffer.from(body);
    else if (body instanceof Uint8Array) body = Buffer.from(body);
    const call = { url: String(url), method: String(init.method || "GET").toUpperCase(), headers, body };
    calls.push(call);
    return handler(call);
  };
  return { fetchImpl, calls };
}

test("buildS3Url supports path-style and virtual-hosted URLs with encoded keys and query", () => {
  assert.equal(buildS3Url(cfg, "assets/a b.webp"), "http://localhost:9000/baseless/assets/a%20b.webp");
  assert.equal(buildS3Url({ ...cfg, pathStyle: false, endpoint: "https://s3.fr-par.scw.cloud" }, "assets/x.png"), "https://baseless.s3.fr-par.scw.cloud/assets/x.png");
  assert.equal(buildS3Url(cfg, "", { "list-type": "2", "max-keys": "1" }), "http://localhost:9000/baseless?list-type=2&max-keys=1");
  assert.equal(buildS3Url({ ...cfg, endpoint: "http://localhost:9000/" }, "a"), "http://localhost:9000/baseless/a");
});

test("signAwsV4 adds a valid-looking AWS4-HMAC-SHA256 authorization header and payload hash", () => {
  const url = new URL("http://localhost:9000/baseless/test.txt");
  const now = new Date("2026-12-27T12:34:56Z");
  const headers = signAwsV4({
    method: "PUT", url, region: "eu-central-1", accessKeyId: "AKID", secretAccessKey: "SECRET",
    headers: { "content-type": "text/plain" }, body: "hello", now,
  });
  assert.equal(headers["x-amz-date"], "20261227T123456Z");
  assert.equal(headers["x-amz-content-sha256"], "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");
  assert.match(headers.Authorization || "", /^AWS4-HMAC-SHA256 Credential=AKID\/20261227\/eu-central-1\/s3\/aws4_request, SignedHeaders=/);
  assert.match(headers.Authorization || "", /SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date/);
  assert.match(headers.Authorization || "", /Signature=[0-9a-f]{64}$/);
  const h2 = signAwsV4({ method: "PUT", url, region: "eu-central-1", accessKeyId: "AKID", secretAccessKey: "SECRET", headers: { "content-type": "text/plain" }, body: "hello", now });
  assert.equal(headers.Authorization, h2.Authorization, "signing is deterministic");
  const h3 = signAwsV4({ method: "PUT", url, region: "eu-central-1", accessKeyId: "AKID", secretAccessKey: "SECRET", headers: { "content-type": "text/plain" }, body: "other", now });
  assert.notEqual(headers.Authorization, h3.Authorization);
  const token = signAwsV4({ method: "GET", url, region: "eu-central-1", accessKeyId: "AKID", secretAccessKey: "SECRET", sessionToken: "tok", now });
  assert.equal(token["x-amz-security-token"], "tok");
});

test("putObject, getObject, deleteObject and list/test connection issue signed requests", async () => {
  const store = new Map<string, Buffer>();
  const { fetchImpl, calls } = fakeFetch((req) => {
    const u = new URL(req.url);
    const bucketPrefix = "/baseless/";
    if (req.method === "GET" && u.pathname === "/baseless" && u.searchParams.get("list-type") === "2") {
      return new Response("<ListBucketResult/>", { status: 200 });
    }
    if (!u.pathname.startsWith(bucketPrefix)) return new Response("not found", { status: 404 });
    const key = decodeURIComponent(u.pathname.slice(bucketPrefix.length));
    if (req.method === "PUT") { store.set(key, req.body); return new Response("", { status: 200 }); }
    if (req.method === "GET") {
      const v = store.get(key);
      return v ? new Response(new Uint8Array(v), { status: 200, headers: { "content-type": "text/plain" } }) : new Response("NoSuchKey", { status: 404 });
    }
    if (req.method === "DELETE") { store.delete(key); return new Response(null, { status: 204 }); }
    return new Response("", { status: 405 });
  });
  const put = await putObject(cfg, "assets/hello.txt", Buffer.from("hello"), { contentType: "text/plain", fetchImpl, now: new Date("2026-12-27T00:00:00Z") });
  assert.equal(put.ok, true, put.error);
  assert.equal(calls[0]!.method, "PUT");
  assert.equal(calls[0]!.url, "http://localhost:9000/baseless/assets/hello.txt");
  assert.match(calls[0]!.headers.authorization || "", /^AWS4-HMAC-SHA256 /);
  assert.equal(calls[0]!.headers["content-type"], "text/plain");
  assert.equal(store.get("assets/hello.txt")?.toString(), "hello");

  const got = await getObject(cfg, "assets/hello.txt", { fetchImpl });
  assert.equal(got.ok, true, got.error);
  assert.equal(got.body.toString(), "hello");
  assert.equal(got.contentType, "text/plain");

  const missing = await getObject(cfg, "nope.txt", { fetchImpl });
  assert.equal(missing.ok, false);
  assert.match(missing.error, /404|NoSuchKey/);

  const del = await deleteObject(cfg, "assets/hello.txt", { fetchImpl });
  assert.equal(del.ok, true);
  assert.equal(store.has("assets/hello.txt"), false);

  const testRes = await testConnection(cfg, { fetchImpl });
  assert.equal(testRes.ok, true, testRes.error);
  assert.match(calls.at(-1)!.url, /list-type=2/);
  const req = await s3Request({ ...cfg, bucket: "" }, { method: "GET", fetchImpl });
  assert.equal(req.ok, false);
  assert.match(req.error, /bucket/i);
});
