#!/usr/bin/env node

import path from "node:path";

import {
  APP_NAME,
  DEFAULT_TIMEOUT_MS,
  EXPECTED_SCREENSHOTS,
  fail,
  fetchBuffer,
  launchChromium,
  loadPlaywright,
  optionValue,
  parsePng,
  parsePositiveInteger,
  positionalArgument,
  sha256,
} from "./_shared.mjs";

const args = process.argv.slice(2);

if (args.includes("--help")) {
  console.log(
    "Usage: npm run verify:github -- <github-repository> [--ref main] [--timeout 15000]\n\n" +
      "Example: npm run verify:github -- https://github.com/owner/ai-meeting-follow-up-agent",
  );
  process.exit(0);
}

const timeoutMs = parsePositiveInteger(
  optionValue(args, "--timeout") ?? DEFAULT_TIMEOUT_MS,
  "timeout",
);
const ref = optionValue(args, "--ref") ?? process.env.GITHUB_REF_NAME ?? "main";

function parseRepository(input) {
  if (!input) fail("GitHub Repository URLまたはowner/repositoryを指定してください。");
  const normalized = /^https?:\/\//iu.test(input)
    ? input
    : "https://github.com/" + input;
  let url;
  try {
    url = new URL(normalized);
  } catch {
    fail("無効なGitHub Repositoryです: " + input);
  }
  if (
    url.protocol !== "https:" ||
    url.hostname.toLowerCase() !== "github.com" ||
    url.username ||
    url.password
  ) {
    fail("Public HTTPS github.com Repositoryだけを検証できます。");
  }
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length < 2) {
    fail("owner/repositoryを判定できません: " + input);
  }
  const owner = segments[0];
  const repository = segments[1].replace(/\.git$/iu, "");
  return { owner, repository };
}

function markdownImages(markdown) {
  const images = [];
  const pattern =
    /!\[([^\]]*)\]\((?:<([^>]+)>|([^\s)]+))(?:\s+["'][^"']*["'])?\)/gu;
  for (const match of markdown.matchAll(pattern)) {
    const rawPath = (match[2] ?? match[3] ?? "").trim();
    const withoutSuffix = rawPath.split(/[?#]/u)[0];
    let decoded = withoutSuffix;
    try {
      decoded = decodeURIComponent(withoutSuffix);
    } catch {
      // The expected-path comparison below will reject malformed paths safely.
    }
    images.push({
      alt: match[1].trim(),
      path: decoded.replace(/^\.\//u, "").replace(/\\/gu, "/"),
    });
  }
  return images;
}

function encodedPath(segments) {
  return segments.map((segment) => encodeURIComponent(segment)).join("/");
}

async function verifyBrowserRenderedReadme(repositoryUrl, expectedAlts) {
  const loaded = loadPlaywright();
  const launched = await launchChromium(loaded.playwright);
  try {
    const context = await launched.browser.newContext({
      viewport: { width: 1280, height: 900 },
      locale: "ja-JP",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const response = await page.goto(repositoryUrl, {
      waitUntil: "domcontentloaded",
      timeout: Math.max(timeoutMs, 30_000),
    });
    if (!response?.ok()) {
      fail(
        "GitHub Repository UIが2xxを返しませんでした: " +
          (response?.status() ?? "no response"),
      );
    }
    const article = page.locator("article.markdown-body").last();
    await article.waitFor({
      state: "visible",
      timeout: Math.max(timeoutMs, 30_000),
    });
    await page.evaluate(async () => {
      const step = Math.max(500, Math.floor(window.innerHeight * 0.75));
      for (
        let top = 0;
        top < document.documentElement.scrollHeight;
        top += step
      ) {
        window.scrollTo({ top, behavior: "auto" });
        await new Promise((resolve) => window.setTimeout(resolve, 40));
      }
    });
    await page.waitForFunction(
      (alts) => {
        const images = [
          ...document.querySelectorAll("article.markdown-body img"),
        ];
        return alts.every((alt) =>
          images.some(
            (image) =>
              image instanceof HTMLImageElement &&
              image.alt === alt &&
              image.complete &&
              image.naturalWidth > 0 &&
              image.naturalHeight > 0,
          ),
        );
      },
      expectedAlts,
      { timeout: Math.max(timeoutMs, 30_000) },
    );
    const loadedImages = await article
      .locator("img")
      .evaluateAll(
        (images, alts) =>
          alts.map((alt) => {
            const image = images.find(
              (candidate) =>
                candidate instanceof HTMLImageElement &&
                candidate.alt === alt,
            );
            return {
              alt,
              loaded:
                image instanceof HTMLImageElement &&
                image.complete &&
                image.naturalWidth > 0 &&
                image.naturalHeight > 0,
              width:
                image instanceof HTMLImageElement ? image.naturalWidth : 0,
              height:
                image instanceof HTMLImageElement ? image.naturalHeight : 0,
            };
          }),
        expectedAlts,
      );
    for (const image of loadedImages) {
      if (!image.loaded) {
        fail("GitHub README画像がBrowserでloadされていません: " + image.alt);
      }
    }
    return {
      images: loadedImages,
      playwright: loaded.source,
      browser: launched.executablePath,
    };
  } finally {
    await launched.browser.close();
  }
}

async function main() {
  const repository = parseRepository(
    positionalArgument(args) ??
      process.env.GITHUB_REPOSITORY_URL ??
      process.env.GITHUB_REPOSITORY,
  );
  const ownerPath = encodeURIComponent(repository.owner);
  const repositoryPath = encodeURIComponent(repository.repository);
  const refPath = encodedPath(ref.split("/").filter(Boolean));
  const rawBase =
    "https://raw.githubusercontent.com/" +
    ownerPath +
    "/" +
    repositoryPath +
    "/refs/heads/" +
    refPath +
    "/";
  const readmeUrl = new URL("README.md", rawBase);
  const repositoryUrl =
    "https://github.com/" + ownerPath + "/" + repositoryPath;
  const renderedUrl = new URL(
    "https://github.com/" +
      ownerPath +
      "/" +
      repositoryPath +
      "/blob/" +
      refPath +
      "/README.md",
  );

  const [readmeResult, renderedResult] = await Promise.all([
    fetchBuffer(readmeUrl, {
      accept: "text/plain,text/markdown",
      timeoutMs,
      maxBytes: 2 * 1024 * 1024,
    }),
    fetchBuffer(renderedUrl, {
      accept: "text/html,application/xhtml+xml",
      timeoutMs,
      maxBytes: 8 * 1024 * 1024,
    }),
  ]);
  const markdown = readmeResult.buffer.toString("utf8");
  const renderedHtml = renderedResult.buffer.toString("utf8");
  if (!markdown.includes(APP_NAME)) {
    fail("GitHub READMEに「" + APP_NAME + "」がありません。");
  }

  const images = markdownImages(markdown);
  const expectedPaths = EXPECTED_SCREENSHOTS.map(
    ({ file }) => "docs/screenshots/" + file,
  );
  const expectedSet = new Set(expectedPaths);
  const screenshotImages = images.filter(
    (image) =>
      image.path.startsWith("docs/screenshots/") &&
      image.path.toLowerCase().endsWith(".png"),
  );
  if (screenshotImages.length !== expectedPaths.length) {
    fail(
      "READMEのdocs/screenshots PNGは正確に5枚必要です: actual=" +
        screenshotImages.length,
    );
  }
  for (const expectedPath of expectedPaths) {
    const matches = screenshotImages.filter(
      (image) => image.path === expectedPath,
    );
    if (matches.length !== 1) {
      fail(
        "READMEに画像Markdownが正確に1件必要です: " +
          expectedPath +
          " actual=" +
          matches.length,
      );
    }
    if (!matches[0].alt) {
      fail("README画像のAlt textが空です: " + expectedPath);
    }
  }
  const unexpected = screenshotImages.filter(
    (image) => !expectedSet.has(image.path),
  );
  if (unexpected.length > 0) {
    fail(
      "READMEに想定外のProduction screenshotがあります: " +
        unexpected.map((image) => image.path).join(", "),
    );
  }

  let renderedComparable = renderedHtml.replaceAll("&amp;", "&");
  try {
    renderedComparable = decodeURIComponent(renderedComparable);
  } catch {
    // GitHub HTML can contain unrelated percent tokens.
  }

  const results = [];
  for (const expectedPath of expectedPaths) {
    const imageUrl = new URL(encodedPath(expectedPath.split("/")), rawBase);
    const image = await fetchBuffer(imageUrl, {
      accept: "image/png",
      timeoutMs,
      maxBytes: 12 * 1024 * 1024,
    });
    const contentType = (
      image.response.headers.get("content-type") ?? ""
    ).toLowerCase();
    if (!contentType.includes("image/png")) {
      fail(
        expectedPath +
          "がimage/pngを返していません: " +
          (contentType || "missing"),
      );
    }
    const dimensions = parsePng(image.buffer, expectedPath);
    if (
      dimensions.width !== 1440 ||
      dimensions.height < 1000 ||
      image.buffer.byteLength < 10_000
    ) {
      fail(
        expectedPath +
          "の画像品質を検証できません: " +
          dimensions.width +
          "x" +
          dimensions.height +
          ", " +
          image.buffer.byteLength +
          " bytes",
      );
    }
    const basename = path.posix.basename(expectedPath);
    if (!renderedComparable.includes(basename)) {
      fail("GitHubのRendered README HTMLに画像参照がありません: " + basename);
    }
    results.push({
      path: expectedPath,
      bytes: image.buffer.byteLength,
      hash: sha256(image.buffer),
      ...dimensions,
    });
  }

  const expectedAlts = expectedPaths.map(
    (expectedPath) =>
      screenshotImages.find((image) => image.path === expectedPath).alt,
  );
  const browserResult = await verifyBrowserRenderedReadme(
    repositoryUrl,
    expectedAlts,
  );
  for (const result of results) {
    console.log(
      "PASS " +
        result.path +
        " " +
        result.width +
        "x" +
        result.height +
        " " +
        result.bytes +
        " bytes sha256=" +
        result.hash,
    );
  }
  console.log("Playwright: " + browserResult.playwright);
  console.log("Browser: " + browserResult.browser);
  console.log(
    "PASS GitHub Browser-rendered README " +
      browserResult.images.length +
      "/" +
      expectedPaths.length +
      " images loaded",
  );
  console.log(
    "GitHub README verification passed: " +
      repositoryUrl +
      " (" +
      ref +
      ")",
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("GitHub README verification failed: " + message);
  process.exitCode = 1;
});
