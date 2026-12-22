#!/usr/bin/env node
/**
 * Playwright QA for preview pages at 390×844 and 1440×900.
 * Checks: no horizontal overflow, no console errors, .mono styles, hero h1 above fold on mobile.
 * Saves verification screenshots for two sample slugs (also copies to /opt/cursor/artifacts when present).
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import {
  readFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { join, extname, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const previewRoot = join(root, "preview");
const shotDir = join(root, "preview", "_qa");
const artifactsDir = "/opt/cursor/artifacts";
const browsersPath = join(root, ".pw-browsers");
process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || browsersPath;
const SAMPLE_SLUGS = ["am-window-cleaning-a4f2", "hammond-construction-c3e7"];
const VIEWPORTS = [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
];

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

function listSlugs() {
  return readdirSync(previewRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("_") && d.name !== "assets")
    .map((d) => d.name)
    .filter((slug) => existsSync(join(previewRoot, slug, "index.html")));
}

function startStaticServer() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      let filePath = join(root, urlPath);
      if (urlPath.endsWith("/")) filePath = join(filePath, "index.html");
      if (!filePath.startsWith(root) || !existsSync(filePath) || statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const type = MIME[extname(filePath)] || "application/octet-stream";
      res.writeHead(200, { "Content-Type": type });
      res.end(readFileSync(filePath));
    });
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolveServer({ server, port });
    });
  });
}

function run(cmd, args, opts = {}) {
  return new Promise((resolveRun, reject) => {
    const child = spawn(cmd, args, { stdio: "inherit", ...opts });
    child.on("exit", (code) =>
      code === 0 ? resolveRun() : reject(new Error(`${cmd} ${args.join(" ")} failed (${code})`))
    );
  });
}

async function loadPlaywright() {
  const localEntry = join(root, "node_modules/playwright/index.mjs");
  if (!existsSync(localEntry)) {
    console.log("Installing playwright…");
    await run("npm", ["install", "--no-save", "playwright@1.66.1"], { cwd: root });
  }
  if (!existsSync(browsersPath)) {
    console.log("Installing Chromium for Playwright…");
    await run("npx", ["playwright", "install", "chromium"], {
      cwd: root,
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: browsersPath },
    });
  }
  return import(pathToFileURL(localEntry).href);
}

async function main() {
  const slugs = listSlugs();
  if (!slugs.length) {
    console.error("No preview pages found");
    process.exit(1);
  }
  mkdirSync(shotDir, { recursive: true });
  if (existsSync("/opt/cursor")) mkdirSync(artifactsDir, { recursive: true });
  const { server, port } = await startStaticServer();
  const base = `http://127.0.0.1:${port}`;
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({
    headless: true,
    env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: browsersPath },
  });

  const failures = [];
  const summary = [];

  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      });
      for (const slug of slugs) {
        const page = await context.newPage();
        const consoleErrors = [];
        page.on("pageerror", (err) => consoleErrors.push(String(err)));
        page.on("console", (msg) => {
          if (msg.type() === "error") consoleErrors.push(msg.text());
        });
        const url = `${base}/preview/${slug}/`;
        const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
        if (!resp || !resp.ok()) {
          failures.push(`${slug} @${vp.name}: HTTP ${resp ? resp.status() : "no response"}`);
        }
        await page.waitForTimeout(200);

        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        const okOverflow = overflow.scrollWidth <= overflow.clientWidth + 1;
        if (!okOverflow) {
          failures.push(
            `${slug} @${vp.name}: horizontal overflow scrollWidth=${overflow.scrollWidth} clientWidth=${overflow.clientWidth}`
          );
        }

        const mono = await page.evaluate(() => {
          const el = document.querySelector(".brand .mono");
          if (!el) return null;
          const cs = getComputedStyle(el);
          return { display: cs.display, color: cs.color, text: el.textContent.trim() };
        });
        if (!mono) {
          failures.push(`${slug} @${vp.name}: .brand .mono missing`);
        } else {
          // Flex items are blockified by the CSS flexbox model, so a stylesheet
          // value of inline-flex often computes to "flex" when .mono sits inside
          // .brand { display:flex }. Accept both; stylesheet still declares inline-flex.
          if (mono.display !== "inline-flex" && mono.display !== "flex") {
            failures.push(
              `${slug} @${vp.name}: .mono display=${mono.display} expected inline-flex or flex`
            );
          }
          if (mono.color !== "rgb(255, 255, 255)") {
            failures.push(`${slug} @${vp.name}: .mono color=${mono.color} expected rgb(255, 255, 255)`);
          }
        }

        const images = await page.evaluate(async () => {
          const imgs = [...document.querySelectorAll("img")];
          await Promise.all(
            imgs.map(
              (img) =>
                img.complete
                  ? Promise.resolve()
                  : new Promise((resolve) => {
                      img.addEventListener("load", resolve, { once: true });
                      img.addEventListener("error", resolve, { once: true });
                    })
            )
          );
          return imgs.map((img) => ({
            src: img.getAttribute("src"),
            complete: img.complete,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
          }));
        });
        if (!images.length) {
          failures.push(`${slug} @${vp.name}: no <img> elements found`);
        }
        for (const img of images) {
          if (!img.complete || img.naturalWidth < 600) {
            failures.push(
              `${slug} @${vp.name}: image failed complete=${img.complete} naturalWidth=${img.naturalWidth} src=${img.src}`
            );
          }
        }

        if (vp.name === "mobile") {
          const h1Fold = await page.evaluate(() => {
            const h1 = document.querySelector(".hero h1");
            if (!h1) return { ok: false, reason: "missing h1" };
            const r = h1.getBoundingClientRect();
            const vh = window.innerHeight;
            const fullyVisible = r.top >= 0 && r.bottom <= vh;
            return { ok: fullyVisible, top: r.top, bottom: r.bottom, vh };
          });
          if (!h1Fold.ok) {
            failures.push(
              `${slug} @mobile: hero h1 not fully above the fold top=${h1Fold.top} bottom=${h1Fold.bottom} vh=${h1Fold.vh}`
            );
          }
        }

        const realErrors = consoleErrors.filter(
          (e) => !/favicon/i.test(e) && !/Failed to load resource/i.test(e)
        );
        if (realErrors.length) {
          failures.push(`${slug} @${vp.name}: console errors: ${realErrors.join(" | ")}`);
        }

        if (SAMPLE_SLUGS.includes(slug)) {
          const name = `${slug}-${vp.width}x${vp.height}.png`;
          const shotPath = join(shotDir, name);
          await page.screenshot({ path: shotPath, fullPage: false });
          if (existsSync(artifactsDir)) {
            copyFileSync(shotPath, join(artifactsDir, name));
          }
        }

        summary.push({
          slug,
          viewport: `${vp.width}x${vp.height}`,
          overflowOk: okOverflow,
          consoleOk: realErrors.length === 0,
          monoDisplay: mono?.display,
          monoColor: mono?.color,
          imagesOk: images.every((img) => img.complete && img.naturalWidth >= 600),
          imageCount: images.length,
        });
        await page.close();
      }
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  const report = { pass: failures.length === 0, failures, summary };
  writeFileSync(join(shotDir, "qa-summary.json"), JSON.stringify(report, null, 2));
  if (existsSync(artifactsDir)) {
    writeFileSync(join(artifactsDir, "qa-summary.json"), JSON.stringify(report, null, 2));
  }

  if (failures.length) {
    console.error("PLAYWRIGHT QA FAIL");
    for (const f of failures) console.error(" -", f);
    process.exit(1);
  }
  console.log(`PLAYWRIGHT QA PASS (${slugs.length} pages × ${VIEWPORTS.length} viewports)`);
  console.log(`Screenshots in ${shotDir}`);
  if (existsSync(artifactsDir)) console.log(`Artifacts copied to ${artifactsDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
