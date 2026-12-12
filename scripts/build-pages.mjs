// Builds the static guide pages (how to play, about, FAQ) into public/ so search engines
// have real, readable content to index. usage: node scripts/build-pages.mjs  (runs before vite build)
import fs from 'node:fs';
const SITE = 'https://pen-fight-sg-fuio.onrender.com';
const pages = JSON.parse(fs.readFileSync('pages/pages.json', 'utf8'));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const nav = pages.map((p) => `<a href="/${p.slug}">${p.nav}</a>`).join('');
for (const p of pages) {
  const url = `${SITE}/${p.slug}`;
  const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Pen Fight', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: p.nav, item: url }] };
  const extra = p.faq ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }
    : p.howto ? { '@context': 'https://schema.org', '@type': 'HowTo', name: p.h1, description: p.description, step: p.howto.map(([name, text], i) => ({ '@type': 'HowToStep', position: i + 1, name, text })) } : null;
  const body = p.faq ? p.intro + p.faq.map(([q, a]) => `<h2>${q}</h2><p>${a}</p>`).join('') : p.html;
  fs.writeFileSync(`public/${p.slug}.html`, `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}" />
<link rel="canonical" href="${url}" />
<meta name="robots" content="index, follow, max-image-preview:large" />
<meta name="theme-color" content="#2f4a3a" />
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" /><link rel="icon" type="image/svg+xml" href="/favicon.svg" /><link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<meta property="og:type" content="article" /><meta property="og:site_name" content="Pen Fight" /><meta property="og:url" content="${url}" />
<meta property="og:title" content="${esc(p.title)}" /><meta property="og:description" content="${esc(p.description)}" />
<meta property="og:image" content="${SITE}/og-image.jpg" /><meta name="twitter:card" content="summary_large_image" />
<script type="application/ld+json">${JSON.stringify(crumbs)}</script>
${extra ? `<script type="application/ld+json">${JSON.stringify(extra)}</script>` : ''}
<style>
:root{color-scheme:light}body{margin:0;background:#f6efe1;color:#2b2418;font:17px/1.65 system-ui,-apple-system,Segoe UI,sans-serif}
header{background:#24382c;color:#f6e7b8}header .in,main,footer .in{max-width:760px;margin:0 auto;padding:0 20px}
header .in{display:flex;align-items:center;gap:14px;padding-top:14px;padding-bottom:14px;flex-wrap:wrap}
header a.brand{display:flex;align-items:center;gap:10px;color:#f6e7b8;text-decoration:none;font:700 22px Georgia,serif;margin-right:auto}
header img{width:36px;height:36px;border-radius:9px}nav{display:flex;gap:14px;flex-wrap:wrap}nav a{color:#e8d6a6;text-decoration:none;font-size:15px}nav a:hover{text-decoration:underline}
main{padding-top:28px;padding-bottom:40px}h1{font:700 clamp(30px,5vw,44px)/1.15 Georgia,serif;margin:0 0 14px}h2{font:700 24px/1.3 Georgia,serif;margin:34px 0 8px}h3{margin:22px 0 4px}
.lead{font-size:19px;color:#4a3d2a}a{color:#7a3b1d}.cta{display:inline-block;margin:18px 0 8px;padding:14px 26px;border-radius:12px;background:#ecd29c;color:#253528;font-weight:700;text-decoration:none;box-shadow:0 3px 0 #b99a5a}
.cta:hover{filter:brightness(1.05)}figure{margin:22px 0}figure img{width:100%;border-radius:14px;box-shadow:0 6px 20px #0002}figcaption{font-size:14px;color:#6b5b42}
ol li,ul li{margin:6px 0}footer{background:#ebe1cc;font-size:14px;color:#5b4c36}footer .in{padding-top:18px;padding-bottom:18px}
</style></head>
<body><header><div class="in"><a class="brand" href="/"><img src="/icon-192.png" alt="Pen Fight logo" width="36" height="36" />Pen Fight</a><nav><a href="/">Play</a>${nav}</nav></div></header>
<main><h1>${p.h1}</h1>${body}
<p><a class="cta" href="/">Play Pen Fight free →</a></p></main>
<footer><div class="in">Pen Fight · a free 3D pen fighting game for two players, made in India. <a href="/">Play now</a> · ${pages.map((q) => `<a href="/${q.slug}">${q.nav}</a>`).join(' · ')}</div></footer>
</body></html>
`);
}
console.log('pages:', pages.map((p) => p.slug).join(', '));
