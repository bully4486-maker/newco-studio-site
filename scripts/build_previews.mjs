#!/usr/bin/env node
/**
 * Build unlisted UK Ltd preview pages under /preview/<slug>/index.html
 *
 * Usage:
 *   node scripts/build_previews.mjs
 *   node scripts/build_previews.mjs --mode marketplace
 *   node scripts/build_previews.mjs --data scripts/batch1_10.json
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

function parseArgs(argv) {
  const out = { mode: null, data: join(__dirname, "batch1_10.json") };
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
  };
  const icons = sets[slug] || sets["am-window-cleaning-a4f2"];
  return icons[i % icons.length];
}

function geometricPattern(ink) {
  const c = encodeURIComponent(ink);
  return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E%3Cg fill='none' stroke='${c}' stroke-opacity='.12' stroke-width='1.2'%3E%3Cpath d='M0 40h120M0 80h120M40 0v120M80 0v120'/%3E%3Cpath d='M0 0l120 120M120 0L0 120'/%3E%3C/g%3E%3C/svg%3E")`;
}

function renderPage(p, { mode, baseUrl }) {
  const marketplace = mode === "marketplace";
  const previewUrl = `${baseUrl}/preview/${p.slug}/`;
  const removeMailto = `mailto:keith@newcopacks.co.uk?subject=Remove%20preview%20${encodeURIComponent(p.slug)}`;
  const claimMailto = marketplace
    ? ""
    : `mailto:keith@newcopacks.co.uk?subject=${encodeURIComponent(`[CLAIM][${p.slug}] Preview Site Enquiry`)}`;

  const banner = `<aside class="banner" role="note"><div class="banner-in"><p><strong>Private redesign preview by NewCo Studio</strong> — Prepared as an unsolicited concept for <strong>${esc(p.companyLtd)}</strong>. This is not their official website and is not affiliated with them. Not indexed by search engines and automatically removed after 30 days. Want it deleted now? Email <a href="${removeMailto}">keith@newcopacks.co.uk</a> and we will remove it within 24 hours.</p><a class="banner-claim" href="#claim">Claim for £99 / £199</a></div></aside>`;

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
<div class="ico">${serviceIcon(p.slug, i, p.palette.accent)}</div>
<h3>${esc(s.title)}</h3>
<p>${esc(s.blurb)}</p>
</article>`
    )
    .join("\n");

  const steps = p.steps
    .map(
      (s, i) => `<li><span class="n">${String(i + 1).padStart(2, "0")}</span><div><strong>${esc(s.title)}</strong><p>${esc(s.blurb)}</p></div></li>`
    )
    .join("\n");

  const css = `:root{--ink:${p.palette.ink};--acc:${p.palette.accent};--soft:${p.palette.soft};--paper:${p.palette.paper};--muted:${p.palette.muted};--line:color-mix(in srgb,var(--ink) 12%,transparent)}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:var(--paper);-webkit-font-smoothing:antialiased}
img,svg{display:block;max-width:100%}
a{color:var(--acc)}
.banner{position:sticky;top:0;z-index:50;background:var(--ink);color:#f8fafc;font-size:.84rem;line-height:1.45;border-bottom:3px solid var(--acc)}
.banner-in{max-width:1100px;margin:0 auto;padding:10px 16px;display:flex;gap:14px;align-items:flex-start;justify-content:space-between}
.banner a{color:#fff;text-underline-offset:2px}
.banner-claim{flex:0 0 auto;display:inline-block;background:var(--acc);color:#fff!important;text-decoration:none;font-weight:700;padding:10px 14px;border-radius:8px;white-space:nowrap}
.wrap{max-width:1100px;margin:0 auto;padding:0 16px}
.site-head{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 0}
.brand{display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit}
.mono{flex:0 0 48px;width:48px;height:48px;border-radius:12px;background:linear-gradient(145deg,var(--ink),color-mix(in srgb,var(--ink) 70%,var(--acc)));color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;letter-spacing:.04em;font-size:1rem;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}
.brand strong{display:block;font-size:1.05rem;letter-spacing:-.01em}
.brand span{display:block;font-size:.78rem;color:var(--muted)}
.nav a{color:var(--ink);text-decoration:none;margin-left:16px;font-size:.92rem;font-weight:600}
.hero{position:relative;overflow:hidden;border-radius:0 0 28px 28px;background:linear-gradient(145deg,var(--ink) 0%,color-mix(in srgb,var(--ink) 82%,var(--acc)) 100%);color:#fff;margin-bottom:8px}
.hero:before{content:"";position:absolute;inset:0;background-image:${geometricPattern(p.palette.accent)};opacity:.9;pointer-events:none}
.hero:after{content:"";position:absolute;right:-40px;top:-40px;width:220px;height:220px;border:18px solid color-mix(in srgb,var(--acc) 55%,transparent);border-radius:40px;transform:rotate(18deg);pointer-events:none}
.hero-in{position:relative;z-index:1;padding:42px 16px 48px;max-width:1100px;margin:0 auto;display:grid;gap:22px}
@media(min-width:860px){.hero-in{grid-template-columns:1.2fr .8fr;align-items:end;padding:56px 16px 64px}}
.eyebrow{display:inline-block;font-size:.75rem;letter-spacing:.14em;text-transform:uppercase;opacity:.85;margin-bottom:12px;font-weight:700}
.hero h1{font-size:clamp(1.85rem,4.4vw,3.1rem);line-height:1.08;letter-spacing:-.02em;max-width:16ch;margin-bottom:12px}
.hero .tag{font-size:1.05rem;max-width:42ch;opacity:.92;margin-bottom:22px}
.cta-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:10px;padding:12px 18px;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}
.btn-accent{background:var(--acc);color:#fff}
.btn-ghost{background:transparent;color:#fff;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,#fff 55%,transparent)}
.btn-static{background:color-mix(in srgb,#fff 12%,transparent);color:#fff;box-shadow:inset 0 0 0 1px color-mix(in srgb,#fff 28%,transparent);cursor:default;font-weight:600;font-size:.92rem}
.hero-panel{background:color-mix(in srgb,#fff 10%,transparent);border:1px solid color-mix(in srgb,#fff 18%,transparent);border-radius:18px;padding:18px;backdrop-filter:blur(4px)}
.hero-panel h2{font-size:1rem;margin-bottom:8px}
.hero-panel p{font-size:.9rem;opacity:.9}
.section{padding:48px 0}
.section h2{font-size:clamp(1.45rem,2.6vw,2rem);letter-spacing:-.02em;margin-bottom:8px}
.lead{color:var(--muted);max-width:58ch;margin-bottom:24px}
.grid{display:grid;gap:14px}
@media(min-width:760px){.grid.services{grid-template-columns:repeat(3,1fr)}}
.card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px;transition:transform .25s ease,box-shadow .25s ease}
.card:hover{transform:translateY(-3px);box-shadow:0 14px 30px color-mix(in srgb,var(--ink) 10%,transparent)}
.ico{width:40px;height:40px;margin-bottom:12px;color:var(--acc)}
.card h3{font-size:1.05rem;margin-bottom:6px}
.card p{color:var(--muted);font-size:.94rem}
.how{background:var(--soft);border-radius:22px;padding:22px 18px}
.how ol{list-style:none;display:grid;gap:14px}
@media(min-width:760px){.how ol{grid-template-columns:repeat(3,1fr);gap:18px}}
.how li{display:flex;gap:12px;align-items:flex-start}
.how .n{flex:0 0 auto;width:42px;height:42px;border-radius:12px;background:var(--ink);color:#fff;display:grid;place-items:center;font-weight:800;font-size:.85rem}
.how strong{display:block;margin-bottom:4px}
.how p{color:var(--muted);font-size:.92rem}
.placeholders{display:grid;gap:14px}
@media(min-width:760px){.placeholders{grid-template-columns:1.2fr .8fr}}
.ph{min-height:180px;border-radius:18px;border:1.5px dashed color-mix(in srgb,var(--ink) 28%,transparent);background:repeating-linear-gradient(-45deg,color-mix(in srgb,var(--soft) 70%,#fff),color-mix(in srgb,var(--soft) 70%,#fff) 12px,color-mix(in srgb,var(--ink) 4%,#fff) 12px,color-mix(in srgb,var(--ink) 4%,#fff) 24px);display:grid;place-items:center;text-align:center;padding:18px;color:var(--muted);font-weight:600}
.ph small{display:block;font-weight:500;margin-top:6px;opacity:.85}
#claim{scroll-margin-top:90px}
.claim{background:#fff;border:1px solid var(--line);border-radius:22px;padding:22px 18px;box-shadow:0 18px 40px color-mix(in srgb,var(--ink) 8%,transparent);position:relative;overflow:hidden}
.claim:before{content:"";position:absolute;left:0;top:0;bottom:0;width:6px;background:var(--acc)}
.claim h2{margin-bottom:8px}
.prices{display:grid;gap:10px;margin:16px 0}
@media(min-width:700px){.prices{grid-template-columns:1fr 1fr}}
.price{border:1px solid var(--line);border-radius:14px;padding:14px;background:var(--paper)}
.price b{display:block;font-size:1.2rem;margin-bottom:4px}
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
.fade:nth-child(2){animation-delay:.08s}
.fade:nth-child(3){animation-delay:.16s}
@keyframes up{to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.fade,.card{animation:none;opacity:1;transform:none;transition:none}}
@media(max-width:700px){.banner{position:relative;font-size:.78rem}.banner-in{padding:8px 12px;gap:8px;flex-direction:column;align-items:stretch}.banner-claim{padding:8px 12px;text-align:center}.nav{display:none}}`;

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
<span><strong>${esc(p.displayName)}</strong><span>${esc(p.trade)} · ${esc(p.area)}</span></span>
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
<a class="btn btn-accent" href="#services">View services</a>
<span class="btn btn-static" role="text" aria-disabled="true">[Quote form — wired to your inbox if you go ahead]</span>
</div>
</div>
<div class="hero-panel fade">
<h2>About this preview</h2>
<p>${esc(p.lead)}</p>
</div>
</div>
</section>
<main>
<section class="wrap section" id="services">
<h2>Services</h2>
<p class="lead">Freshly written service outlines for this concept — not copied from any existing website.</p>
<div class="grid services">
${services}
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
<p class="lead">Placeholders only — no scraped images or invented review scores.</p>
<div class="placeholders">
<div class="ph" role="img" aria-label="Project photo placeholder">[Your project photo here]<small>Swap in your own site photos when you claim the page</small></div>
<div class="ph" role="img" aria-label="Reviews placeholder">[Space for your verified Google reviews]<small>Add your own review embed or quotes later</small></div>
</div>
</section>
<section class="wrap section" id="claim">
<div class="claim">
<h2>Claim this preview with NewCo Studio</h2>
<p class="lead">Like the direction? Take the page into your own name. Two clear options:</p>
<div class="prices">
<div class="price"><b>£99 launch</b><span>One-page site handed over in your name.</span></div>
<div class="price"><b>£199 standard</b><span>Tailored edits, your photos &amp; domain setup.</span></div>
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

function main() {
  const args = parseArgs(process.argv);
  const data = JSON.parse(readFileSync(args.data, "utf8"));
  const mode = args.mode || data.mode || "direct";
  const baseUrl = data.baseUrl || "https://studio.newcopacks.co.uk";
  const prospects = data.prospects || [];
  if (!prospects.length) {
    console.error("No prospects found in data file.");
    process.exit(1);
  }

  const results = [];
  for (const p of prospects) {
    const html = renderPage(p, { mode, baseUrl });
    const outDir = join(root, "preview", p.slug);
    mkdirSync(outDir, { recursive: true });
    const outFile = join(outDir, "index.html");
    writeFileSync(outFile, html, "utf8");
    const bytes = Buffer.byteLength(html, "utf8");
    results.push({ slug: p.slug, bytes, kb: +(bytes / 1024).toFixed(2) });
    if (bytes > 25 * 1024) {
      console.warn(`WARN ${p.slug}: ${results.at(-1).kb} KB exceeds 25 KB target`);
    }
  }

  console.log(`Built ${results.length} preview pages (mode=${mode})`);
  for (const r of results) console.log(`  ${r.slug}: ${r.kb} KB`);
}

main();
