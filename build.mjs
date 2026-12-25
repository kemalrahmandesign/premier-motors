#!/usr/bin/env node
// Static site build: renders src/pages.mjs with src/data/site.json into dist/.
// No dependencies. Run: node build.mjs   (or npm run build)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { layout } from './src/templates/layout.mjs';
import pages from './src/pages.mjs';
import { merged } from './src/data/servicePages.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, 'dist');
const site = JSON.parse(readFileSync(join(root, 'src/data/site.json'), 'utf8'));

// Allow the live domain to be supplied at deploy time without editing the JSON.
if (process.env.SITE_URL) site.siteUrl = process.env.SITE_URL;
// Drop specials past their expiry date (main.js also hides them in the browser on the day they expire).
const todayET = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
site.specials = site.specials.filter((s) => !s.expires || s.expires >= todayET);
const siteUrl = (site.siteUrl || '').replace(/\/$/, '');
// BASE_PATH serves the site from a sub-folder (GitHub Pages preview: /premier-motors).
const base = (process.env.BASE_PATH || '').replace(/\/$/, '');
// PREVIEW=1 keeps a test deployment out of Google until the real domain is live.
const preview = process.env.PREVIEW === '1';
const withBase = (html) => (base ? html.replace(/\b(href|src|action|content)="\/(?!\/)/g, `$1="${base}/`) : html);
const buildId = Date.now().toString(36);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, 'src/assets'), join(out, 'assets'), { recursive: true });
cpSync(join(root, 'src/assets/img/favicon.ico'), join(out, 'favicon.ico'));

const list = pages(site);
for (const page of list) {
  const html = withBase(layout(site, { ...page, buildId, noindex: page.noindex || preview }, page.body));
  const file = join(out, page.out);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  console.log('  ✓', page.path);
}

// Old URLs of merged pages. GitHub Pages can't send a 301, so each gets an instant refresh, which Google treats as a
// permanent redirect. They stay indexable (a noindex would drop the old URL instead of passing it on) but off the sitemap.
for (const [slug, to] of Object.entries(merged)) {
  mkdirSync(join(out, slug), { recursive: true });
  writeFileSync(
    join(out, slug, 'index.html'),
    `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Page moved | ${site.name}</title>
<meta http-equiv="refresh" content="0;url=${base}${to}">
${siteUrl ? `<link rel="canonical" href="${siteUrl}${to.split('#')[0]}">` : ''}${preview ? '\n<meta name="robots" content="noindex">' : ''}
</head>
<body><p>This page moved. <a href="${base}${to}">Continue</a></p></body>
</html>
`,
  );
  console.log(`  → /${slug}/ to ${to}`);
}

writeFileSync(
  join(out, 'site.webmanifest'),
  JSON.stringify(
    {
      name: site.legalName,
      short_name: site.name,
      start_url: `${base}/`,
      display: 'standalone',
      background_color: '#0a0a0a',
      theme_color: '#0a0a0a',
      icons: [
        { src: `${base}/assets/img/icon-192.png`, sizes: '192x192', type: 'image/png' },
        { src: `${base}/assets/img/icon-512.png`, sizes: '512x512', type: 'image/png' },
      ],
    },
    null,
    2,
  ),
);

writeFileSync(
  join(out, 'robots.txt'),
  preview ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n${siteUrl ? `\nSitemap: ${siteUrl}/sitemap.xml\n` : ''}`,
);

if (siteUrl) {
  // No <lastmod>: stamping the build date on every page tells Google everything changed on each deploy.
  const urls = list
    .filter((p) => p.sitemap !== false && !p.noindex)
    .map(
      (p) => `  <url><loc>${siteUrl}${p.path}</loc><priority>${p.priority || '0.7'}</priority></url>`,
    )
    .join('\n');
  writeFileSync(
    join(out, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
  );
  console.log('  ✓ sitemap.xml');
} else {
  console.warn(
    '\n  ! siteUrl is empty in src/data/site.json (or SITE_URL env).\n' +
      '    Canonical tags, hreflang, absolute OG image and sitemap.xml are skipped until the domain is set.\n',
  );
}
// llms.txt: a plain-text summary for AI assistants and answer engines (ChatGPT, Perplexity, Gemini, Copilot).
writeFileSync(
  join(out, 'llms.txt'),
  `# ${site.legalName}

> Independent auto repair and body shop in Rockville, Maryland, in business since ${site.founded}. Mechanical repair and body work under one roof. All insurance companies accepted. CarMax MaxCare coverage accepted. Se habla español.

- Address: ${site.address.street}, ${site.address.city}, ${site.address.region} ${site.address.postalCode} (${site.address.note})
- Phone: ${site.phone}
- Hours: Monday–Friday ${site.hours.display}; Saturday and Sunday closed; after-hours key drop
- Serving: ${site.serviceArea.join(', ')} and Montgomery County, MD
- Warranty: 12 months / 12,000 miles on parts and labor
- Free estimates; same-day service on most common jobs; appointments and walk-ins welcome
- Insurance: works with all insurance companies; save on your deductible, up to $500 (call for details)
- CarMax MaxCare: accepts all CarMax MaxCare coverage; save on your deductible (call for details)
- Languages: English, Spanish

## Current specials
${site.specials.map((s) => `- ${s.title}: ${s.detail}${s.price ? ` $${s.price}, regular $${s.regular}.` : ''}${s.fine ? ' ' + s.fine : ''}`).join('\n')}

## Pages
${list
  .filter((p) => p.sitemap !== false && !p.noindex)
  .map((p) => `- [${p.title.split(' | ')[0]}](${(siteUrl || base) + p.path})`)
  .join('\n')}
`,
);

if (preview) console.log('  · preview build: every page is noindex');
if (base) console.log(`  · base path: ${base}`);
console.log(`\nBuilt ${list.length} pages → dist/`);
