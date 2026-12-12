// build.mjs — `node build.mjs` turns src/ into a static site in dist/. No dependencies.
//
// src/pages/**.html   page bodies. Line 1 is an HTML comment holding JSON meta:
//                     <!-- {"title": "...", "description": "...", "cta": false} -->
// src/partials/*.html shared blocks, pulled in with <!-- @include name -->
// src/assets/         copied to dist/assets (css/js get a ?v=hash for long caching)
// src/public/         copied to the dist root (favicon, og image, ...)
//
// Output is folder-style (work/counterly/index.html) so any static server, and
// Vercel with cleanUrls, serves /work/counterly.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SITE = 'https://www.parixit.dev';
const OUT = 'dist';
const YEAR = new Date().getFullYear();
const TODAY = new Date().toISOString().slice(0, 10);

const NAV = [['/', 'Home'], ['/work', 'Work'], ['/services', 'Services'], ['/about', 'About'], ['/contact', 'Contact']];
const EMAIL = 'info@parixit.dev';
const EMAIL_DIRECT = 'runtime@parixit.dev';
const SOCIAL = [['GitHub', 'https://github.com/parixitc9'], ['LinkedIn', 'https://www.linkedin.com/in/parixit-chaudhari']];

const read = f => fs.readFileSync(f, 'utf8');
const walk = d => fs.readdirSync(d, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const hash = f => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync('src/assets', `${OUT}/assets`, { recursive: true });
fs.cpSync('src/public', OUT, { recursive: true });
const V = { css: hash('src/assets/css/site.css'), js: hash('src/assets/js/site.js') };

// ---- small template helpers, usable in pages and partials as {{name}} ----
const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8h13M9 3l5 5-5 5"/></svg>';
const ARROW_OUT = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 12 12 4M5 4h7v7"/></svg>';
const TOKENS = {
  arrow: `<span class="arw" aria-hidden="true">${ARROW}${ARROW}</span>`,
  'arrow-out': `<span class="arw arw--out" aria-hidden="true">${ARROW_OUT}${ARROW_OUT}</span>`,
  email: EMAIL, 'email-direct': EMAIL_DIRECT, year: YEAR,
};
const partial = name => read(`src/partials/${name}.html`);
// <h2 data-split>One<br>Two</h2> → masked lines for the reveal. Spaces between lines keep words apart for screen readers.
const splitLines = html => html.replace(/(<(h[1-6]|p)\b[^>]*\bdata-split\b[^>]*>)([\s\S]*?)(<\/\2>)/g, (_, open, tag, inner, close) =>
  open + inner.split(/<br\s*\/?>/i).map((l, i) => `<span class="line" style="--l:${i}"><span>${l.trim()}</span></span>`).join(' ') + close);
const expand = html => splitLines(html)
  .replace(/<!--\s*@include\s+([\w-]+)\s*-->/g, (_, n) => expand(partial(n)))
  .replace(/\{\{([\w-]+)\}\}/g, (m, k) => k in TOKENS ? TOKENS[k] : m);

// ---- pages ----
const pages = walk('src/pages').map(file => {
  const raw = read(file);
  const m = raw.match(/^<!--\s*(\{[\s\S]*?\})\s*-->\s*/);
  if (!m) throw new Error(`${file}: missing meta comment on line 1`);
  const rel = path.relative('src/pages', file).replace(/\\/g, '/').replace(/\.html$/, '');
  const url = rel === 'index' ? '/' : '/' + rel;
  return { cta: true, ...JSON.parse(m[1]), url, body: expand(raw.slice(m[0].length)) };
});
const byUrl = Object.fromEntries(pages.map(p => [p.url, p]));

function breadcrumbs(p) {
  const parts = p.url.split('/').filter(Boolean);
  return parts.map((_, i) => {
    const url = '/' + parts.slice(0, i + 1).join('/');
    return { url, name: byUrl[url]?.crumb || byUrl[url]?.title.split(' — ')[0] || parts[i] };
  });
}

function schema(p) {
  const out = [];
  if (p.url !== '/' && p.url !== '/404') out.push({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [{ url: '/', name: 'Home' }, ...breadcrumbs(p)].map((c, i) => ({
      '@type': 'ListItem', position: i + 1, name: c.name, item: SITE + (c.url === '/' ? '/' : c.url) })),
  });
  // FAQ schema is read from the visible FAQ markup, so the two can never drift apart
  const faqs = [...p.body.matchAll(/<summary[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>[\s\S]*?<\/summary>\s*<div class="faq__answer">([\s\S]*?)<\/div>/g)];
  if (faqs.length) out.push({
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: faqs.map(([, q, a]) => ({ '@type': 'Question', name: strip(q),
      acceptedAnswer: { '@type': 'Answer', text: strip(a) } })),
  });
  if (p.schema) out.push(...[].concat(p.schema).map(s => ({ '@context': 'https://schema.org', ...s })));
  return out.map(s => `<script type="application/ld+json">${JSON.stringify(s).replace(/</g, '\\u003c')}</script>`).join('\n');
}
const strip = s => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&rsquo;/g, '’').replace(/&mdash;/g, '—').trim();

function nav(p) {
  const section = p.url === '/' ? '/' : '/' + p.url.split('/')[1];
  const links = NAV.map(([href, label]) =>
    `<li><a href="${href}"${href === section ? (href === p.url ? ' aria-current="page"' : ' aria-current="true"') : ''}>${label}</a></li>`).join('');
  const menuLinks = NAV.map(([href, label], i) =>
    `<li style="--i:${i}"><a href="${href}"${href === section ? ' aria-current="page"' : ''}><span class="menu__num">0${i + 1}</span>${label}</a></li>`).join('');
  return `
<a class="skip" href="#main">Skip to content</a>
<header class="nav" data-nav>
  <div class="wrap nav__inner">
    <a class="brand" href="/" aria-label="parixit.dev — home"><span class="brand__word">parixit<i class="brand__dot" aria-hidden="true"></i>dev</span></a>
    <nav class="nav__links" aria-label="Primary"><ul>${links}</ul></nav>
    <a class="btn btn--primary btn--sm nav__cta" href="/contact">Let’s Talk ${TOKENS.arrow}</a>
    <button class="nav__toggle" type="button" aria-expanded="false" aria-controls="menu" data-menu-toggle>
      <span class="sr-only">Menu</span><span class="nav__burger" aria-hidden="true"></span>
    </button>
  </div>
</header>
<div class="menu theme-dark" id="menu" data-menu hidden>
  <div class="wrap menu__inner">
    <nav aria-label="Mobile"><ul class="menu__links">${menuLinks}</ul></nav>
    <div class="menu__foot">
      <a class="btn btn--primary" href="/contact">Let’s Talk ${TOKENS.arrow}</a>
      <a class="link" href="mailto:${EMAIL}">${EMAIL}</a>
    </div>
  </div>
</div>`;
}

const CTA = p => `
<section class="cta theme-dark" aria-labelledby="cta-title">
  <div class="wrap">
    <p class="label" data-reveal="up">Start a project</p>
    <h2 class="cta__title" id="cta-title" data-split>Let’s build<br>something better.</h2>
    <div class="cta__row" data-reveal="up">
      <p class="cta__text">Tell me about your business and what you want to achieve. I’ll reply personally with honest next steps.</p>
      <a class="btn btn--primary btn--lg" href="/contact${p.ctaService ? `?service=${p.ctaService}` : ''}">Discuss your project ${TOKENS.arrow}</a>
    </div>
  </div>
</section>`;

function footer() {
  const navLinks = NAV.map(([h, l]) => `<li><a class="link" href="${h}">${l}</a></li>`).join('');
  const social = SOCIAL.map(([l, h]) => `<li><a class="link" href="${h}" rel="me noopener" target="_blank">${l}<span class="sr-only"> (opens in a new tab)</span></a></li>`).join('');
  return `
<footer class="footer theme-dark">
  <div class="wrap">
    <div class="footer__grid">
      <div class="footer__intro">
        <p class="footer__tag">Build better.<br>Grow smarter.</p>
        <p class="footer__who">Parixit Chaudhari — Independent Developer &amp; Digital Growth Partner. Based in Gujarat, India, working with businesses worldwide.</p>
      </div>
      <div class="footer__col"><p class="label">Navigate</p><ul>${navLinks}</ul></div>
      <div class="footer__col"><p class="label">Contact</p><ul>
        <li><a class="link" href="mailto:${EMAIL}">${EMAIL}</a></li>
        <li><a class="link" href="mailto:${EMAIL_DIRECT}">${EMAIL_DIRECT}</a></li>${social}</ul></div>
    </div>
    <p class="footer__mark" aria-hidden="true">parixit<i class="brand__dot"></i>dev</p>
    <div class="footer__bottom">
      <p>© ${YEAR} Parixit Chaudhari</p>
      <a class="link" href="/privacy">Privacy Policy</a>
      <a class="footer__top" href="#top">Back to top <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 15V2M3 7l5-5 5 5"/></svg></a>
    </div>
  </div>
</footer>`;
}

function layout(p) {
  const canonical = SITE + (p.url === '/' ? '/' : p.url);
  const title = esc(p.title);
  const desc = esc(p.description);
  return `<!DOCTYPE html>
<html lang="en" id="top">
<head>
<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-K4HJPNQ3"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${desc}">
${p.url === '/404' ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
<meta property="og:type" content="${p.ogType || 'website'}">
<meta property="og:site_name" content="parixit.dev">
<meta property="og:locale" content="en_US">
<meta property="og:url" content="${canonical}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="${SITE}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="parixit.dev — Build better. Grow smarter.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${SITE}/og.png">
<meta name="theme-color" content="#F5F4EF">
<meta name="google-site-verification" content="9MhVcMSyKk0fipalmb0L7L8fV6HCDADpvEBAUHyLLg0">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400..600&family=Geist+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="/assets/css/site.css?v=${V.css}">
${p.preload ? `<link rel="preload" as="image" href="${p.preload}" fetchpriority="high">` : ''}
<script>addEventListener('pagereveal',function(e){var t=e.viewTransition,n=function(){};if(t){t.ready.catch(n);t.finished.catch(n);t.updateCallbackDone.catch(n)}})</script>
<script src="/assets/js/site.js?v=${V.js}" defer></script>
${schema(p)}
</head>
<body class="${p.bodyClass || ''}">
${nav(p)}
<main id="main">
${p.body}
</main>
${p.cta ? CTA(p) : ''}
${footer()}
</body>
</html>
`;
}

for (const p of pages) {
  const file = p.url === '/' ? 'index.html' : p.url === '/404' ? '404.html' : p.url.slice(1) + '/index.html';
  fs.mkdirSync(path.dirname(`${OUT}/${file}`), { recursive: true });
  const html = layout(p);
  const left = html.match(/\{\{[\w-]+\}\}|<!--\s*@include/);
  if (left) throw new Error(`${p.url}: unexpanded "${left[0]}"`);
  fs.writeFileSync(`${OUT}/${file}`, html);
}

const listed = pages.filter(p => p.url !== '/404').sort((a, b) => a.url.localeCompare(b.url));
fs.writeFileSync(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${listed.map(p => `  <url><loc>${SITE}${p.url === '/' ? '/' : p.url}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}
</urlset>
`);
fs.writeFileSync(`${OUT}/robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);

console.log(`built ${pages.length} pages → ${OUT}/`);
