import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const APP_ID = "ai-meeting-follow-up-agent";
export const APP_NAME = "AI会議フォローアップエージェント";
export const DEFAULT_TIMEOUT_MS = 15_000;
export const PROJECT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

export const EXPECTED_SCREENSHOTS = Object.freeze([
  {
    file: "01-meeting-input.png",
    label: "Meeting Input",
    view: "input",
    markers: ["Meeting Input", "会議入力"],
  },
  {
    file: "02-decisions-action-items.png",
    label: "Decisions / Action Items",
    view: "actions",
    markers: ["Decisions / Action Items", "Decision", "Action Item", "決定事項"],
  },
  {
    file: "03-missing-owner-due-date.png",
    label: "Missing Information",
    view: "review",
    markers: ["Missing Information", "Needs Review", "不足情報"],
  },
  {
    file: "04-follow-up-dashboard.png",
    label: "Follow-up Dashboard",
    view: "dashboard",
    markers: ["Follow-up Dashboard", "Follow-up", "フォローアップ"],
  },
  {
    file: "05-reminder-next-agenda.png",
    label: "Reminder / Next Agenda",
    view: "continuity",
    markers: ["Reminder / Next Agenda", "Next Agenda", "Agenda Draft", "次回会議"],
  },
]);

export function fail(message) {
  throw new Error(message);
}

export function normalizeHttpUrl(input, { requireHttps = false } = {}) {
  if (!input) fail("URLを引数または環境変数で指定してください。");

  let url;
  try {
    url = new URL(input);
  } catch {
    fail("無効なURLです: " + input);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    fail("URLはHTTP/HTTPSで指定してください: " + url.protocol);
  }
  if (requireHttps && url.protocol !== "https:") {
    fail("Production URLはHTTPSで指定してください。Local確認だけは--allow-localを利用できます。");
  }
  if (url.username || url.password) {
    fail("認証情報を含むURLは使用できません。");
  }
  url.pathname = "/";
  url.search = "";
  url.hash = "";
  return url;
}

export function isLocalHostname(hostname) {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/gu, "");
  const ipv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/u.test(normalized)
    ? normalized.split(".").map(Number)
    : null;
  if (ipv4?.every((part) => part >= 0 && part <= 255)) {
    const [first, second] = ipv4;
    return (
      first === 0 ||
      first === 10 ||
      first === 127 ||
      (first === 100 && second >= 64 && second <= 127) ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      first >= 224
    );
  }
  return (
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized.endsWith(".local") ||
    normalized === "metadata" ||
    normalized === "metadata.google.internal" ||
    normalized === "::1" ||
    normalized === "::" ||
    /^f[cd][0-9a-f]:/u.test(normalized) ||
    /^fe[89ab][0-9a-f]:/u.test(normalized) ||
    /^ff[0-9a-f]{2}:/u.test(normalized)
  );
}

export function parsePositiveInteger(value, label) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    fail(label + "は正の整数で指定してください: " + value);
  }
  return parsed;
}

export async function fetchBuffer(
  url,
  {
    accept = "*/*",
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxBytes = 8 * 1024 * 1024,
    method = "GET",
  } = {},
) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        accept,
        "user-agent": APP_ID + "-qa/1.0",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    fail("Request failed for " + url + ": " + reason);
  }

  if (!response.ok) {
    fail(
      "Expected 2xx for " +
        url +
        ", received " +
        response.status +
        " " +
        response.statusText +
        ".",
    );
  }

  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    fail("Response is too large for " + url + ": " + declaredLength + " bytes.");
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > maxBytes) {
    fail("Response exceeded " + maxBytes + " bytes for " + url + ".");
  }

  return { response, buffer };
}

export function assertContentType(response, expected, label) {
  const actual = (response.headers.get("content-type") ?? "").toLowerCase();
  if (!expected.some((value) => actual.includes(value))) {
    fail(label + "のContent-Typeが不正です: " + (actual || "missing"));
  }
}

export function assertHealthContract(body) {
  const expected = {
    status: "ok",
    app: APP_ID,
    delayDetection: "code-only",
    autoSend: false,
    humanReviewRequired: true,
    autoTaskMutation: false,
  };
  const mismatches = Object.entries(expected)
    .filter(([key, value]) => !Object.is(body?.[key], value))
    .map(([key, value]) => key + "=" + JSON.stringify(value));
  if (mismatches.length > 0) {
    fail(
      "Health responseが期待するMeeting Follow-up安全契約と一致しません: " +
        mismatches.join(", "),
    );
  }
  return body;
}

export function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export function parsePng(buffer, label = "PNG") {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buffer.byteLength < 24 || !buffer.subarray(0, 8).equals(signature)) {
    fail(label + "は有効なPNGではありません。");
  }
  if (buffer.toString("ascii", 12, 16) !== "IHDR") {
    fail(label + "にIHDR chunkがありません。");
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width <= 0 || height <= 0) fail(label + "の画像サイズが不正です。");
  return { width, height };
}

export async function inspectPngFile(filePath) {
  const buffer = await readFile(filePath);
  return {
    bytes: buffer.byteLength,
    hash: sha256(buffer),
    ...parsePng(buffer, path.basename(filePath)),
  };
}

export function assertPathInside(basePath, candidatePath, label = "path") {
  const base = path.resolve(basePath);
  const candidate = path.resolve(candidatePath);
  const relative = path.relative(base, candidate);
  if (relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))) {
    return candidate;
  }
  fail(label + "はProject内で指定してください: " + candidate);
}

export function optionValue(args, name) {
  const exactIndex = args.indexOf(name);
  if (exactIndex >= 0) {
    const value = args[exactIndex + 1];
    if (!value || value.startsWith("--")) fail(name + "の値がありません。");
    return value;
  }
  const prefix = name + "=";
  const joined = args.find((argument) => argument.startsWith(prefix));
  return joined?.slice(prefix.length);
}

export function positionalArgument(args) {
  const optionsWithValues = new Set(["--timeout", "--output", "--ref"]);
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (optionsWithValues.has(argument)) {
      index += 1;
      continue;
    }
    if (!argument.startsWith("-")) return argument;
  }
  return undefined;
}

export function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const explicit = process.env.PLAYWRIGHT_MODULE_PATH;
  const workspaceModules = process.env.CODEX_WORKSPACE_NODE_MODULES;
  const bundledModules = path.join(
    os.homedir(),
    ".cache",
    "codex-runtimes",
    "codex-primary-runtime",
    "dependencies",
    "node",
    "node_modules",
  );
  const candidates = [
    "playwright",
    "playwright-core",
    explicit,
    explicit && path.basename(explicit).toLowerCase() !== "playwright"
      ? path.join(explicit, "playwright")
      : undefined,
    workspaceModules ? path.join(workspaceModules, "playwright") : undefined,
    path.join(bundledModules, "playwright"),
    path.join(bundledModules, "playwright-core"),
  ].filter(Boolean);
  const attempts = [];

  for (const candidate of candidates) {
    try {
      const loaded = require(candidate);
      if (loaded?.chromium) return { playwright: loaded, source: candidate };
      attempts.push(candidate + " (chromium exportなし)");
    } catch (error) {
      const reason = error instanceof Error ? error.code ?? error.message : String(error);
      attempts.push(candidate + " (" + reason + ")");
    }
  }
  fail(
    "Playwrightを解決できません。playwrightをinstallするかPLAYWRIGHT_MODULE_PATHを指定してください。\n" +
      attempts.join("\n"),
  );
}

function browserExecutableCandidates(playwright) {
  const candidates = [process.env.PLAYWRIGHT_BROWSER_EXECUTABLE];
  try {
    candidates.push(playwright.chromium.executablePath());
  } catch {
    // A system browser can still be used when Playwright-managed browsers are absent.
  }

  if (process.platform === "win32") {
    const programFiles = process.env.ProgramFiles;
    const programFilesX86 = process.env["ProgramFiles(x86)"];
    const localAppData = process.env.LOCALAPPDATA;
    candidates.push(
      programFiles && path.join(programFiles, "Google", "Chrome", "Application", "chrome.exe"),
      programFilesX86 && path.join(programFilesX86, "Google", "Chrome", "Application", "chrome.exe"),
      localAppData && path.join(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
      programFiles && path.join(programFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
      programFilesX86 && path.join(programFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
    );
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    );
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/usr/bin/microsoft-edge",
    );
  }
  return [...new Set(candidates.filter((candidate) => candidate && existsSync(candidate)))];
}

export async function launchChromium(playwright, { headed = false } = {}) {
  const executables = browserExecutableCandidates(playwright);
  const attempts = executables.length > 0 ? executables : [undefined];
  const failures = [];
  for (const executablePath of attempts) {
    try {
      const browser = await playwright.chromium.launch({
        headless: !headed,
        executablePath,
        args: ["--disable-dev-shm-usage"],
      });
      return {
        browser,
        executablePath: executablePath ?? "Playwright managed Chromium",
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      failures.push((executablePath ?? "managed Chromium") + ": " + reason);
    }
  }
  fail(
    "Chromiumを起動できません。PLAYWRIGHT_BROWSER_EXECUTABLEで実Browserを指定できます。\n" +
      failures.join("\n"),
  );
}

export function collectBrowserErrors(page) {
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push("console: " + message.text());
  });
  page.on("pageerror", (error) => errors.push("pageerror: " + error.message));
  return errors;
}

export function assertNoBrowserErrors(errors, label) {
  if (errors.length > 0) {
    fail(label + "でBrowser errorを検出しました: " + errors.join(" | "));
  }
}

export async function waitForExpectedView(page, item, timeoutMs) {
  const candidates = [
    page.getByTestId("view-" + item.view),
    ...item.markers.map((marker) => page.getByText(marker, { exact: false }).first()),
  ];
  try {
    await Promise.any(
      candidates.map((locator) =>
        locator.waitFor({ state: "visible", timeout: timeoutMs }),
      ),
    );
  } catch {
    fail(
      item.label +
        "を表示できません。data-testid=view-" +
        item.view +
        " または表示markerを確認してください。",
    );
  }
}

export async function waitForStablePage(page) {
  await page.evaluate(async () => {
    if (document.fonts?.ready) await document.fonts.ready;
    window.scrollTo({ top: 0, behavior: "auto" });
  });
  await page.waitForTimeout(120);
}

export async function assertNoHorizontalOverflow(page, label) {
  const layout = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body?.scrollWidth ?? 0,
    errorOverlay: Boolean(
      document.querySelector("[data-nextjs-dialog], .vite-error-overlay"),
    ),
  }));
  const pageWidth = Math.max(layout.documentWidth, layout.bodyWidth);
  if (pageWidth > layout.viewport + 1) {
    fail(label + " horizontal overflow: " + pageWidth + " > " + layout.viewport);
  }
  if (layout.errorOverlay) {
    fail(label + "でFramework error overlayを検出しました。");
  }
  return { ...layout, pageWidth };
}

export async function assertNoSendControl(page, label) {
  for (const name of ["送信", "自動送信", "Send"]) {
    if (await page.getByRole("button", { name, exact: true }).count()) {
      fail(label + "に自動送信につながるButtonがあります: " + name);
    }
  }
}
