import test from "node:test";
import assert from "node:assert/strict";
import {onRequest} from "../functions/_middleware.js";

test("Pages gateway forwards requests only to the configured Sites backend", async () => {
  const originalFetch = globalThis.fetch;
  let seenRequest;
  let seenBody;
  globalThis.fetch = async (request) => {
    seenRequest = request;
    seenBody = await request.text();
    return new Response("redirecting", {
      status: 302,
      headers: {
        location: "https://goc-hop-am.onwardcrust.chatgpt.site/api/next?ok=1",
        "set-cookie": "session=abc; Path=/; Domain=onwardcrust.chatgpt.site; Secure; HttpOnly",
      },
    });
  };

  try {
    const body = JSON.stringify({ping:"goc-hop-am"});
    const request = new Request("https://gochopam.pages.dev/api/check?q=1", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://gochopam.pages.dev",
      },
      body,
    });
    const response = await onRequest({request});

    assert.equal(seenRequest.url, "https://goc-hop-am.onwardcrust.chatgpt.site/api/check?q=1");
    assert.equal(seenRequest.method, "POST");
    assert.equal(seenBody, body);
    assert.equal(seenRequest.headers.get("x-forwarded-host"), "gochopam.pages.dev");
    assert.equal(seenRequest.headers.get("x-forwarded-proto"), "https");
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "https://gochopam.pages.dev/api/next?ok=1");
    assert.match(response.headers.get("set-cookie") || "", /session=abc/);
    assert.doesNotMatch(response.headers.get("set-cookie") || "", /Domain=/i);
    assert.equal(response.headers.get("x-goc-hop-am-proxy"), "sites");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Pages gateway marks public config as uncacheable", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({release:"2.0.0"}), {
    status: 200,
    headers: {"content-type":"application/json; charset=utf-8"},
  });
  try {
    const response = await onRequest({request:new Request("https://gochopam.pages.dev/api/public-config")});
    assert.equal(response.status,200);
    assert.match(response.headers.get("cache-control") || "", /no-store/i);
    assert.match(response.headers.get("cloudflare-cdn-cache-control") || "", /no-store/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Pages gateway uses the fixed Sites origin for root requests too", async () => {
  const originalFetch = globalThis.fetch;
  let seenUrl;
  globalThis.fetch = async (request) => {
    seenUrl = request.url;
    return new Response("<title>Góc Hợp Âm</title>", {
      status: 200,
      headers: {"content-type":"text/html; charset=utf-8"},
    });
  };
  try {
    const response = await onRequest({request:new Request("https://gochopam.pages.dev/")});
    assert.equal(seenUrl, "https://goc-hop-am.onwardcrust.chatgpt.site/");
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Góc Hợp Âm/);
    assert.match(response.headers.get("cache-control") || "", /no-store/i);
    assert.match(response.headers.get("cdn-cache-control") || "", /no-store/i);
    assert.match(response.headers.get("cloudflare-cdn-cache-control") || "", /no-store/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
