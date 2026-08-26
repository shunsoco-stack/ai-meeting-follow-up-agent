#!/usr/bin/env node

import {
  APP_ID,
  APP_NAME,
  DEFAULT_TIMEOUT_MS,
  EXPECTED_SCREENSHOTS,
  assertContentType,
  assertHealthContract,
  fail,
  fetchBuffer,
  normalizeHttpUrl,
  optionValue,
  parsePositiveInteger,
  positionalArgument,
} from "./_shared.mjs";

const args = process.argv.slice(2);

if (args.includes("--help")) {
  console.log(
    "Usage: npm run verify:production -- <production-url> [--timeout 15000] [--json] [--allow-local]\n\n" +
      "ProductionはHTTPS必須です。Local QAだけは--allow-localを指定できます。",
  );
  process.exit(0);
}

const timeoutMs = parsePositiveInteger(
  optionValue(args, "--timeout") ?? DEFAULT_TIMEOUT_MS,
  "timeout",
);
const allowLocal = args.includes("--allow-local");
const baseUrl = normalizeHttpUrl(
  positionalArgument(args) ?? process.env.PRODUCTION_URL,
  { requireHttps: !allowLocal },
);

async function request(pathname, accept, expectedTypes) {
  const url = new URL(pathname, baseUrl);
  const result = await fetchBuffer(url, { accept, timeoutMs });
  assertContentType(result.response, expectedTypes, pathname);
  return {
    ...result,
    text: () => result.buffer.toString("utf8"),
    status: result.response.status,
    finalUrl: result.response.url,
  };
}

function requireHeader(response, name, expectedFragments) {
  const value = response.headers.get(name) ?? "";
  const normalized = value.toLowerCase();
  const missing = expectedFragments.filter(
    (fragment) => !normalized.includes(fragment.toLowerCase()),
  );
  if (missing.length > 0) {
    fail(
      name +
        "に必須値がありません: " +
        missing.join(", ") +
        "（actual: " +
        (value || "missing") +
        "）",
    );
  }
  return value;
}

function parseJson(text, label) {
  try {
    return JSON.parse(text);
  } catch {
    fail(label + "が有効なJSONを返していません。");
  }
}

async function main() {
  const [home, health, manifest, icon, robots, sitemap, ...views] =
    await Promise.all([
      request("/", "text/html,application/xhtml+xml", ["text/html"]),
      request("/api/health", "application/json", ["application/json"]),
      request(
        "/manifest.webmanifest",
        "application/manifest+json,application/json",
        ["application/manifest+json", "application/json"],
      ),
      request("/icon.svg", "image/svg+xml", ["image/svg+xml"]),
      request("/robots.txt", "text/plain", ["text/plain"]),
      request("/sitemap.xml", "application/xml,text/xml", [
        "application/xml",
        "text/xml",
      ]),
      ...EXPECTED_SCREENSHOTS.map((item) =>
        request(
          "/?view=" + encodeURIComponent(item.view),
          "text/html,application/xhtml+xml",
          ["text/html"],
        ),
      ),
    ]);

  const html = home.text();
  if (!html.includes(APP_NAME)) {
    fail("Home HTMLにApplication名「" + APP_NAME + "」がありません。");
  }

  for (let index = 0; index < views.length; index += 1) {
    const view = views[index];
    const expected = EXPECTED_SCREENSHOTS[index];
    if (!view.text().includes(APP_NAME)) {
      fail("?view=" + expected.view + " にApplication名がありません。");
    }
  }

  const canonicalHref =
    html.match(
      /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/iu,
    )?.[1] ??
    html.match(
      /<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/iu,
    )?.[1];
  let canonicalUrl;
  try {
    canonicalUrl = canonicalHref ? new URL(canonicalHref, baseUrl) : null;
  } catch {
    canonicalUrl = null;
  }
  if (
    !canonicalUrl ||
    canonicalUrl.protocol !== "https:" ||
    canonicalUrl.username ||
    canonicalUrl.password
  ) {
    fail("Home HTMLに有効なHTTPS canonical linkがありません。");
  }
  if (!allowLocal && canonicalUrl.origin !== baseUrl.origin) {
    fail(
      "HTML canonical originがProductionと一致しません: " +
        canonicalUrl.origin +
        " !== " +
        baseUrl.origin,
    );
  }

  const healthBody = assertHealthContract(
    parseJson(health.text(), "Health endpoint"),
  );
  const manifestBody = parseJson(manifest.text(), "Web App Manifest");
  if (manifestBody?.name !== APP_NAME || manifestBody?.start_url !== "/") {
    fail("Web App Manifestのnameまたはstart_urlが期待値と一致しません。");
  }

  const iconSvg = icon.text();
  if (
    !iconSvg.includes("<svg") ||
    !/<(?:path|rect|circle|polyline|line)\b/iu.test(iconSvg) ||
    /<(?:script|foreignObject)\b/iu.test(iconSvg)
  ) {
    fail("専用SVG iconの構造または安全性を検証できません。");
  }
  if (!robots.text().includes("Sitemap:") || !robots.text().includes("/sitemap.xml")) {
    fail("robots.txtにSitemap参照がありません。");
  }

  const sitemapXml = sitemap.text();
  const sitemapLocation = sitemapXml.match(/<loc>([^<]+)<\/loc>/u)?.[1];
  let sitemapUrl;
  try {
    sitemapUrl = sitemapLocation ? new URL(sitemapLocation) : null;
  } catch {
    sitemapUrl = null;
  }
  if (
    !sitemapXml.includes("<urlset") ||
    !sitemapUrl ||
    sitemapUrl.protocol !== "https:" ||
    sitemapUrl.username ||
    sitemapUrl.password
  ) {
    fail("sitemap.xmlに有効なHTTPS canonical URLがありません。");
  }
  if (!allowLocal && sitemapUrl.origin !== baseUrl.origin) {
    fail(
      "sitemap canonical originがProductionと一致しません: " +
        sitemapUrl.origin +
        " !== " +
        baseUrl.origin,
    );
  }

  const security = {
    contentTypeOptions: requireHeader(home.response, "x-content-type-options", [
      "nosniff",
    ]),
    frameOptions: requireHeader(home.response, "x-frame-options", ["deny"]),
    referrerPolicy: requireHeader(home.response, "referrer-policy", [
      "strict-origin-when-cross-origin",
    ]),
    permissionsPolicy: requireHeader(home.response, "permissions-policy", [
      "camera=()",
      "microphone=()",
      "geolocation=()",
    ]),
    csp: requireHeader(home.response, "content-security-policy", [
      "default-src 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
    ]),
  };
  if (home.response.headers.has("x-powered-by")) {
    fail("Production responseがX-Powered-Byを公開しています。");
  }
  requireHeader(health.response, "cache-control", ["no-store"]);

  const result = {
    app: APP_ID,
    baseUrl: baseUrl.origin,
    home: {
      status: home.status,
      finalUrl: home.finalUrl,
      bytes: home.buffer.byteLength,
    },
    health: {
      status: health.status,
      delayDetection: healthBody.delayDetection,
      autoSend: healthBody.autoSend,
      humanReviewRequired: healthBody.humanReviewRequired,
      autoTaskMutation: healthBody.autoTaskMutation,
    },
    endpoints: {
      manifest: manifest.status,
      icon: icon.status,
      robots: robots.status,
      sitemap: sitemap.status,
    },
    views: EXPECTED_SCREENSHOTS.map((item, index) => ({
      view: item.view,
      status: views[index].status,
      finalUrl: views[index].finalUrl,
    })),
    securityHeaders: Object.keys(security),
  };

  if (args.includes("--json")) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  console.log(
    "PASS home      " +
      home.status +
      " " +
      home.finalUrl +
      " (" +
      home.buffer.byteLength +
      " bytes)",
  );
  console.log(
    "PASS health    " +
      health.status +
      " delayDetection=code-only / autoSend=false / humanReviewRequired=true / autoTaskMutation=false",
  );
  console.log(
    "PASS metadata  manifest " +
      manifest.status +
      " / icon " +
      icon.status +
      " / robots " +
      robots.status +
      " / sitemap " +
      sitemap.status,
  );
  console.log(
    "PASS views     " +
      EXPECTED_SCREENSHOTS.map(
        (item, index) => item.view + "=" + views[index].status,
      ).join(" / "),
  );
  console.log("PASS security  " + Object.keys(security).join(", "));
  console.log("Production verification passed for " + baseUrl.origin + ".");
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Production verification failed: " + message);
  process.exitCode = 1;
});
