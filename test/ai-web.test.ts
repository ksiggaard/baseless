import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isPrivateAddress,
  validatePublicUrl,
  parseBingRss,
  extractReadableText,
  searchWeb,
  fetchWebPage,
} from "../electron/ai-web.js";

const publicLookup = async () => [{ address: "93.184.216.34", family: 4 }];
const privateLookup = async () => [{ address: "10.0.0.5", family: 4 }];

test("Bing RSS search results parse titles, links and snippets with entities decoded", () => {
  const xml = `<?xml version="1.0"?><rss version="2.0"><channel>
    <item>
      <title>OpenCode &amp; AI modes</title>
      <link>https://example.com/a?x=1&amp;y=2</link>
      <description><![CDATA[<b>Hello</b> &amp; welcome to <i>OpenCode</i>]]></description>
    </item>
    <item>
      <title>Second result</title>
      <link>https://example.org/two</link>
      <description>Plain snippet &#39;quoted&#39;</description>
    </item>
  </channel></rss>`;
  const results = parseBingRss(xml);
  assert.equal(results.length, 2);
  assert.deepEqual(results[0], {
    title: "OpenCode & AI modes",
    url: "https://example.com/a?x=1&y=2",
    snippet: "Hello & welcome to OpenCode",
  });
  assert.equal(results[1]?.snippet, "Plain snippet 'quoted'");
});

test("HTML extraction returns readable title, description and body without scripts, navigation or footers", () => {
  const html = `<!doctype html><html><head>
    <title>Example &amp; Test</title>
    <meta content="A short summary" name="description">
    <style>.hidden{display:none}</style>
  </head><body>
    <script>alert("bad")</script>
    <nav>Navigation menu</nav>
    <header>Site header</header>
    <main>
      <h1>Heading</h1>
      <p>Hello <strong>world</strong>.</p>
      <ul><li>One</li><li>Two</li></ul>
    </main>
    <footer>Copyright notice</footer>
  </body></html>`;
  const page = extractReadableText(html, { maxChars: 1000 });
  assert.equal(page.title, "Example & Test");
  assert.equal(page.description, "A short summary");
  assert.match(page.content, /Heading/);
  assert.match(page.content, /Hello world\./);
  assert.match(page.content, /One/);
  assert.match(page.content, /Two/);
  assert.doesNotMatch(page.content, /alert\(/);
  assert.doesNotMatch(page.content, /Navigation menu/);
  assert.doesNotMatch(page.content, /Copyright notice/);
  assert.doesNotMatch(page.content, /<[a-z]/i);
  assert.equal(page.truncated, false);

  const clipped = extractReadableText("<title>Long</title><p>" + "word ".repeat(200) + "</p>", { maxChars: 40 });
  assert.equal(clipped.truncated, true);
  assert.ok(clipped.content.length <= 40, "clipped content respects maxChars");
});

test("web URLs must be public http(s) addresses", async () => {
  for (const address of ["127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.5", "169.254.169.254", "0.0.0.0", "::1", "fc00::1", "fe80::1", "::ffff:127.0.0.1"]) {
    assert.equal(isPrivateAddress(address), true, `${address} is private`);
  }
  for (const address of ["93.184.216.34", "8.8.8.8", "2606:4700:4700::1111"]) {
    assert.equal(isPrivateAddress(address), false, `${address} is public`);
  }
  for (const url of [
    "file:///etc/passwd",
    "ftp://example.com/file",
    "http://localhost:3000",
    "http://foo.local/page",
    "http://127.0.0.1/admin",
    "http://192.168.1.1/",
    "http://user:pass@example.com/",
  ]) {
    await assert.rejects(validatePublicUrl(url, { lookup: publicLookup }), /URL|http|credentials|private|local/i, url);
  }
  await assert.rejects(validatePublicUrl("http://internal.example/", { lookup: privateLookup }), /private|local/i);
  const ok = await validatePublicUrl("https://example.com/page", { lookup: publicLookup });
  assert.equal(ok.hostname, "example.com");
});

test("web search sends a bounded Bing RSS query and returns parsed results", async () => {
  const xml = `<rss><channel><item><title>Result</title><link>https://example.com/</link><description>Snippet</description></item></channel></rss>`;
  let requested = "";
  const fetchImpl = async (url: any) => {
    requested = String(url);
    return new Response(xml, { status: 200, headers: { "content-type": "application/xml" } });
  };
  const res = await searchWeb("opencode modes", { limit: 2, fetchImpl });
  assert.match(requested, /^https:\/\/www\.bing\.com\/search\?/);
  assert.match(requested, /format=rss/);
  assert.match(requested, /q=opencode%20modes/);
  assert.match(requested, /count=2/);
  assert.equal(res.results.length, 1);
  assert.equal(res.results[0]?.url, "https://example.com/");

  await assert.rejects(searchWeb("   ", { fetchImpl }), /query/i);
  await assert.rejects(searchWeb("x", { fetchImpl: async () => new Response("no", { status: 503 }) }), /HTTP 503/);
});

test("web fetch extracts readable page content, follows public redirects and blocks private targets", async () => {
  const html = `<html><head><title>Read me</title></head><body><article><p>Useful content here.</p></article></body></html>`;
  let init: any = null;
  const fetchImpl = async (_url: any, options: any) => {
    init = options;
    return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  };
  const page = await fetchWebPage("https://example.com/article", { fetchImpl, lookup: publicLookup, maxChars: 300 });
  assert.equal(init.redirect, "manual");
  assert.equal(page.url, "https://example.com/article");
  assert.equal(page.title, "Read me");
  assert.match(page.content, /Useful content here\./);
  assert.equal(page.truncated, false);

  const redirects: string[] = [];
  const redirectFetch = async (url: any) => {
    redirects.push(String(url));
    if (redirects.length === 1) return new Response("", { status: 302, headers: { location: "/next" } });
    return new Response("<title>Next</title><p>Done</p>", { status: 200, headers: { "content-type": "text/html" } });
  };
  const redirected = await fetchWebPage("https://example.com/start", { fetchImpl: redirectFetch, lookup: publicLookup });
  assert.equal(redirected.url, "https://example.com/next");
  assert.equal(redirected.title, "Next");
  assert.deepEqual(redirects, ["https://example.com/start", "https://example.com/next"]);

  const blocked: string[] = [];
  const privateRedirectFetch = async (url: any) => {
    blocked.push(String(url));
    return new Response("", { status: 302, headers: { location: "http://127.0.0.1/secret" } });
  };
  await assert.rejects(
    fetchWebPage("https://example.com/start", { fetchImpl: privateRedirectFetch, lookup: publicLookup }),
    /private|local/i,
  );
  assert.equal(blocked.length, 1, "never fetches the private redirect target");

  await assert.rejects(
    fetchWebPage("https://example.com/file.pdf", {
      fetchImpl: async () => new Response("%PDF", { status: 200, headers: { "content-type": "application/pdf" } }),
      lookup: publicLookup,
    }),
    /Unsupported content type/i,
  );
  await assert.rejects(
    fetchWebPage("https://example.com/missing", {
      fetchImpl: async () => new Response("not found", { status: 404 }),
      lookup: publicLookup,
    }),
    /HTTP 404/,
  );
});
