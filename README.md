# ViralX — website

Travvir-style scroll + 3D site for [ViralX](https://viralx.in), the launch-video studio.
Live: https://viralx-rework.vercel.app

Static site, no build step for the homepage. GSAP ScrollTrigger + Lenis + Three.js (CDN).

## Structure
- `index.html`, `css/style.css`, `js/main.js`, `js/scene.js`, `js/sections.js` — the 3D homepage
- `css/pages.css`, `js/page.js` — inner pages (shared header/footer, menu, forms, reveals)
- `tools/pages/*.html` — **source** for every inner page (product launch video, 3D product animation, discover, explore, pricing, blog, about, contact, signup, login, dashboard, legal, built-with-claude, 404)
- `tools/site.json` — company details (email, phone, address, socials, GSTIN). **Dummy values — replace before launch**
- `tools/build_pages.py` — wraps each page in the shared head/header/footer, writes `<route>/index.html`, `sitemap.xml`, `robots.txt`, and re-stamps the homepage header/footer

```bash
python tools/build_pages.py   # run after editing anything in tools/
python server.py              # http://localhost:3011
node --test tests/contact-api.test.js  # mocked contact-delivery checks; no live lead
```

## Accounts, leads and the client portal (Supabase)
1. Create a free project at supabase.com, run `supabase/schema.sql` in the SQL editor.
2. Authentication → Providers: enable Email (and Google, optional). Add your site URL and `https://www.viralx.in/**` to the redirect URLs.
3. Put the Project URL and anon key in `js/config.js`.

Until Supabase is configured, signup/login show a "being set up" notice. Contact delivery uses separate provider settings described below and retains an email-draft fallback; the newsletter says to email us.

### Inquiry delivery and measurement

The contact API reports whether online submission is configured and only sends after server-side validation, Turnstile verification and a confirmed email-provider response. Provider setup is unresolved until the deployment owner verifies `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL`, `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`; do not put their values in this repository. A visible `mailto:` fallback remains available and requires the visitor to send the draft from their email app. No live inquiry was sent as part of this work; delivery tests use mocked providers.

Existing analytics tags and consent behavior are unchanged. This revamp adds no custom tracking events or lead fields to analytics, and makes no application logs of inquiry contents. Tracking was not added to the new service pages, so their page-view measurement is a gap; no form-level funnel events are available. Provider-managed automatic page-view/referrer handling has not been verified for query strings and needs owner review. No new tracking was added to auth, portal or reset pages.

Media accessibility follow-up: no `.vtt`/`.srt` caption files or `<track>` captions are present. The SaaS demo page includes a written visual walkthrough, but the studio reel’s audio and captions were not independently verified; no captions were fabricated.

## Deploy
```bash
npx vercel deploy --prod --yes --scope sahilvvis-projects
```

## Temporary: "Built with Claude" page
`tools/pages/built-with-claude.html` + the "Built with Claude" link in `footer()` of `tools/build_pages.py`. To remove: delete the page, delete that link, rerun the build, delete the `built-with-claude/` folder.
