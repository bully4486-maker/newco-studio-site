#!/usr/bin/env node
/**
 * Compliance lint for /preview/* pages (PASS/FAIL gate).
 * Enforces Compliance 9.4/10 + zero bracketed/defensive copy.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const previewRoot = join(root, "preview");

const EXPECTED_SLUGS = [
  "am-window-cleaning-a4f2",
  "neales-taxis-b8c1",
  "hammond-construction-c3e7",
  "gb-fencing-landscaping-d9a5",
  "thanet-building-groundworks-e2f4",
  "innolight-f6b8",
  "reactive-roofing-uk-7a3d",
  "i-glazing-8c5e",
  "tb-joinery-9d1b",
  "invest-property-specialists-4e6a",
];

const BANNER_NEEDLE =
  "Private redesign preview by NewCo Studio</strong> — Prepared as an unsolicited concept for";
const VAT_LINE = "Prices as stated. VAT is not charged.";
const DELIVERY_LINE =
  "Online only, written-only delivery — files and hosting stay in your name, no monthly tie-in.";
const ROBOTS_META = 'name="robots" content="noindex, nofollow, noarchive"';

const REQUIRED = [
  ["Request a quote (preview)", "clean preview quote CTA"],
  ["Explore services", "primary Explore services CTA"],
  ["Core services across ", "agency services subhead"],
  ["Built to showcase your real work and customer feedback.", "proof band lead"],
  ["Your project gallery", "project gallery pill"],
  ["Your verified Google reviews", "reviews pill"],
  ["Swap in your own completed job photos when you go live.", "gallery caption"],
  ["Ready to connect your real customer reviews — zero placeholder scores.", "reviews caption"],
  ["Local ", "trust strip local specialists"],
  ["Clear written quotes", "trust strip quotes"],
  ["Mobile-ready design", "trust strip mobile"],
  ["£99 Launch", "launch price card"],
  ["£199 Standard", "standard price card"],
  ["Most popular", "standard popular badge"],
  ['class="brand-copy"', "brand-copy wrapper for mono fix"],
  [".brand .mono{", "dedicated .brand .mono CSS"],
  ["aria-disabled=\"true\"", "disabled preview quote CTA"],
];

const BANNED_STRINGS = [
  "[Quote form — wired to your inbox if you go ahead]",
  "Freshly written service outlines for this concept — not copied from any existing website.",
  "Placeholders only — no scraped images or invented review scores.",
  "[Your project photo here]",
  "[Space for your verified Google reviews]",
  "NewCo Studio UK",
];

const BANNED = [
  /\bAI\b/i,
  /NewCo Studio UK/i,
  /Benson/i,
  /OX10/i,
  /\bfake\b/i,
  /4\.9\s*★/,
  /4\.9\s*\*/,
  /★{2,}/,
  /\bstars?\b/i,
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
const EXT_LINK = /<(?:link|script)[^>]+(?:href|src)=["']https?:\/\//i;

function listPreviewHtml() {
  if (!existsSync(previewRoot)) return [];
  return readdirSync(previewRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("_"))
    .map((d) => ({ slug: d.name, file: join(previewRoot, d.name, "index.html") }))
    .filter((x) => existsSync(x.file));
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
  if (!html.includes(DELIVERY_LINE)) fails.push("written-only delivery line missing");
  for (const [needle, label] of REQUIRED) {
    if (!html.includes(needle)) fails.push(`missing required: ${label}`);
  }
  for (const bad of BANNED_STRINGS) {
    if (html.includes(bad)) fails.push(`banned defensive/bracketed copy present: ${bad.slice(0, 48)}…`);
  }
  if (!html.includes('action="https://api.web3forms.com/submit"')) fails.push("web3forms action missing");
  if (!html.includes('access_key" value="7d1b464a-34b7-421f-9262-3d87ccdfbcb6"')) {
    fails.push("web3forms access_key missing");
  }
  if (!html.includes('name="botcheck"')) fails.push("honeypot botcheck missing");
  if (!html.includes("../../privacy.html")) fails.push("privacy link missing");
  if (EXT_IMG.test(html)) fails.push("external scraped image detected");
  if (EXT_LINK.test(html)) fails.push("external stylesheet/script hotlink detected");
  for (const re of ANALYTICS) {
    if (re.test(html)) fails.push(`analytics/tracker pattern: ${re}`);
  }
  for (const re of BANNED) {
    if (re.test(html)) fails.push(`banned pattern: ${re}`);
  }
  fails.push(...checkConsentUnchecked(html));
  const bytes = Buffer.byteLength(html, "utf8");
  if (bytes > 32 * 1024) fails.push(`page size ${bytes} exceeds 32KB`);
  return fails;
}

function main() {
  const fails = [];
  fails.push(...checkRobotsTxt().map((f) => `robots.txt: ${f}`));

  const sitemap = readFileSync(join(root, "sitemap.xml"), "utf8");
  if (/\/preview\//i.test(sitemap)) fails.push("sitemap.xml contains /preview/ URL");

  const entries = listPreviewHtml();
  if (entries.length < 1) fails.push("no preview HTML files found");

  const foundSlugs = entries.map((e) => e.slug).sort();
  const expected = [...EXPECTED_SLUGS].sort();
  if (foundSlugs.join(",") !== expected.join(",")) {
    fails.push(
      `slug set mismatch. expected ${expected.join(", ")} — found ${foundSlugs.join(", ") || "(none)"}`
    );
  }

  for (const { slug, file } of entries) {
    const rel = file.replace(root + "/", "");
    const fileFails = lintFile(file);
    for (const f of fileFails) fails.push(`${rel}: ${f}`);
  }

  if (fails.length) {
    console.error("COMPLIANCE FAIL");
    for (const f of fails) console.error(" -", f);
    process.exit(1);
  }
  console.log(`COMPLIANCE PASS (${entries.length} pages)`);
}

main();
