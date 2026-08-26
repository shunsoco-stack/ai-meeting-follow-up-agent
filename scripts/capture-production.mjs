#!/usr/bin/env node

import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";

import {
  APP_NAME,
  DEFAULT_TIMEOUT_MS,
  EXPECTED_SCREENSHOTS,
  PROJECT_ROOT,
  assertHealthContract,
  assertNoBrowserErrors,
  assertNoHorizontalOverflow,
  assertNoSendControl,
  assertPathInside,
  collectBrowserErrors,
  fetchBuffer,
  inspectPngFile,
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
    "Usage: npm run capture:production -- <production-url> [options]\n\n" +
      "Options:\n" +
      "  --output <dir>    出力先（default: docs/screenshots）\n" +
      "  --timeout <ms>    画面待機上限（default: 30000）\n" +
      "  --allow-local     HTTP/localhostをLocal検証用に許可\n" +
      "  --headed          Browserを表示して実行\n\n" +
      "input/actions/review/dashboard/continuityを1440x1000で撮影します。",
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
  throw new Error("Production Screenshotにlocalhost / Private addressは使用できません。");
}

const outputInput = optionValue(args, "--output") ?? "docs/screenshots";
const outputDirectory = assertPathInside(
  PROJECT_ROOT,
  path.resolve(PROJECT_ROOT, outputInput),
  "Screenshot output",
);

async function verifyHealth() {
  const result = await fetchBuffer(new URL("/api/health", baseUrl), {
    accept: "application/json",
    timeoutMs,
  });
  let body;
  try {
    body = JSON.parse(result.buffer.toString("utf8"));
  } catch {
    throw new Error("撮影前Health checkがJSONではありません。");
  }
  assertHealthContract(body);
}

async function captureView(context, directory, item) {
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
    await page.addStyleTag({
      content:
        "*,*::before,*::after{animation-duration:.001ms!important;animation-delay:0ms!important;transition-duration:.001ms!important;scroll-behavior:auto!important;caret-color:transparent!important}",
    });
    await waitForStablePage(page);
    await assertNoHorizontalOverflow(page, item.label);
    await assertNoSendControl(page, item.label);

    const target = path.join(directory, item.file);
    await page.screenshot({
      path: target,
      fullPage: true,
      animations: "disabled",
      caret: "hide",
      type: "png",
    });
    await page.waitForTimeout(80);
    assertNoBrowserErrors(errors, item.label);

    const metadata = await inspectPngFile(target);
    if (
      metadata.width !== 1440 ||
      metadata.height < 1000 ||
      metadata.bytes < 10_000
    ) {
      throw new Error(
        item.file +
          "の出力を検証できません: " +
          metadata.width +
          "x" +
          metadata.height +
          ", " +
          metadata.bytes +
          " bytes",
      );
    }
    return { file: item.file, view: item.view, ...metadata };
  } finally {
    await page.close();
  }
}

async function main() {
  await verifyHealth();
  await mkdir(outputDirectory, { recursive: true });
  const temporaryDirectory = await mkdtemp(
    path.join(outputDirectory, ".capture-"),
  );
  assertPathInside(outputDirectory, temporaryDirectory, "Temporary capture");

  let browser;
  try {
    const loaded = loadPlaywright();
    const launched = await launchChromium(loaded.playwright, {
      headed: args.includes("--headed"),
    });
    browser = launched.browser;
    console.log("Playwright: " + loaded.source);
    console.log("Browser: " + launched.executablePath);

    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      deviceScaleFactor: 1,
      locale: "ja-JP",
      timezoneId: "Asia/Tokyo",
      colorScheme: "light",
      reducedMotion: "reduce",
    });

    const captures = [];
    for (const item of EXPECTED_SCREENSHOTS) {
      captures.push(await captureView(context, temporaryDirectory, item));
    }

    for (const item of captures) {
      const source = assertPathInside(
        temporaryDirectory,
        path.join(temporaryDirectory, item.file),
        "Temporary screenshot",
      );
      const destination = assertPathInside(
        outputDirectory,
        path.join(outputDirectory, item.file),
        "Final screenshot",
      );
      if (!existsSync(source)) {
        throw new Error("Temporary screenshotがありません: " + item.file);
      }
      await copyFile(source, destination);
    }

    for (const item of captures) {
      console.log(
        "PASS " +
          item.file +
          " view=" +
          item.view +
          " " +
          item.width +
          "x" +
          item.height +
          " " +
          item.bytes +
          " bytes sha256=" +
          item.hash,
      );
    }
    console.log(
      "Captured exactly " +
        captures.length +
        " Production screenshots from " +
        baseUrl.origin +
        " into " +
        outputDirectory +
        ".",
    );
  } finally {
    if (browser) await browser.close().catch(() => undefined);
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Production screenshot capture failed: " + message);
  process.exitCode = 1;
});
