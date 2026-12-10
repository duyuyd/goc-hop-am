const BACKEND_ORIGIN = "https://goc-hop-am.onwardcrust.chatgpt.site";

export async function onRequest({request}) {
  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, BACKEND_ORIGIN);

  // Fixed upstream only: the incoming host can never turn this into an open proxy.
  const initial = new Request(target.toString(), request);
  const requestHeaders = new Headers(initial.headers);
  requestHeaders.delete("host");
  requestHeaders.set("x-forwarded-host", incoming.host);
  requestHeaders.set("x-forwarded-proto", incoming.protocol.slice(0, -1));

  const forwarded = new Request(initial, {
    headers: requestHeaders,
    redirect: "manual",
  });
  const upstream = await fetch(forwarded);
  const responseHeaders = new Headers(upstream.headers);

  const location = responseHeaders.get("location");
  if (location) {
    try {
      const destination = new URL(location, BACKEND_ORIGIN);
      if (destination.origin === BACKEND_ORIGIN) {
        responseHeaders.set(
          "location",
          incoming.origin + destination.pathname + destination.search + destination.hash,
        );
      }
    } catch {
      // Leave non-URL Location values unchanged.
    }
  }

  const cookies = upstream.headers.getSetCookie?.() ?? [];
  if (cookies.length) {
    responseHeaders.delete("set-cookie");
    for (const cookie of cookies) {
      responseHeaders.append(
        "set-cookie",
        cookie.replace(/; *domain=[^;]+/i, ""),
      );
    }
  } else {
    const cookie = responseHeaders.get("set-cookie");
    if (cookie) responseHeaders.set("set-cookie", cookie.replace(/; *domain=[^;]+/i, ""));
  }

  const contentType = (responseHeaders.get("content-type") || "").toLowerCase();
  if (contentType.includes("text/html") || incoming.pathname === "/api/public-config") {
    // Do not let an old 404 or stale shell remain cached at the Pages/CDN/browser edge.
    responseHeaders.set("Cache-Control", "private, no-store, max-age=0");
    responseHeaders.set("CDN-Cache-Control", "no-store");
    responseHeaders.set("Cloudflare-CDN-Cache-Control", "no-store");
  }

  responseHeaders.set("x-goc-hop-am-proxy", "sites");
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}
