#!/usr/bin/env node
/**
 * Compliance lint for /preview/* pages (PASS/FAIL gate).
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const previewRoot = join(root, "preview");

const BANNER_NEEDLE =
  "Private redesign preview by NewCo Studio</strong> — Prepared as an unsolicited concept for";
const VAT_LINE = "Prices as stated. VAT is not charged.";
const ROBOTS_META = 'name="robots" content="noindex, nofollow, noarchive"';
const BANNED = [
  /\bAI\b/i,
  /NewCo Studio UK/i,
  /Benson/i,
  /OX10/i,
  /\bfake\b/i,
  /4\.9\s*★/,
  /4\.9\s*\*/,
];
const ANALYTICS = [
  /googletagmanager/i,
  /google-analytics/i,
  /gtag\(/i,
  /facebook\.net/i,
  /fbevents/i,
  /cloudflareinsights/i,
  /static\.cloudflareinsights/i,
  /hotjar/i,
  /clarity\.ms/i,
];
const EXT_IMG = /<img[^>]+src=["']https?:\/\//i;

function listPreviewHtml() {
  if (!existsSync(previewRoot)) return [];
  return readdirSync(previewRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => join(previewRoot, d.name, "index.html"))
    .filter((f) => existsSync(f));
}

function checkRobotsTxt() {
  const txt = readFileSync(join(root, "robots.txt"), "utf8");
  const blocks = txt.split(/(?=User-agent:)/i).filter((b) => /User-agent:/i.test(b));
  const fails = [];
  if (!blocks.length) fails.push("robots.txt has no User-agent blocks");
  for (const block of blocks) {
    const ua = (block.match(/User-agent:\s*(.+)/i) || [, "?"])[1].trim();
    if (!/Disallow:\s*\/preview\//i.test(block)) {
      fails.push(`robots.txt User-agent ${ua} missing Disallow: /preview/`);
    }
  }
  return fails;
}

function checkConsentUnchecked(html) {
  const m = html.match(/<label class="consent">[\s\S]*?<input([^>]+type=["']checkbox["'][^>]*)>/i);
  if (!m) return ["consent checkbox missing"];
  const attrs = m[1];
  if (/\bchecked\b/i.test(attrs)) return ["consent checkbox must be unchecked by default"];
  return [];
}

function lintFile(file) {
  const html = readFileSync(file, "utf8");
  const fails = [];
  if (!html.includes(ROBOTS_META)) fails.push("missing noindex, nofollow, noarchive meta");
  if (!html.includes(BANNER_NEEDLE)) fails.push("verbatim sticky banner string missing");
  if (!html.includes(VAT_LINE)) fails.push("VAT line missing");
  if (!html.includes("Online only, written-only delivery — files and hosting stay in your name, no monthly tie-in.")) {
    fails.push("written-only delivery line missing");
  }
  if (!html.includes("[Quote form — wired to your inbox if you go ahead]")) {
    fails.push("static quote CTA missing");
  }
  if (!html.includes("[Your project photo here]")) fails.push("photo placeholder missing");
  if (!html.includes("[Space for your verified Google reviews]")) fails.push("reviews placeholder missing");
  if (!html.includes('action="https://api.web3forms.com/submit"')) fails.push("web3forms action missing");
  if (!html.includes('access_key" value="7d1b464a-34b7-421f-9262-3d87ccdfbcb6"')) {
    fails.push("web3forms access_key missing");
  }
  if (!html.includes('name="botcheck"')) fails.push("honeypot botcheck missing");
  if (!html.includes("../../privacy.html")) fails.push("privacy link missing");
  if (EXT_IMG.test(html)) fails.push("external scraped image detected");
  for (const re of ANALYTICS) {
    if (re.test(html)) fails.push(`analytics/tracker pattern: ${re}`);
  }
  for (const re of BANNED) {
    if (re.test(html)) fails.push(`banned pattern: ${re}`);
  }
  fails.push(...checkConsentUnchecked(html));
  const bytes = Buffer.byteLength(html, "utf8");
  if (bytes > 25 * 1024) fails.push(`page size ${bytes} exceeds 25KB`);
  return fails;
}

function main() {
  const fails = [];
  fails.push(...checkRobotsTxt().map((f) => `robots.txt: ${f}`));

  const sitemap = readFileSync(join(root, "sitemap.xml"), "utf8");
  if (/\/preview\//i.test(sitemap)) fails.push("sitemap.xml contains /preview/ URL");

  const files = listPreviewHtml();
  if (files.length < 1) fails.push("no preview HTML files found");

  for (const file of files) {
    const rel = file.replace(root + "/", "");
    const fileFails = lintFile(file);
    for (const f of fileFails) fails.push(`${rel}: ${f}`);
  }

  if (fails.length) {
    console.error("COMPLIANCE FAIL");
    for (const f of fails) console.error(" -", f);
    process.exit(1);
  }
  console.log(`COMPLIANCE PASS (${files.length} pages)`);
}

main();
