#!/usr/bin/env node
/**
 * Build unlisted UK Ltd preview pages under /preview/<slug>/index.html
 *
 * Usage:
 *   node scripts/build_previews.mjs
 *   node scripts/build_previews.mjs --mode marketplace
 *   node scripts/build_previews.mjs --data scripts/batch1_10.json
 *   node scripts/build_previews.mjs --data scripts/batch2_10.json
 *
 * Default (no --data): builds batch1–batch5 (50 pages).
 */
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const DEFAULT_BATCHES = [
  join(__dirname, "batch1_10.json"),
  join(__dirname, "batch2_10.json"),
  join(__dirname, "batch3_10.json"),
  join(__dirname, "batch4_10.json"),
  join(__dirname, "batch5_10.json"),
];

function parseArgs(argv) {
  const out = { mode: null, data: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--mode") out.mode = argv[++i];
    else if (a === "--data") out.data = resolve(argv[++i]);
  }
  return out;
}

function esc(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function townFromArea(area) {
  const beforeComma = String(area).split(",")[0].trim();
  return beforeComma || area;
}

function serviceIcon(slug, i, accent) {
  const s = accent;
  const sets = {
    "am-window-cleaning-a4f2": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="7" y="7" width="26" height="26" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 7v26M7 20h26" stroke="${s}" stroke-width="2"/><path d="M11 11l6 4" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="6" y="10" width="28" height="20" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M6 16h28M20 16v14" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 14h24l-2 16H10L8 14z" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 14V10h12v4M12 22h16" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "neales-taxis-b8c1": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 24h24l-2-8H10l-2 8z" fill="none" stroke="${s}" stroke-width="2"/><circle cx="13" cy="26" r="3" fill="none" stroke="${s}" stroke-width="2"/><circle cx="27" cy="26" r="3" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 16l2-4h8l2 4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28c8-12 16-12 24 0" fill="none" stroke="${s}" stroke-width="2"/><circle cx="20" cy="14" r="4" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 18v4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="10" width="24" height="20" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 16h16M12 21h10M12 26h8" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "hammond-construction-c3e7": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 30h28M10 30V16l10-8 10 8v14" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28V12h10v16M18 20h14v8H18" fill="none" stroke="${s}" stroke-width="2"/><path d="M22 20v-4h6v4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 8l4 20h4l4-20" fill="none" stroke="${s}" stroke-width="2" stroke-linecap="round"/><path d="M12 28h16" stroke="${s}" stroke-width="2"/><circle cx="20" cy="14" r="2" fill="${s}"/></svg>`,
    ],
    "gb-fencing-landscaping-d9a5": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30V12l4-4 4 4v18M20 30V12l4-4 4 4v18M8 18h24M8 24h24" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28h24M10 28V18l10-8 10 8v10" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 28v-6h8v6" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 8c-2 6-8 10-8 16a8 8 0 0016 0c0-6-6-10-8-16z" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "thanet-building-groundworks-e2f4": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 30h28M8 30l4-10h16l4 10" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 20l4-8h8l4 8" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30V14h8v16M16 22h8v8h-8M24 18h8v12h-8" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 18h28M10 18v12M30 18v12M8 30h24" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 18c2 4 10 4 12 0" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "innolight-f6b8": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 8l4 20h4l4-20" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 28h16M16 32h8" stroke="${s}" stroke-width="2"/><circle cx="20" cy="14" r="2" fill="${s}"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="18" r="8" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 8v2M20 26v2M10 18h2M28 18h2M20 26v6" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 28V12h6l4 6 4-6h6v16" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
    ],
    "reactive-roofing-uk-7a3d": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 22l14-12 14 12M10 20v10h20V20" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 12c6 0 6 8 12 8s6-8 12-8" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 20v10M16 30h8" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 16h28M8 16l2 14h20l2-14M14 16V12h12v4" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "i-glazing-8c5e": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="8" width="24" height="24" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 8v24M8 20h24" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30V16l12-8 12 8v14H8z" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 30v-8h8v8" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 12h20v16H10z" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 16l12 8M26 16L14 24" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "tb-joinery-9d1b": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="12" y="6" width="16" height="28" rx="2" fill="none" stroke="${s}" stroke-width="2"/><circle cx="24" cy="20" r="1.5" fill="${s}"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28h24M10 28V16h8v12M18 22h12v6H18" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30l8-20h8l8 20" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 22h12" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "invest-property-specialists-4e6a": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28V14h10v14M18 20h14v8H18" fill="none" stroke="${s}" stroke-width="2"/><path d="M22 20v-4h6v4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="10" y="8" width="20" height="24" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 14h12M14 20h12M14 26h8" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 28h28M8 28l6-10 6 6 6-12 6 16" fill="none" stroke="${s}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    ],
    "twb-electrical-3b7c": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="10" y="8" width="20" height="24" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 14h12M14 20h12M14 26h8" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 28V12h6l4 6 4-6h6v16" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="18" r="8" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 10v2M20 24v6M12 18h2M26 18h2" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "igb-security-5a9d": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="12" width="18" height="14" rx="2" fill="none" stroke="${s}" stroke-width="2"/><circle cx="17" cy="19" r="3" fill="none" stroke="${s}" stroke-width="2"/><path d="M26 16h6v8h-6M29 24v4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="12" y="10" width="16" height="22" rx="2" fill="none" stroke="${s}" stroke-width="2"/><circle cx="24" cy="21" r="1.5" fill="${s}"/><path d="M16 14h8" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 18l10-8 10 8v12H10V18z" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 30v-8h8v8" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "ambient-acoustics-7e2a": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 8v24M16 8v24M22 8v24M28 8v24" stroke="${s}" stroke-width="2" stroke-linecap="round"/><path d="M8 12h24M8 28h24" stroke="${s}" stroke-width="1.5" opacity=".5"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28c8-12 16-12 24 0" fill="none" stroke="${s}" stroke-width="2"/><circle cx="20" cy="14" r="4" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="10" width="24" height="20" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 16h16M12 21h12M12 26h10" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "asec-security-systems-4c8f": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 8l12 6v8c0 7-5 12-12 14-7-2-12-7-12-14v-8l12-6z" fill="none" stroke="${s}" stroke-width="2"/><path d="M15 20l3 3 7-7" fill="none" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="12" width="18" height="14" rx="2" fill="none" stroke="${s}" stroke-width="2"/><circle cx="17" cy="19" r="3" fill="none" stroke="${s}" stroke-width="2"/><path d="M26 16h6v8h-6" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="18" r="8" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 14v4l3 2M20 28v2" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "gam-electrical-9b1e": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M18 6l-6 14h8l-4 14 14-18h-8l4-10z" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="10" y="8" width="20" height="24" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 14h12M14 20h12M14 26h8" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 28V12h6l4 6 4-6h6v16" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
    ],
    "rainbow-heat-power-6f3b": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="12" y="10" width="16" height="22" rx="3" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 16h8M16 21h8M16 26h5" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28h24M10 28V16h8v12M18 22h12v6H18" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 8c-2 6-8 10-8 16a8 8 0 0016 0c0-6-6-10-8-16z" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "highklass-services-2d5a": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30V12l4-4 4 4v18M20 30V12l4-4 4 4v18M8 18h24M8 24h24" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 8c-2 6-8 10-8 16a8 8 0 0016 0c0-6-6-10-8-16z" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="7" y="7" width="26" height="26" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 7v26M7 20h26" stroke="${s}" stroke-width="2"/><path d="M11 11l6 4" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "courtfield-garage-8a4c": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 24h24l-2-8H10l-2 8z" fill="none" stroke="${s}" stroke-width="2"/><circle cx="13" cy="26" r="3" fill="none" stroke="${s}" stroke-width="2"/><circle cx="27" cy="26" r="3" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 16l2-4h8l2 4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 28V12h16v16" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 18h16M18 12v16" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="10" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 12v8l5 3" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "db-automotive-5e7d": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="10" y="10" width="20" height="14" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 28h12M17 24v4M23 24v4" stroke="${s}" stroke-width="2" stroke-linecap="round"/><path d="M14 15h8M14 19h5" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 24h24l-2-8H10l-2 8z" fill="none" stroke="${s}" stroke-width="2"/><circle cx="13" cy="26" r="3" fill="none" stroke="${s}" stroke-width="2"/><circle cx="27" cy="26" r="3" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 28l4-16h8l4 16" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 20h8" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "problast-systems-6d2f": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 30h28M8 30l4-10h16l4 10" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 20c4-8 8-8 12 0" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28V14h8v14M16 20h8v8h-8M24 16h8v12h-8" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 18h20l-2 12H12L10 18z" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 18V12h8v6" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    // Waves 3–5 — trade-matched icons (reuse patterns from related Wave 1–2 trades)
    "commercial-cleaning-devon-5928": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 14h24l-2 16H10L8 14z" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 14V10h12v4M12 22h16" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="7" y="7" width="26" height="26" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 7v26M7 20h26" stroke="${s}" stroke-width="2"/><path d="M11 11l6 4" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 28V12h16v16" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 18h16M18 12v16" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "renodrain-2ee1": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 12c8 0 8 16 16 16s8-16 16-16" fill="none" stroke="${s}" stroke-width="2"/><path d="M10 28h20" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="18" r="8" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 14v4l3 2M20 28v2" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 28V14h8v14M18 20h12v8H18" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "pigmento-de95": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 28l4-16h8l4 16" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 20h8" stroke="${s}" stroke-width="2"/><circle cx="20" cy="12" r="2" fill="${s}"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="10" width="24" height="20" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 16h16M12 21h12M12 26h10" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30V12l4-4 4 4v18M20 30V12l4-4 4 4v18" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "howard-skip-hire-c6b6": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 14h24l-2 16H10L8 14z" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 14V10h12v4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 24h24l-2-8H10l-2 8z" fill="none" stroke="${s}" stroke-width="2"/><circle cx="13" cy="26" r="3" fill="none" stroke="${s}" stroke-width="2"/><circle cx="27" cy="26" r="3" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 18h20l-2 12H12L10 18z" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 18V12h8v6" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "nova-security-systems-9cbc": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 8l12 6v8c0 7-5 12-12 14-7-2-12-7-12-14v-8l12-6z" fill="none" stroke="${s}" stroke-width="2"/><path d="M15 20l3 3 7-7" fill="none" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="12" width="18" height="14" rx="2" fill="none" stroke="${s}" stroke-width="2"/><circle cx="17" cy="19" r="3" fill="none" stroke="${s}" stroke-width="2"/><path d="M26 16h6v8h-6" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="18" r="8" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 14v4l3 2M20 28v2" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "rathbone-cleaning-and-maintenanc-ed87": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 14h24l-2 16H10L8 14z" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 14V10h12v4M12 22h16" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28V14h10v14M18 20h14v8H18" fill="none" stroke="${s}" stroke-width="2"/><path d="M22 20v-4h6v4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="7" y="7" width="26" height="26" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 7v26M7 20h26" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "axminster-services-d6c8": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 14h24l-2 16H10L8 14z" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 22h16" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="14" width="24" height="14" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 20h16M12 24h10" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 28V12h6l4 6 4-6h6v16" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
    ],
    "hoyle-and-dean-0d1f": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 24h18l4-6h6v10H6z" fill="none" stroke="${s}" stroke-width="2"/><circle cx="12" cy="30" r="3" fill="none" stroke="${s}" stroke-width="2"/><circle cx="28" cy="30" r="3" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28c8-12 16-12 24 0" fill="none" stroke="${s}" stroke-width="2"/><circle cx="20" cy="14" r="4" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="10" width="24" height="20" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 16h16M12 21h10M12 26h8" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "wearside-fencing-ff16": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30V12l4-4 4 4v18M20 30V12l4-4 4 4v18M8 18h24M8 24h24" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28h24M10 28V18l10-8 10 8v10" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 28v-6h8v6" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 8c-2 6-8 10-8 16a8 8 0 0016 0c0-6-6-10-8-16z" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "all-about-podiatry-bf53": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 28c2-8 6-14 8-18 2 4 6 10 8 18" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 28h12" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="10" y="8" width="20" height="24" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 14h12M14 20h12M14 26h8" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="18" r="8" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 14v4l3 2" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "emelec-building-services-de5e": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M18 6l-6 14h8l-4 14 14-18h-8l4-10z" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="12" y="10" width="16" height="22" rx="3" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 16h8M16 21h8M16 26h5" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 30h28M10 30V16l10-8 10 8v14" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
    ],
    "albert-innes-fe8b": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M18 6l-6 14h8l-4 14 14-18h-8l4-10z" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 30h28M10 30V16l10-8 10 8v14" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="10" y="8" width="20" height="24" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 14h12M14 20h12M14 26h8" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "turland-joinery-b710": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="12" y="6" width="16" height="28" rx="2" fill="none" stroke="${s}" stroke-width="2"/><circle cx="24" cy="20" r="1.5" fill="${s}"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28h24M10 28V16h8v12M18 22h12v6H18" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30l8-20h8l8 20" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 22h12" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "penton-and-sons-dc19": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 28l4-16h8l4 16" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 20h8" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30V12l4-4 4 4v18M20 30V12l4-4 4 4v18" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="10" width="24" height="20" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 16h16M12 21h12" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "robertson-glazing-and-home-impro-66fb": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="8" width="24" height="24" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 8v24M8 20h24" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30V16l12-8 12 8v14H8z" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 30v-8h8v8" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 12h20v16H10z" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 16l12 8M26 16L14 24" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "mce-engineering-e5d5": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28l8-12 6 6 10-14" fill="none" stroke="${s}" stroke-width="2" stroke-linecap="round"/><path d="M10 30h20" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="10" y="10" width="20" height="14" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 28h12M17 24v4M23 24v4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 28l4-16h8l4 16" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 20h8" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "clews-heating-689d": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="12" y="10" width="16" height="22" rx="3" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 16h8M16 21h8M16 26h5" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28h24M10 28V16h8v12M18 22h12v6H18" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 8c-2 6-8 10-8 16a8 8 0 0016 0c0-6-6-10-8-16z" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "abseil-solutions-e8fe": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 6v28M16 12h8M14 20h12M16 28h8" fill="none" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30V14h8v16M16 22h8v8h-8M24 18h8v12h-8" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 8v24M30 8v24M10 12h20M10 20h20M10 28h20" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "lyt-carpet-cleaning-05ff": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="6" y="14" width="28" height="14" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M10 20h20M10 24h14" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 14h24l-2 16H10L8 14z" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 22h16" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 28V12h16v16" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 18h16" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "moving-mountains-removals-ef11": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 24h18l4-6h6v10H6z" fill="none" stroke="${s}" stroke-width="2"/><circle cx="12" cy="30" r="3" fill="none" stroke="${s}" stroke-width="2"/><circle cx="28" cy="30" r="3" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 18h20l-2 12H12L10 18z" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 18V12h8v6" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28h24M10 28V16h8v12M18 22h12v6H18" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "mpd-fm-35e7": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28V14h10v14M18 20h14v8H18" fill="none" stroke="${s}" stroke-width="2"/><path d="M22 20v-4h6v4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="10" y="8" width="20" height="24" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 14h12M14 20h12M14 26h8" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="18" r="8" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 14v4l3 2M20 28v2" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "jph-building-654e": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 30h28M10 30V16l10-8 10 8v14" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28V12h10v16M18 20h14v8H18" fill="none" stroke="${s}" stroke-width="2"/><path d="M22 20v-4h6v4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 8l4 20h4l4-20" fill="none" stroke="${s}" stroke-width="2" stroke-linecap="round"/><path d="M12 28h16" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "willingham-motors-4e77": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 24h24l-2-8H10l-2 8z" fill="none" stroke="${s}" stroke-width="2"/><circle cx="13" cy="26" r="3" fill="none" stroke="${s}" stroke-width="2"/><circle cx="27" cy="26" r="3" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 16l2-4h8l2 4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 28V12h16v16" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 18h16M18 12v16" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="10" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 12v8l5 3" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
    ],
    "ice-drainage-2193": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 12c8 0 8 16 16 16s8-16 16-16" fill="none" stroke="${s}" stroke-width="2"/><path d="M10 28h20" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="18" r="8" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 14v4l3 2M20 28v2" stroke="${s}" stroke-width="2" stroke-linecap="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 28V14h8v14M18 20h12v8H18" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "r-i-stamper-haulage-4a88": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 24h18l4-6h6v10H6z" fill="none" stroke="${s}" stroke-width="2"/><circle cx="12" cy="30" r="3" fill="none" stroke="${s}" stroke-width="2"/><circle cx="28" cy="30" r="3" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28c8-12 16-12 24 0" fill="none" stroke="${s}" stroke-width="2"/><circle cx="20" cy="14" r="4" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="10" width="24" height="20" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 16h16M12 21h10" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "tj-hire-ae46": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 30h28M8 30l4-10h16l4 10" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 20l4-8h8l4 8" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28V14h8v14M16 20h8v8h-8M24 16h8v12h-8" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 18h20l-2 12H12L10 18z" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 18V12h8v6" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "kirk-scaffolding-4670": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 8v24M30 8v24M10 12h20M10 20h20M10 28h20" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30V14h8v16M16 22h8v8h-8M24 18h8v12h-8" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 30h28M10 30V16l10-8 10 8v14" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "dryad-tree-specialists-621e": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 8c-2 6-8 10-8 16a8 8 0 0016 0c0-6-6-10-8-16z" fill="none" stroke="${s}" stroke-width="2"/><path d="M20 24v8" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28h24M10 28V18l10-8 10 8v10" fill="none" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 30l4-14h8l4 14" fill="none" stroke="${s}" stroke-width="2"/><path d="M16 22h8" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "sam-keogh-building-services-7754": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 30h28M10 30V16l10-8 10 8v14" fill="none" stroke="${s}" stroke-width="2" stroke-linejoin="round"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28V12h10v16M18 20h14v8H18" fill="none" stroke="${s}" stroke-width="2"/><path d="M22 20v-4h6v4" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 8l4 20h4l4-20" fill="none" stroke="${s}" stroke-width="2" stroke-linecap="round"/><path d="M12 28h16" stroke="${s}" stroke-width="2"/></svg>`,
    ],
    "grantham-welding-7444": [
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28l8-12 6 6 10-14" fill="none" stroke="${s}" stroke-width="2" stroke-linecap="round"/><path d="M10 30h20" stroke="${s}" stroke-width="2"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 8l4 20h4l4-20" fill="none" stroke="${s}" stroke-width="2"/><path d="M12 28h16" stroke="${s}" stroke-width="2"/><circle cx="20" cy="14" r="2" fill="${s}"/></svg>`,
      `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="10" y="10" width="20" height="14" rx="2" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 28h12M17 24v4M23 24v4" stroke="${s}" stroke-width="2"/></svg>`,
    ],

  };
  const icons = sets[slug] || sets["am-window-cleaning-a4f2"];
  return icons[i % icons.length];
}

/** Trade-matched hero showcase: locally bundled trade photography */
function heroShowcase(p) {
  const chips = p.services
    .slice(0, 3)
    .map((s) => `<span class="scope-chip">${esc(s.title)}</span>`)
    .join("");
  const img = p.heroImage || "window-cleaning.webp";
  const assetPath = `../assets/${img}`;
  const label = p.trade;
  const note = "Illustrative trade imagery — replaced with your real project photos on handover";
  return `<div class="hero-show fade" aria-label="${esc(label)}">
<div class="show-frame">
<img class="show-photo" src="${esc(assetPath)}" alt="" width="1200" height="800" loading="eager" decoding="async">
<div class="show-scrim" aria-hidden="true"></div>
<div class="show-meta">
<span class="show-pill">${esc(label)}</span>
<p class="show-cap">${esc(note)}</p>
</div>
</div>
<div class="scope-row">${chips}</div>
</div>`;
}

function proofGallerySvg(ink, acc) {
  return `<svg viewBox="0 0 280 160" aria-hidden="true"><rect width="280" height="160" rx="12" fill="color-mix(in srgb,${ink} 6%,#fff)"/><rect x="16" y="16" width="120" height="88" rx="8" fill="#fff" stroke="${ink}" stroke-opacity=".12"/><rect x="148" y="16" width="116" height="40" rx="8" fill="${acc}" opacity=".18"/><rect x="148" y="64" width="116" height="40" rx="8" fill="${ink}" opacity=".08"/><rect x="16" y="116" width="248" height="28" rx="8" fill="#fff" stroke="${ink}" stroke-opacity=".1"/><path d="M36 56l24-18 20 14 28-22 24 26" fill="none" stroke="${acc}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function proofReviewsSvg(ink, acc) {
  return `<svg viewBox="0 0 280 160" aria-hidden="true"><rect width="280" height="160" rx="12" fill="color-mix(in srgb,${ink} 5%,#fff)"/><rect x="18" y="18" width="244" height="52" rx="10" fill="#fff" stroke="${ink}" stroke-opacity=".1"/><circle cx="42" cy="44" r="12" fill="${acc}" opacity=".25"/><rect x="64" y="34" width="100" height="8" rx="4" fill="${ink}" opacity=".12"/><rect x="64" y="50" width="160" height="6" rx="3" fill="${ink}" opacity=".08"/><rect x="18" y="82" width="244" height="52" rx="10" fill="#fff" stroke="${ink}" stroke-opacity=".1"/><circle cx="42" cy="108" r="12" fill="${ink}" opacity=".12"/><rect x="64" y="98" width="88" height="8" rx="4" fill="${ink}" opacity=".12"/><rect x="64" y="114" width="148" height="6" rx="3" fill="${ink}" opacity=".08"/></svg>`;
}

function renderPage(p, { mode, baseUrl }) {
  const marketplace = mode === "marketplace";
  const previewUrl = `${baseUrl}/preview/${p.slug}/`;
  const removeMailto = `mailto:keith@newcopacks.co.uk?subject=Remove%20preview%20${encodeURIComponent(p.slug)}`;
  const claimMailto = marketplace
    ? ""
    : `mailto:keith@newcopacks.co.uk?subject=${encodeURIComponent(`[CLAIM][${p.slug}] Preview Site Enquiry`)}`;
  const town = townFromArea(p.area);

  const banner = `<aside class="banner" role="note"><div class="banner-in"><p><strong>Private redesign preview by NewCo Studio</strong> — Prepared as an unsolicited concept for <strong>${esc(p.companyLtd)}</strong>. This is not their official website and is not affiliated with them. Not indexed by search engines and automatically removed after 30 days. Want it deleted now? Email <a href="${removeMailto}">keith@newcopacks.co.uk</a> and we will remove it within 24 hours.</p><a class="banner-claim" href="#claim">Claim £99 / £199</a></div></aside>`;

  const contactBlock = marketplace
    ? `<p class="claim-alt">Prefer to reply on the platform listing? Use the message button there — off-platform contact details are removed in marketplace mode.</p>`
    : `<p class="claim-alt">Or email <a href="${claimMailto}">keith@newcopacks.co.uk</a> · <a href="../../privacy.html">Privacy notice</a></p>`;

  const formBlock = marketplace
    ? ""
    : `<form class="claim-form" id="claim-form" action="https://api.web3forms.com/submit" method="POST" novalidate>
<input type="hidden" name="access_key" value="7d1b464a-34b7-421f-9262-3d87ccdfbcb6">
<input type="hidden" name="subject" value="[CLAIM][${esc(p.slug)}] Preview Site Enquiry">
<input type="hidden" name="preview_company" value="${esc(p.companyLtd)}">
<input type="hidden" name="preview_url" value="${esc(previewUrl)}">
<input type="checkbox" name="botcheck" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
<label class="fld"><span>Your name</span><input name="name" required autocomplete="name"></label>
<label class="fld"><span>Email</span><input type="email" name="email" required autocomplete="email"></label>
<label class="fld"><span>Phone (optional)</span><input type="tel" name="phone" autocomplete="tel"></label>
<label class="fld full"><span>Message</span><textarea name="message" rows="4" required placeholder="Tell us whether you want the £99 launch or £199 standard option."></textarea></label>
<label class="consent"><input type="checkbox" name="consent" value="yes" required> Reply to my enquiry about claiming this preview site. No mailing list, no third-party marketing sharing.</label>
<button type="submit" class="btn btn-accent">Send claim enquiry</button>
<p class="form-note" id="claim-status" role="status" hidden></p>
</form>`;

  const services = p.services
    .map(
      (s, i) => `<article class="card">
<div class="card-bar" aria-hidden="true"></div>
<div class="ico">${serviceIcon(p.slug, i, p.palette.accent)}</div>
<h3>${esc(s.title)}</h3>
<p>${esc(s.blurb)}</p>
</article>`
    )
    .join("\n");

  const steps = p.steps
    .map(
      (s, i) =>
        `<li><span class="n">${String(i + 1).padStart(2, "0")}</span><div><strong>${esc(s.title)}</strong><p>${esc(s.blurb)}</p></div></li>`
    )
    .join("\n");

  const css = `:root{--ink:${p.palette.ink};--acc:${p.palette.accent};--soft:${p.palette.soft};--paper:${p.palette.paper};--muted:${p.palette.muted};--line:color-mix(in srgb,var(--ink) 12%,transparent);--font:"Avenir Next","Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{font:16px/1.55 var(--font);color:var(--ink);background:var(--paper);-webkit-font-smoothing:antialiased}
img,svg{display:block;max-width:100%}
a{color:var(--acc)}
.banner{position:sticky;top:0;z-index:50;background:var(--ink);color:#f8fafc;font-size:.76rem;line-height:1.35;border-bottom:2px solid var(--acc)}
.banner-in{max-width:1120px;margin:0 auto;padding:7px 16px;display:flex;gap:12px;align-items:center;justify-content:space-between}
.banner a{color:#fff;text-underline-offset:2px}
.banner-claim{flex:0 0 auto;display:inline-block;background:var(--acc);color:#fff!important;text-decoration:none;font-weight:700;padding:7px 12px;border-radius:999px;white-space:nowrap;font-size:.78rem}
.wrap{max-width:1120px;margin:0 auto;padding:0 16px}
.site-head{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0}
.brand{display:flex;flex-wrap:nowrap;align-items:center;gap:12px;text-decoration:none;color:inherit;min-width:0}
.brand .mono{flex:0 0 46px;width:46px;height:46px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;color:#ffffff;font-weight:700;font-size:1rem;line-height:1;letter-spacing:.03em;vertical-align:middle;background:linear-gradient(145deg,var(--ink),color-mix(in srgb,var(--ink) 68%,var(--acc)));box-shadow:0 4px 12px color-mix(in srgb,var(--ink) 22%,transparent)}
.brand-copy{min-width:0;flex:1;line-height:1.25}
.brand-copy strong{display:block;font-size:1.05rem;letter-spacing:-.015em;line-height:1.15;color:var(--ink)}
.brand-copy span{display:block;font-size:.78rem;color:var(--muted);line-height:1.25}
.nav a{color:var(--ink);text-decoration:none;margin-left:16px;font-size:.92rem;font-weight:600}
.hero{position:relative;overflow:hidden;border-radius:0 0 28px 28px;background:linear-gradient(145deg,var(--ink) 0%,color-mix(in srgb,var(--ink) 78%,var(--acc)) 55%,color-mix(in srgb,var(--ink) 88%,#000) 100%);color:#ffffff;margin-bottom:4px}
.hero:before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 80% 60% at 85% 20%,color-mix(in srgb,var(--acc) 35%,transparent),transparent 55%),radial-gradient(ellipse 50% 40% at 10% 90%,color-mix(in srgb,#fff 8%,transparent),transparent 50%);pointer-events:none}
.hero-in{position:relative;z-index:1;padding:28px 16px 40px;max-width:1120px;margin:0 auto;display:grid;gap:28px}
@media(min-width:860px){.hero-in{grid-template-columns:1.05fr .95fr;align-items:center;padding:44px 16px 56px;gap:36px}}
.eyebrow{display:inline-flex;align-items:center;gap:6px;font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;font-weight:700;margin-bottom:14px;padding:6px 12px;border-radius:999px;background:color-mix(in srgb,#fff 14%,transparent);color:#ffffff;border:1px solid color-mix(in srgb,#fff 22%,transparent)}
.hero h1{font-size:clamp(2.05rem,4.2vw,3.25rem);line-height:1.07;letter-spacing:-.03em;max-width:14ch;margin-bottom:12px;color:#ffffff;font-weight:800}
.hero .tag{font-size:1.05rem;max-width:38ch;color:color-mix(in srgb,#ffffff 92%,transparent);margin-bottom:20px;line-height:1.45}
.cta-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:18px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:10px;padding:12px 18px;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}
.btn-accent{background:var(--acc);color:#fff;box-shadow:0 8px 20px color-mix(in srgb,var(--acc) 35%,transparent)}
.btn-ghost{background:transparent;color:#fff;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,#fff 55%,transparent)}
.btn-static{background:color-mix(in srgb,#fff 10%,transparent);color:color-mix(in srgb,#fff 88%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,#fff 28%,transparent);cursor:default;font-weight:600;font-size:.92rem;pointer-events:none}
.trust{display:flex;flex-wrap:wrap;gap:8px 14px;font-size:.84rem;color:color-mix(in srgb,#fff 90%,transparent);font-weight:600}
.trust span{display:inline-flex;align-items:center;gap:6px}
.trust i{font-style:normal;color:var(--acc);font-weight:800}
.hero-show{display:flex;flex-direction:column;gap:12px}
.show-frame{position:relative;border-radius:16px;overflow:hidden;background:color-mix(in srgb,#fff 8%,transparent);border:1px solid color-mix(in srgb,#fff 18%,transparent);box-shadow:0 18px 40px color-mix(in srgb,#000 26%,transparent)}
.show-photo{width:100%;height:auto;aspect-ratio:3/2;object-fit:cover;display:block}
.show-scrim{position:absolute;left:0;right:0;bottom:0;height:46%;background:linear-gradient(180deg,transparent 0%,rgba(15,23,42,.78) 100%);pointer-events:none}
.show-meta{position:absolute;left:12px;right:12px;bottom:12px;display:flex;flex-direction:column;align-items:flex-start;gap:8px;z-index:1}
.show-pill{display:inline-flex;padding:5px 10px;border-radius:999px;background:rgba(255,255,255,.94);color:var(--ink);font-size:.72rem;font-weight:700;letter-spacing:.02em}
.show-cap{font-size:.72rem;color:#fff;font-weight:600;line-height:1.35;max-width:36ch;text-shadow:0 1px 2px rgba(0,0,0,.35)}
.scope-row{display:flex;flex-wrap:wrap;gap:8px}
.scope-chip{display:inline-flex;padding:6px 10px;border-radius:999px;background:color-mix(in srgb,#fff 12%,transparent);border:1px solid color-mix(in srgb,#fff 20%,transparent);color:#fff;font-size:.72rem;font-weight:600}
.section{padding:52px 0}
.section h2{font-size:clamp(1.45rem,2.6vw,2rem);letter-spacing:-.02em;margin-bottom:8px}
.lead{color:var(--muted);max-width:58ch;margin-bottom:24px}
.grid{display:grid;gap:16px}
@media(min-width:760px){.grid.services{grid-template-columns:repeat(3,1fr)}}
.card{position:relative;background:#fff;border:1px solid var(--line);border-radius:18px;padding:22px 18px 18px;overflow:hidden;transition:transform .25s ease,box-shadow .25s ease}
.card:hover{transform:translateY(-4px);box-shadow:0 16px 34px color-mix(in srgb,var(--ink) 10%,transparent)}
.card-bar{position:absolute;left:0;top:0;right:0;height:3px;background:linear-gradient(90deg,var(--acc),color-mix(in srgb,var(--acc) 40%,var(--ink)))}
.ico{width:42px;height:42px;margin-bottom:12px;padding:8px;border-radius:12px;background:var(--soft);color:var(--acc)}
.ico svg{width:100%;height:100%}
.card h3{font-size:1.05rem;margin-bottom:6px}
.card p{color:var(--muted);font-size:.94rem}
.services-band{background:linear-gradient(180deg,color-mix(in srgb,var(--soft) 55%,var(--paper)),var(--paper))}
.how{background:var(--soft);border-radius:24px;padding:28px 20px}
.how ol{list-style:none;display:grid;gap:0}
@media(min-width:760px){.how ol{grid-template-columns:repeat(3,1fr)}.how li{border-right:1px solid color-mix(in srgb,var(--ink) 12%,transparent);padding:8px 18px}.how li:last-child{border-right:0}.how li:first-child{padding-left:4px}}
.how li{display:flex;gap:14px;align-items:flex-start;padding:14px 0;border-bottom:1px solid color-mix(in srgb,var(--ink) 10%,transparent)}
.how li:last-child{border-bottom:0}
@media(min-width:760px){.how li{border-bottom:0;padding-top:4px;padding-bottom:4px}}
.how .n{flex:0 0 auto;font-weight:800;font-size:1.35rem;letter-spacing:-.04em;line-height:1;color:var(--acc);font-variant-numeric:tabular-nums}
.how strong{display:block;margin-bottom:4px;font-size:1.02rem}
.how p{color:var(--muted);font-size:.92rem}
.proof-grid{display:grid;gap:16px}
@media(min-width:760px){.proof-grid{grid-template-columns:1fr 1fr}}
.proof-card{background:#fff;border:1px solid var(--line);border-radius:20px;padding:18px;box-shadow:0 10px 28px color-mix(in srgb,var(--ink) 6%,transparent)}
.proof-card .frame{border-radius:14px;overflow:hidden;margin-bottom:14px;background:var(--soft)}
.proof-card .frame svg{width:100%;height:auto}
.pill{display:inline-flex;padding:5px 10px;border-radius:999px;background:var(--soft);color:var(--ink);font-size:.72rem;font-weight:700;margin-bottom:8px}
.proof-card p{color:var(--muted);font-size:.9rem;line-height:1.45}
#claim{scroll-margin-top:72px}
.claim{background:#fff;border:1px solid var(--line);border-radius:24px;padding:28px 20px;box-shadow:0 18px 40px color-mix(in srgb,var(--ink) 8%,transparent);position:relative;overflow:hidden}
.claim:before{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:var(--acc)}
.claim h2{margin-bottom:8px}
.prices{display:grid;gap:12px;margin:18px 0}
@media(min-width:700px){.prices{grid-template-columns:1fr 1fr}}
.price{border:1px solid var(--line);border-radius:16px;padding:16px;background:var(--paper)}
.price.popular{border-color:color-mix(in srgb,var(--acc) 55%,var(--line));background:color-mix(in srgb,var(--soft) 70%,#fff);box-shadow:0 10px 24px color-mix(in srgb,var(--acc) 12%,transparent)}
.price b{display:block;font-size:1.25rem;margin-bottom:4px}
.price span{color:var(--muted);font-size:.92rem}
.fine{font-size:.9rem;color:var(--muted);margin:8px 0}
.claim-form{display:grid;gap:12px;margin-top:16px}
@media(min-width:700px){.claim-form{grid-template-columns:1fr 1fr}.claim-form .full,.claim-form .consent,.claim-form .btn,.claim-form .form-note{grid-column:1/-1}}
.fld{display:flex;flex-direction:column;gap:6px;font-size:.86rem;font-weight:600}
.fld input,.fld textarea{font:inherit;font-weight:500;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:var(--paper);color:var(--ink)}
.consent{display:flex;gap:10px;align-items:flex-start;font-size:.88rem;font-weight:500;color:var(--muted)}
.consent input{margin-top:3px}
.hp{position:absolute;left:-9999px;opacity:0;height:0;width:0}
.form-note{background:var(--soft);border-radius:10px;padding:12px;color:var(--ink)}
.claim-alt{margin-top:14px;font-size:.9rem;color:var(--muted)}
.site-foot{padding:28px 0 40px;color:var(--muted);font-size:.86rem;border-top:1px solid var(--line);margin-top:20px}
.site-foot a{color:var(--ink)}
.fade{opacity:1;transform:none}
@media(prefers-reduced-motion:reduce){.fade,.card{animation:none;opacity:1;transform:none;transition:none}}
@media(max-width:700px){.banner{position:relative;font-size:.67rem;line-height:1.28}.banner-in{padding:6px 12px;gap:8px;flex-direction:column;align-items:stretch}.banner-claim{padding:5px 10px;text-align:center;font-size:.72rem;align-self:flex-start}.nav{display:none}.hero-in{padding:22px 16px 32px}.site-head{padding:10px 0}}`;

  const claimScript = marketplace
    ? ""
    : `<script>
(function(){
  var form=document.getElementById('claim-form');
  if(!form)return;
  var status=document.getElementById('claim-status');
  form.addEventListener('submit',function(e){
    e.preventDefault();
    if(!form.reportValidity())return;
    var btn=form.querySelector('[type=submit]');
    btn.disabled=true;
    status.hidden=false;
    status.textContent='Sending…';
    fetch(form.action,{method:'POST',body:new FormData(form),headers:{Accept:'application/json'}})
      .then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j};});})
      .then(function(res){
        if(res.ok){
          form.reset();
          status.textContent='Thank you — your claim enquiry is with NewCo Studio. We will reply by email.';
        }else{
          status.textContent='Something went wrong. Email keith@newcopacks.co.uk instead.';
          btn.disabled=false;
        }
      })
      .catch(function(){
        status.textContent='Something went wrong. Email keith@newcopacks.co.uk instead.';
        btn.disabled=false;
      });
  });
})();
</script>`;

  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(p.displayName)} — private redesign preview | NewCo Studio</title>
<meta name="description" content="Private unlisted redesign preview for ${esc(p.companyLtd)}. Not affiliated with the company. Cookie-free concept page by NewCo Studio.">
<style>
${css}
</style>
</head>
<body>
${banner}
<header class="wrap site-head">
<a class="brand" href="#top" id="top">
<span class="mono" aria-hidden="true">${esc(p.initials)}</span>
<span class="brand-copy"><strong>${esc(p.displayName)}</strong><span>${esc(p.trade)} · ${esc(p.area)}</span></span>
</a>
<nav class="nav" aria-label="On this page">
<a href="#services">Services</a>
<a href="#how">How we work</a>
<a href="#claim">Claim</a>
</nav>
</header>
<section class="hero" aria-label="Introduction">
<div class="hero-in">
<div class="fade">
<p class="eyebrow">${esc(p.heroNote)}</p>
<h1>${esc(p.displayName)}</h1>
<p class="tag">${esc(p.tagline)}</p>
<div class="cta-row">
<a class="btn btn-accent" href="#services">Explore services</a>
<span class="btn btn-static" role="text" aria-disabled="true">Request a quote (preview)</span>
</div>
<div class="trust" aria-label="Trust points">
<span><i>✓</i> Local ${esc(town)} specialists</span>
<span><i>✓</i> Clear written quotes</span>
<span><i>✓</i> Mobile-ready design</span>
</div>
</div>
${heroShowcase(p)}
</div>
</section>
<main>
<section class="services-band" id="services">
<div class="wrap section">
<h2>Services</h2>
<p class="lead">Core services across ${esc(p.area)}.</p>
<div class="grid services">
${services}
</div>
</div>
</section>
<section class="wrap section" id="how">
<div class="how">
<h2>How we work</h2>
<p class="lead">A simple three-step path from first message to finished visit.</p>
<ol>
${steps}
</ol>
</div>
</section>
<section class="wrap section" id="proof">
<h2>Your photos &amp; reviews</h2>
<p class="lead">Built to showcase your real work and customer feedback.</p>
<div class="proof-grid">
<article class="proof-card">
<div class="frame">${proofGallerySvg(p.palette.ink, p.palette.accent)}</div>
<span class="pill">Your project gallery</span>
<p>Swap in your own completed job photos when you go live.</p>
</article>
<article class="proof-card">
<div class="frame">${proofReviewsSvg(p.palette.ink, p.palette.accent)}</div>
<span class="pill">Your verified Google reviews</span>
<p>Ready to connect your real customer reviews — zero placeholder scores.</p>
</article>
</div>
</section>
<section class="wrap section" id="claim">
<div class="claim">
<h2>Claim this preview with NewCo Studio</h2>
<p class="lead">Like the direction? Take the page into your own name. Two clear options:</p>
<div class="prices">
<div class="price"><b>£99 Launch</b><span>One-page site handed over in your name.</span></div>
<div class="price popular"><b>£199 Standard</b><span>Tailored edits, your photos &amp; domain setup.</span></div>
</div>
<p class="fine"><strong>Prices as stated. VAT is not charged.</strong></p>
<p class="fine">Online only, written-only delivery — files and hosting stay in your name, no monthly tie-in.</p>
${formBlock}
${contactBlock}
</div>
</section>
</main>
<footer class="wrap site-foot">
<p>Private redesign preview by NewCo Studio (UK, online only) for ${esc(p.companyLtd)}. Not indexed, cookie-free, auto-removed after 30 days.</p>
<p>Want it deleted now? <a href="${removeMailto}">Email keith@newcopacks.co.uk</a> — we will remove it within 24 hours. · <a href="../../privacy.html">Privacy notice</a></p>
</footer>
${claimScript}
</body>
</html>
`;
}

function buildBatch(dataPath, modeOverride) {
  const data = JSON.parse(readFileSync(dataPath, "utf8"));
  const mode = modeOverride || data.mode || "direct";
  const baseUrl = data.baseUrl || "https://studio.newcopacks.co.uk";
  const prospects = data.prospects || [];
  if (!prospects.length) {
    console.error(`No prospects found in ${dataPath}`);
    process.exit(1);
  }

  const results = [];
  for (const p of prospects) {
    if (!p.heroImage) {
      console.error(`Missing heroImage for ${p.slug}`);
      process.exit(1);
    }
    const assetFile = join(root, "preview", "assets", p.heroImage);
    if (!existsSync(assetFile)) {
      console.error(`Missing asset file for ${p.slug}: ${assetFile}`);
      process.exit(1);
    }
    const html = renderPage(p, { mode, baseUrl });
    const outDir = join(root, "preview", p.slug);
    mkdirSync(outDir, { recursive: true });
    const outFile = join(outDir, "index.html");
    writeFileSync(outFile, html, "utf8");
    const bytes = Buffer.byteLength(html, "utf8");
    results.push({ slug: p.slug, bytes, kb: +(bytes / 1024).toFixed(2), heroImage: p.heroImage });
    if (bytes > 32 * 1024) {
      console.warn(`WARN ${p.slug}: ${results.at(-1).kb} KB exceeds 32 KB HTML budget`);
    }
  }
  return { mode, results };
}

function main() {
  const args = parseArgs(process.argv);
  const files = args.data ? [args.data] : DEFAULT_BATCHES;
  const all = [];
  let mode = args.mode || "direct";
  for (const file of files) {
    const built = buildBatch(file, args.mode);
    mode = built.mode;
    all.push(...built.results);
  }
  console.log(`Built ${all.length} preview pages (mode=${mode})`);
  for (const r of all) console.log(`  ${r.slug}: ${r.kb} KB ← ${r.heroImage}`);
}

main();
