# parixit.dev

Personal brand site for Parixit Chaudhari — Independent Developer & Digital Growth Partner.
Static HTML/CSS/JS, built by a zero-dependency Node script, hosted on Vercel.

## Structure

```
build.mjs              src/ → dist/ (pages + partials + sitemap.xml + robots.txt)
src/pages/             one file per page; line 1 is a JSON meta comment (title, description, schema…)
src/partials/          shared blocks: contact-form, credentials  (<!-- @include name -->)
src/assets/css/site.css   design system (tokens → base → layout → type → components → sections → motion)
src/assets/js/site.js     reveals, nav, menu, clock, parallax, process, work preview, enquiry form
src/assets/img/work/   project screenshots (WebP, 2 sizes each)
src/public/            copied to the site root: favicon.svg, favicon-32.png, apple-touch-icon.png, og.png
apps-script/           contact form backend (Google Apps Script → Google Sheet + confirmation email)
tools/check.mjs        static QA: links, assets, alt text, one h1, unique titles/descriptions, JSON-LD
tools/og.html          source of the social image; re-render with `node tools/render-og.mjs`
tools/behance-banner.html  Behance profile banner (3200×410) → brand/; re-render with
                       `node tools/render-og.mjs tools/behance-banner.html brand/behance-banner-3200x410.png 3200 410`
_archive/              the previous (lime) site and design samples, kept for reference — not deployed
```

Template tokens usable in pages and partials: `{{arrow}}`, `{{arrow-out}}`, `{{email}}`, `{{email-direct}}`, `{{year}}`.
Headings marked `data-split` with `<br>` line breaks are split into masked lines at build time.

## Develop

```powershell
node build.mjs
node tools/check.mjs
python -m http.server 4180 --directory dist
```

Then open http://localhost:4180. Rebuild after every change (there is no watcher).

## Deploy (Vercel)

`vercel.json` already sets `buildCommand: node build.mjs` and `outputDirectory: dist`, so no dashboard
changes are needed.

- **Git:** push this folder to the GitHub repo connected to the Vercel project; Vercel builds and deploys.
- **CLI:** `vercel` for a preview, `vercel --prod` for production.

Make sure the project's Framework Preset is "Other" and no Build/Output overrides are set in the dashboard
(they would override `vercel.json`).

### Enable the contact form (required before the form can send)

Until this is done the form validates and then shows an honest "couldn't send" message with a
pre-filled email link — it never shows a false success.

1. `cd apps-script; node harness.js` — runs the backend against shimmed Google APIs (all 7 groups should pass).
2. Create a Google Sheet → Extensions → Apps Script. Paste `apps-script/Code.gs` as Code.gs and add an HTML
   file named `Email` with the contents of `apps-script/Email.html`.
3. Deploy → New deployment → Web app — Execute as: **Me**, Who has access: **Anyone**. Authorise.
4. Copy the `/exec` URL into `ENQUIRY_URL` in `src/assets/js/site.js`, then `node build.mjs` and deploy.
5. Submit a real test enquiry on the live site and check the sheet row and both emails.

Notifications go to `OWNER` in Code.gs (currently your Gmail). Switch it to runtime@parixit.dev once that
mailbox receives mail. Redeploy the Apps Script (new version) after every edit.

### After launch

- Google Search Console: add the `www.parixit.dev` property, verify (DNS TXT via your registrar/Vercel),
  submit `https://www.parixit.dev/sitemap.xml`.
- Run PageSpeed Insights on the live URL — production has compression and HTTP/2, which the local test server lacks.

## Design system (in `site.css`)

- **Colour:** Obsidian #111111, Ivory #F5F4EF, Graphite #737373, Electric Blue #2457FF. Graphite is 4.3:1 on
  Ivory, so small secondary text uses a darker step (#5C5C5C, 6:1); Graphite itself is used for large text
  only. Dark sections use `.theme-dark`, which swaps the role tokens (`--fg`, `--muted`, `--line`, …).
- **Type:** Geist + Geist Mono (Google Fonts, OFL). Fluid scale `--fs-xs` … `--fs-display` via `clamp()`.
- **Grid:** 12 columns, fluid gutter and margin, max width 1680px. Breakpoints 600 / 900 / 1200px.
- **Spacing:** 4px base (`--sp-1` … `--sp-10`), section rhythm `--section`.
- **Motion:** `--ease-out`, `--ease-in-out`, durations `--t-fast` … `--t-reveal`, stagger 70ms. Content is
  visible by default; only elements starting below the fold are hidden until scrolled into view.
  `prefers-reduced-motion` disables all of it. Page-to-page transitions use the native View Transitions API.
- **Components:** buttons (`.btn`, `--primary`, `--sm`, `--lg`), animated arrows, `.link` underline,
  `.status` pill, `.tags`, nav + mobile menu, `.section-head`, numbered `.items`, `.dl-row` lists, `.facts`,
  `.feature` project cards, `.work-row` index with cursor preview, `.svc` rows, `.svc-card`, process
  stepper, FAQ (`<details>`), form fields with inline errors, `.frame`/`.phone` mockups, `.flow` diagrams,
  CTA band, footer.

## QA results (10 December 2026, local build)

- `tools/check.mjs`: 13 pages, no broken links/assets, one h1 each, unique titles and descriptions, valid JSON-LD.
- Lighthouse 12 mobile (simulated slow 4G): Performance 98–100, Accessibility 100, Best Practices 100,
  SEO 100 on home, work, both case studies, services, about and contact. Mobile LCP 1.5–2.0 s, CLS ≤ 0.03,
  TBT 0 ms. Desktop: Performance 99–100, LCP 0.6–1.0 s. (Some runs showed TBT spikes when the machine was
  busy; they did not reproduce on re-runs or in the browser.)
- Contact form: validation and error messages, failure path (no backend) and success path (mock endpoint)
  tested in the browser; backend logic tested with `apps-script/harness.js`.
- Mobile (375px): no horizontal overflow, menu open/close/Escape/focus, navigation.
- Reduced motion: nothing hidden or animating on home, Counterly and About.
