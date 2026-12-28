import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isPrivateAddress,
  validatePublicUrl,
  parseBingRss,
  extractReadableText,
  extractPageAssets,
  searchWeb,
  fetchWebPage,
  fetchWebImage,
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

test("page assets extract absolute image and link candidates from HTML", () => {
  const html = `<html><head>
    <meta property="og:image" content="/og.jpg">
  </head><body>
    <nav><a href="/nav">Navigation</a><img src="/logo.png" alt="Logo"></nav>
    <header><a href="/about">About</a></header>
    <a href="/phones/pixel"><span>Pixel Review</span></a>
    <a href="https://example.com/iphone">iPhone product</a>
    <a href="mailto:test@example.com">Mail</a>
    <a href="#specs">Jump</a>
    <a href="/phones/pixel">Pixel Review again</a>
    <img src="/img/pixel.jpg" alt="Pixel 11">
    <img data-src="https://cdn.example.com/iphone.webp" src="data:image/gif;base64,AAAA" alt="iPhone 18">
    <img srcset="https://cdn.example.com/a-400.jpg 400w, https://cdn.example.com/a-800.jpg 800w" alt="Srcset image">
    <img src="data:image/png;base64,AAAA" alt="Inline data">
    <footer><a href="/privacy">Privacy</a></footer>
  </body></html>`;
  const assets = extractPageAssets(html, "https://example.com/articles/best-phones");
  const imageUrls = assets.images.map((i: any) => i.url);
  assert.ok(imageUrls.includes("https://example.com/og.jpg"));
  assert.ok(imageUrls.includes("https://example.com/img/pixel.jpg"));
  assert.ok(imageUrls.includes("https://cdn.example.com/iphone.webp"));
  assert.ok(imageUrls.includes("https://cdn.example.com/a-400.jpg"));
  assert.ok(!imageUrls.some((u: string) => u.startsWith("data:")));
  assert.ok(!imageUrls.some((u: string) => u.includes("logo.png")), "navigation images are ignored");
  assert.equal(assets.images.find((i: any) => i.url === "https://example.com/img/pixel.jpg")?.alt, "Pixel 11");
  assert.equal(new Set(imageUrls).size, imageUrls.length, "images are deduplicated");
  const links = assets.links.map((l: any) => l.url);
  assert.ok(links.includes("https://example.com/phones/pixel"));
  assert.ok(links.includes("https://example.com/iphone"));
  assert.ok(!links.some((u: string) => u.startsWith("mailto:") || u.includes("#")));
  assert.ok(!links.some((u: string) => /\/(nav|about|privacy)$/.test(u)), "navigation/footer links are ignored");
  assert.equal(links.filter((u: string) => u === "https://example.com/phones/pixel").length, 1, "links are deduplicated");
  assert.equal(assets.links.find((l: any) => l.url === "https://example.com/iphone")?.text, "iPhone product");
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
  const xml = `<rss><channel><item><title>OpenCode modes result</title><link>https://example.com/</link><description>Snippet about opencode modes</description></item></channel></rss>`;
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

test("web search falls back to Bing News RSS with unwrapped publisher URLs when web RSS is empty or irrelevant", async () => {
  const webXml = `<rss><channel><item><title>Phones | Dictionary</title><link>https://example.com/dictionary</link><description>Definition of top</description></item></channel></rss>`;
  const newsXml = `<rss><channel><item><title>Best phones 2026 review</title><link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=${encodeURIComponent("https://example.com/best-phones-review")}&amp;c=1</link><description>We tested the best phones of 2026.</description></item></channel></rss>`;
  const calls: string[] = [];
  const fetchImpl = async (url: any) => {
    const s = String(url);
    calls.push(s);
    if (s.includes("/news/search")) return new Response(newsXml, { status: 200, headers: { "content-type": "application/xml" } });
    return new Response(webXml, { status: 200, headers: { "content-type": "application/xml" } });
  };
  const res = await searchWeb("best phones 2026", { limit: 5, fetchImpl });
  assert.equal(calls.length, 2);
  assert.match(calls[0]!, /^https:\/\/www\.bing\.com\/search\?/);
  assert.match(calls[1]!, /^https:\/\/www\.bing\.com\/news\/search\?/);
  assert.deepEqual(res.results.map((r: any) => r.url), ["https://example.com/best-phones-review"]);
  assert.equal(res.results[0]?.title, "Best phones 2026 review");

  const onlyNews = await searchWeb("phones", {
    limit: 5,
    fetchImpl: async () => new Response("<rss><channel></channel></rss>", { status: 200 }),
  });
  assert.equal(onlyNews.results.length, 0);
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
  assert.deepEqual(page.images, []);
  assert.deepEqual(page.links, []);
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

test("web image fetch validates public URLs, redirects and image content, returning base64 bytes", async () => {
  const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
  let init: any = null;
  const fetchImpl = async (_url: any, options: any) => {
    init = options;
    return new Response(bytes, { status: 200, headers: { "content-type": "image/png", "content-length": String(bytes.length) } });
  };
  const image = await fetchWebImage("https://cdn.example.com/photos/pixel%2011.png?size=large", { fetchImpl, lookup: publicLookup });
  assert.equal(init.redirect, "manual");
  assert.equal(image.url, "https://cdn.example.com/photos/pixel%2011.png?size=large");
  assert.equal(image.contentType, "image/png");
  assert.match(image.name, /pixel.*\.png$/i);
  assert.deepEqual([...Buffer.from(image.base64, "base64")], [...bytes]);

  const redirects: string[] = [];
  const redirectFetch = async (url: any) => {
    redirects.push(String(url));
    if (redirects.length === 1) return new Response("", { status: 302, headers: { location: "/real.jpg" } });
    return new Response(bytes, { status: 200, headers: { "content-type": "image/jpeg" } });
  };
  const redirected = await fetchWebImage("https://example.com/start", { fetchImpl: redirectFetch, lookup: publicLookup });
  assert.equal(redirected.url, "https://example.com/real.jpg");
  assert.equal(redirected.contentType, "image/jpeg");
  assert.match(redirected.name, /\.jpg$/i);

  const blocked: string[] = [];
  await assert.rejects(
    fetchWebImage("https://example.com/start", {
      fetchImpl: async (url: any) => {
        blocked.push(String(url));
        return new Response("", { status: 302, headers: { location: "http://127.0.0.1/secret.png" } });
      },
      lookup: publicLookup,
    }),
    /private|local/i,
  );
  assert.equal(blocked.length, 1);
  await assert.rejects(fetchWebImage("http://localhost/image.png", { fetchImpl, lookup: publicLookup }), /private|local/i);
  await assert.rejects(
    fetchWebImage("https://example.com/page", {
      fetchImpl: async () => new Response("<html></html>", { status: 200, headers: { "content-type": "text/html" } }),
      lookup: publicLookup,
    }),
    /Unsupported content type/i,
  );
  await assert.rejects(
    fetchWebImage("https://example.com/huge.png", {
      fetchImpl: async () => new Response(bytes, { status: 200, headers: { "content-type": "image/png" } }),
      lookup: publicLookup,
      maxBytes: 4,
    }),
    /too large/i,
  );
});


test("web fetch retries a 403 once with a generic link-preview user agent", async () => {
  const html = `<html><head><title>Public article</title></head><body><article><p>Readable article body.</p></article></body></html>`;
  const uas: string[] = [];
  const fetchImpl = async (_url: any, options: any) => {
    const ua = String(options?.headers?.["user-agent"] || "");
    uas.push(ua);
    if (uas.length === 1) return new Response("blocked", { status: 403 });
    return new Response(html, { status: 200, headers: { "content-type": "text/html" } });
  };
  const page = await fetchWebPage("https://example.com/news/story", { fetchImpl, lookup: publicLookup });
  assert.equal(uas.length, 2);
  assert.notEqual(uas[0], uas[1], "second attempt uses a different user agent");
  assert.match(uas[1]!, /externalhit|preview|bot/i);
  assert.equal(page.title, "Public article");
  assert.match(page.content, /Readable article body/);

  let attempts = 0;
  const alwaysBlocked = async () => { attempts++; return new Response("blocked", { status: 403 }); };
  await assert.rejects(
    fetchWebPage("https://example.org/blocked", { fetchImpl: alwaysBlocked, lookup: publicLookup }),
    /HTTP 403/,
  );
  assert.equal(attempts, 2, "only one retry is attempted");
});
