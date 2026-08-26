#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { PROJECT_ROOT, fail } from "./_shared.mjs";

const args = process.argv.slice(2);

if (args.includes("--help")) {
  console.log(
    "Usage: npm run secret:scan -- [--no-history]\n\n" +
      "Current workspaceを検査し、Project rootが独立Git Repositoryの場合はGit historyの追加行も検査します。検出時にSecret本文は出力しません。",
  );
  process.exit(0);
}

const ignoredDirectories = new Set([
  ".git",
  ".next",
  ".vercel",
  "node_modules",
  "coverage",
  "dist",
  "build",
  "out",
  "playwright-report",
  "test-results",
  "tmp",
]);
const ignoredContentPaths = new Set(["scripts/secret-scan.mjs"]);
const maximumTextBytes = 8 * 1024 * 1024;

const rules = [
  { name: "Private key", pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/gu },
  { name: "AWS access key", pattern: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/gu },
  { name: "GitHub token", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/gu },
  { name: "OpenAI token", pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/gu },
  { name: "Anthropic token", pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/gu },
  { name: "Google API key", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/gu },
  { name: "Slack token", pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/gu },
  { name: "Stripe secret", pattern: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/gu },
  { name: "JWT", pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/gu },
  { name: "Credential in URL", pattern: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@[^\s/"']+/giu },
  {
    name: "Credential assignment",
    pattern: /\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|password|passwd|secret)\b\s*[:=]\s*["']?([A-Za-z0-9+/_=-]{16,})/giu,
    valueGroup: 1,
  },
];

const placeholderPattern = /(?:example|placeholder|changeme|replace[_-]?me|dummy|sample|not[_-]?set|undefined|null|demo|test[_-]?only)/iu;

function normalizeRelative(filePath) {
  return path.relative(PROJECT_ROOT, filePath).replace(/\\/gu, "/");
}

function isSuspiciousFilename(relativePath) {
  const name = path.posix.basename(relativePath).toLowerCase();
  if (name === ".env.example") return false;
  return (
    name === ".env" ||
    name.startsWith(".env.") ||
    /\.(?:pem|key|p12|pfx)$/iu.test(name) ||
    /(?:service[-_]?account|credentials?|secrets?)[^/]*\.json$/iu.test(name)
  );
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let cursor = 0; cursor < index; cursor += 1) {
    if (text.charCodeAt(cursor) === 10) line += 1;
  }
  return line;
}

function scanText(text, label) {
  const findings = [];
  for (const rule of rules) {
    rule.pattern.lastIndex = 0;
    for (const match of text.matchAll(rule.pattern)) {
      const candidate = rule.valueGroup ? match[rule.valueGroup] ?? "" : match[0];
      if (rule.valueGroup && placeholderPattern.test(candidate)) continue;
      if (
        rule.name === "Credential in URL" &&
        /(?:^|\/)tests?(?:\/|$)/iu.test(label) &&
        /^https:\/\/user:password@example\.(?:com|test|invalid)$/iu.test(candidate)
      ) {
        continue;
      }
      findings.push({
        source: label,
        line: lineNumberAt(text, match.index ?? 0),
        rule: rule.name,
      });
    }
  }
  return findings;
}

async function collectFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectFiles(fullPath));
    if (entry.isFile()) files.push(fullPath);
  }
  return files;
}

async function scanWorkspace() {
  const findings = [];
  let scannedFiles = 0;
  for (const filePath of await collectFiles(PROJECT_ROOT)) {
    const relative = normalizeRelative(filePath);
    if (isSuspiciousFilename(relative)) {
      findings.push({ source: relative, line: 0, rule: "Sensitive filename" });
    }
    if (ignoredContentPaths.has(relative)) continue;
    const stats = await lstat(filePath);
    if (stats.size > maximumTextBytes) continue;
    const buffer = await readFile(filePath);
    if (buffer.includes(0)) continue;
    scannedFiles += 1;
    findings.push(...scanText(buffer.toString("utf8"), relative));
  }
  return { findings, scannedFiles };
}

function runGit(arguments_, options = {}) {
  return spawnSync("git", arguments_, {
    cwd: PROJECT_ROOT,
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 128 * 1024 * 1024,
    ...options,
  });
}

function standaloneGitRoot() {
  const result = runGit(["rev-parse", "--show-toplevel"]);
  if (result.status !== 0) return null;
  const root = path.resolve(result.stdout.trim());
  return root.toLowerCase() === PROJECT_ROOT.toLowerCase() ? root : null;
}

function scanHistory() {
  if (args.includes("--no-history")) {
    return { findings: [], commits: 0, status: "disabled" };
  }
  if (!standaloneGitRoot()) {
    return { findings: [], commits: 0, status: "not-standalone-repository" };
  }

  const result = runGit([
    "log",
    "--all",
    "--format=commit:%H",
    "--patch",
    "--no-ext-diff",
    "--no-textconv",
    "--",
    ".",
  ]);
  if (result.error || result.status !== 0) {
    fail(
      "Git history scanを実行できません: " +
        (result.error?.message ?? result.stderr.trim()),
    );
  }

  const findings = [];
  let commit = "unknown";
  let currentFile = "";
  let commits = 0;
  for (const line of result.stdout.split(/\r?\n/u)) {
    if (line.startsWith("commit:")) {
      commit = line.slice("commit:".length).trim();
      commits += 1;
      continue;
    }
    if (line.startsWith("+++ b/")) {
      currentFile = line.slice("+++ b/".length).trim().replace(/\\/gu, "/");
      continue;
    }
    if (!line.startsWith("+") || line.startsWith("+++")) continue;
    if (!currentFile || ignoredContentPaths.has(currentFile)) continue;
    if (currentFile.split("/").some((part) => ignoredDirectories.has(part))) continue;
    const addedText = line.slice(1);
    findings.push(...scanText(addedText, commit.slice(0, 12) + ":" + currentFile));
  }
  return { findings, commits, status: "scanned" };
}

async function main() {
  const workspace = await scanWorkspace();
  const history = scanHistory();
  const findings = [...workspace.findings, ...history.findings];

  if (findings.length > 0) {
    console.error(
      "Secret scan found " +
        findings.length +
        " potential issue(s). Values are redacted.",
    );
    for (const finding of findings) {
      console.error(
        "FAIL " +
          finding.source +
          (finding.line ? ":" + finding.line : "") +
          " [" +
          finding.rule +
          "]",
      );
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    "PASS workspace " + workspace.scannedFiles + " text files / 0 findings",
  );
  if (history.status === "scanned") {
    console.log("PASS history   " + history.commits + " commits / 0 findings");
  } else if (history.status === "disabled") {
    console.log("SKIP history   --no-history was specified");
  } else {
    console.log("SKIP history   Project is not yet a standalone Git repository");
  }
  console.log("Secret scan passed. No secret values were printed.");
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Secret scan failed: " + message);
  process.exitCode = 1;
});
