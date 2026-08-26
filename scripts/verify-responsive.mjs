#!/usr/bin/env node

import {
  APP_NAME,
  DEFAULT_TIMEOUT_MS,
  EXPECTED_SCREENSHOTS,
  assertHealthContract,
  assertNoBrowserErrors,
  assertNoHorizontalOverflow,
  assertNoSendControl,
  collectBrowserErrors,
  fetchBuffer,
  isLocalHostname,
  launchChromium,
  loadPlaywright,
  normalizeHttpUrl,
  optionValue,
  parsePositiveInteger,
  positionalArgument,
  waitForExpectedView,
  waitForStablePage,
} from "./_shared.mjs";

const args = process.argv.slice(2);

if (args.includes("--help")) {
  console.log(
    "Usage: npm run verify:responsive -- <production-url> [--timeout 30000] [--allow-local] [--headed]\n\n" +
      "5つのdirect query viewを390x844で検証し、overflow、Browser error、送信操作を検査します。",
  );
  process.exit(0);
}

const allowLocal = args.includes("--allow-local");
const timeoutMs = parsePositiveInteger(
  optionValue(args, "--timeout") ?? Math.max(DEFAULT_TIMEOUT_MS, 30_000),
  "timeout",
);
const baseUrl = normalizeHttpUrl(
  positionalArgument(args) ?? process.env.PRODUCTION_URL,
  { requireHttps: !allowLocal },
);
if (!allowLocal && isLocalHostname(baseUrl.hostname)) {
  throw new Error("Production responsive QAにlocalhost / Private addressは使用できません。");
}

async function verifyHealth() {
  const result = await fetchBuffer(new URL("/api/health", baseUrl), {
    accept: "application/json",
    timeoutMs,
  });
  let body;
  try {
    body = JSON.parse(result.buffer.toString("utf8"));
  } catch {
    throw new Error("Responsive QA前Health checkがJSONではありません。");
  }
  assertHealthContract(body);
}

async function verifyView(context, item) {
  const page = await context.newPage();
  const errors = collectBrowserErrors(page);
  try {
    const url = new URL("/", baseUrl);
    url.searchParams.set("view", item.view);
    const response = await page.goto(url.href, {
      waitUntil: "domcontentloaded",
      timeout: timeoutMs,
    });
    if (!response?.ok()) {
      throw new Error(
        url.pathname +
          url.search +
          " が2xxを返しませんでした: " +
          (response?.status() ?? "no response"),
      );
    }
    await page
      .waitForLoadState("networkidle", { timeout: Math.min(timeoutMs, 8_000) })
      .catch(() => undefined);
    const title = await page.title();
    if (!title.includes(APP_NAME)) {
      throw new Error(
        item.label + " のdocument titleにApplication名がありません: " + title,
      );
    }
    await waitForExpectedView(page, item, timeoutMs);
    await waitForStablePage(page);
    const layout = await assertNoHorizontalOverflow(page, item.label);
    await assertNoSendControl(page, item.label);
    assertNoBrowserErrors(errors, item.label);
    return {
      view: item.view,
      viewport: layout.viewport,
      pageWidth: layout.pageWidth,
    };
  } finally {
    await page.close();
  }
}

async function main() {
  await verifyHealth();
  const loaded = loadPlaywright();
  const launched = await launchChromium(loaded.playwright, {
    headed: args.includes("--headed"),
  });
  console.log("Playwright: " + loaded.source);
  console.log("Browser: " + launched.executablePath);

  try {
    const context = await launched.browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
      locale: "ja-JP",
      timezoneId: "Asia/Tokyo",
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    const results = [];
    for (const item of EXPECTED_SCREENSHOTS) {
      results.push(await verifyView(context, item));
    }
    for (const result of results) {
      console.log(
        "PASS mobile " +
          result.view +
          " 390x844 · no overflow · no Browser error · no send action",
      );
    }
    console.log(
      "Responsive verification passed for " +
        results.length +
        " views at " +
        baseUrl.origin +
        ".",
    );
  } finally {
    await launched.browser.close();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Responsive verification failed: " + message);
  process.exitCode = 1;
});
