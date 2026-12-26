#!/usr/bin/env node
/**
 * Compliance lint for /preview/* pages (PASS/FAIL gate).
 * Enforces Compliance 9.4/10 + local trade photography rules across Waves 1–5.
 */
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const previewRoot = join(root, "preview");
const assetsRoot = join(previewRoot, "assets");

const EXPECTED_SLUGS = [
  // Wave 1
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
  // Wave 2
  "twb-electrical-3b7c",
  "igb-security-5a9d",
  "ambient-acoustics-7e2a",
  "asec-security-systems-4c8f",
  "gam-electrical-9b1e",
  "rainbow-heat-power-6f3b",
  "highklass-services-2d5a",
  "courtfield-garage-8a4c",
  "db-automotive-5e7d",
  "problast-systems-6d2f",
  // Wave 3
  "commercial-cleaning-devon-5928",
  "renodrain-2ee1",
  "pigmento-de95",
  "howard-skip-hire-c6b6",
  "nova-security-systems-9cbc",
  "rathbone-cleaning-and-maintenanc-ed87",
  "axminster-services-d6c8",
  "hoyle-and-dean-0d1f",
  "wearside-fencing-ff16",
  "all-about-podiatry-bf53",
  // Wave 4
  "emelec-building-services-de5e",
  "albert-innes-fe8b",
  "turland-joinery-b710",
  "penton-and-sons-dc19",
  "robertson-glazing-and-home-impro-66fb",
  "mce-engineering-e5d5",
  "clews-heating-689d",
  "abseil-solutions-e8fe",
  "lyt-carpet-cleaning-05ff",
  "moving-mountains-removals-ef11",
  // Wave 5
  "mpd-fm-35e7",
  "jph-building-654e",
  "willingham-motors-4e77",
  "ice-drainage-2193",
  "r-i-stamper-haulage-4a88",
  "tj-hire-ae46",
  "kirk-scaffolding-4670",
  "dryad-tree-specialists-621e",
  "sam-keogh-building-services-7754",
  "grantham-welding-7444",
];

const BANNER_NEEDLE =
  "Private redesign preview by NewCo Studio</strong> — Prepared as an unsolicited concept for";
const VAT_LINE = "Prices as stated. VAT is not charged.";
const DELIVERY_LINE =
  "Online only, written-only delivery — files and hosting stay in your name, no monthly tie-in.";
const ROBOTS_META = 'name="robots" content="noindex, nofollow, noarchive"';
const ILLUSTRATIVE =
  "Illustrative trade imagery — replaced with your real project photos on handover";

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
  ['class="brand-copy"', "brand-copy wrapper for mono fix"],
  [".brand .mono{", "dedicated .brand .mono CSS"],
  ['aria-disabled="true"', "disabled preview quote CTA"],
  [ILLUSTRATIVE, "illustrative trade imagery caption"],
  ['loading="eager"', "eager hero image loading"],
  ['decoding="async"', "async image decoding"],
  ['width="1200"', "hero image width attr"],
  ['height="800"', "hero image height attr"],
  ["object-fit:cover", "hero photo object-fit cover"],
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
  /most\s+popular/i,
  /best\s+seller/i,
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
const IMG_SRC_RE = /<img\b[^>]*\bsrc=["']([^"']+)["']/gi;

function listPreviewHtml() {
  if (!existsSync(previewRoot)) return [];
  return readdirSync(previewRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("_") && d.name !== "assets")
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

function checkLocalImages(html, pageDir) {
  const fails = [];
  let match;
  const srcs = [];
  IMG_SRC_RE.lastIndex = 0;
  while ((match = IMG_SRC_RE.exec(html))) srcs.push(match[1]);
  if (!srcs.length) fails.push("no <img> tags found");
  for (const src of srcs) {
    if (/^https?:\/\//i.test(src)) {
      fails.push(`external image src forbidden: ${src}`);
      continue;
    }
    if (!src.startsWith("../assets/")) {
      fails.push(`image src must be relative ../assets/... got ${src}`);
      continue;
    }
    const abs = resolve(pageDir, src);
    if (!abs.startsWith(assetsRoot)) {
      fails.push(`image resolves outside assets: ${src}`);
      continue;
    }
    if (!existsSync(abs)) {
      fails.push(`missing asset on disk: ${src}`);
      continue;
    }
    const st = statSync(abs);
    if (st.size < 20 * 1024) fails.push(`asset too small (<20KB): ${src} (${st.size} bytes)`);
  }
  return fails;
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
  fails.push(...checkLocalImages(html, dirname(file)));
  const bytes = Buffer.byteLength(html, "utf8");
  if (bytes > 40 * 1024) fails.push(`page size ${bytes} exceeds 40KB`);
  return fails;
}

function main() {
  const fails = [];
  fails.push(...checkRobotsTxt().map((f) => `robots.txt: ${f}`));

  const sitemap = readFileSync(join(root, "sitemap.xml"), "utf8");
  if (/\/preview\//i.test(sitemap)) fails.push("sitemap.xml contains /preview/ URL");

  if (!existsSync(join(assetsRoot, "CREDITS.md"))) {
    fails.push("preview/assets/CREDITS.md missing");
  }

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
