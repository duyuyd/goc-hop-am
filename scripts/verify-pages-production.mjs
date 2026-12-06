// Verify that the public Pages hostname is a gateway to the live Sites application.
const origin = new URL(process.env.GOCHOPAM_ORIGIN || "https://gochopam.pages.dev").origin;
const version = process.env.GITHUB_SHA || "production";

async function fetchPublic(path) {
  const url = new URL(path, origin);
  url.searchParams.set("__verify", version);
  return fetch(url, {
    headers: {
      Accept: "text/html,application/json,text/plain,*/*",
      "Cache-Control": "no-cache",
    },
    signal: AbortSignal.timeout(20000),
  });
}

async function probe() {
  const failures = [];

  try {
    const response = await fetchPublic("/");
    const html = await response.text();
    if (!response.ok || !html.includes("<title>Góc Hợp Âm")) {
      failures.push({path:"/",status:response.status,hasTitle:html.includes("<title>Góc Hợp Âm")});
    }
  } catch (error) {
    failures.push({path:"/",error:String(error)});
  }

  try {
    const response = await fetchPublic("/api/public-config");
    const data = response.ok ? await response.json() : null;
    if (!response.ok || !data || typeof data.release !== "string") {
      failures.push({path:"/api/public-config",status:response.status,validConfig:!!data});
    }
  } catch (error) {
    failures.push({path:"/api/public-config",error:String(error)});
  }

  try {
    const response = await fetchPublic("/api/catalog?mode=home");
    const data = response.ok ? await response.json() : null;
    if (!response.ok || !Array.isArray(data?.items) || data.items.length === 0 ||
        !Number.isFinite(Number(data.total)) || Number(data.total) < data.items.length) {
      failures.push({path:"/api/catalog?mode=home",status:response.status,items:data?.items?.length??null,total:data?.total??null});
    }
  } catch (error) {
    failures.push({path:"/api/catalog?mode=home",error:String(error)});
  }

  try {
    const response = await fetchPublic("/robots.txt");
    const body = await response.text();
    if (!response.ok || !body.includes("Sitemap:")) {
      failures.push({path:"/robots.txt",status:response.status,hasSitemap:body.includes("Sitemap:")});
    }
  } catch (error) {
    failures.push({path:"/robots.txt",error:String(error)});
  }

  return failures;
}

let failures = [];
for (let attempt = 1; attempt <= 5; attempt++) {
  failures = await probe();
  if (!failures.length) {
    console.log("PASS: Pages root, public config, cached catalog and robots.txt are served through the Sites backend.");
    process.exit(0);
  }
  console.error("Pages gateway not ready, attempt " + attempt + "/5:", JSON.stringify(failures));
  if (attempt < 5) await new Promise(resolve => setTimeout(resolve, 10000));
}
console.error("FAIL: gochopam.pages.dev is not forwarding all public requests to the Sites backend.");
process.exit(1);
