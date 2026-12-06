const BACKEND_ORIGIN = "https://goc-hop-am.onwardcrust.chatgpt.site";

export default {
  async fetch(request) {
    const incoming = new URL(request.url);
    const target = new URL(incoming.pathname + incoming.search, BACKEND_ORIGIN);

    // The destination is fixed. Never derive the upstream host from user input.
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

    // Keep same-site redirects and cookies on the public Pages hostname.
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
        // Preserve non-URL Location values unchanged.
      }
    }

    const cookies = upstream.headers.getSetCookie?.() ?? [];
    if (cookies.length) {
      responseHeaders.delete("set-cookie");
      for (const cookie of cookies) {
        responseHeaders.append(
          "set-cookie",
          cookie.replace(/;\\s*domain=[^;]+/i, ""),
        );
      }
    } else {
      const cookie = responseHeaders.get("set-cookie");
      if (cookie) {
        responseHeaders.set(
          "set-cookie",
          cookie.replace(/;\\s*domain=[^;]+/i, ""),
        );
      }
    }

    responseHeaders.set("x-goc-hop-am-proxy", "sites");
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  },
};
