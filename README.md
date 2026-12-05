# ViralX — website

Travvir-style scroll + 3D site for [ViralX](https://viralx.in), the launch-video studio.
Live: https://viralx-rework.vercel.app

Static site, no build step for the homepage. GSAP ScrollTrigger + Lenis + Three.js (CDN).

## Structure
- `index.html`, `css/style.css`, `js/main.js`, `js/scene.js`, `js/sections.js` — the 3D homepage
- `css/pages.css`, `js/page.js` — inner pages (shared header/footer, menu, forms, reveals)
- `tools/pages/*.html` — **source** for every inner page (discover, explore, pricing, blog, about, contact, signup, login, dashboard, legal, built-with-claude, 404)
- `tools/site.json` — company details (email, phone, address, socials, GSTIN). **Dummy values — replace before launch**
- `tools/build_pages.py` — wraps each page in the shared head/header/footer, writes `<route>/index.html`, `sitemap.xml`, `robots.txt`, and re-stamps the homepage header/footer

```bash
python tools/build_pages.py   # run after editing anything in tools/
python server.py              # http://localhost:3011
```

## Accounts, leads and the client portal (Supabase)
1. Create a free project at supabase.com, run `supabase/schema.sql` in the SQL editor.
2. Authentication → Providers: enable Email (and Google, optional). Add your site URL and `https://www.viralx.in/**` to the redirect URLs.
3. Put the Project URL and anon key in `js/config.js`.

Until those are set, signup/login show a "being set up" notice, contact forms open a pre-filled email, and the newsletter says to email us.

## Deploy
```bash
npx vercel deploy --prod --yes --scope sahilvvis-projects
```

## Temporary: "Built with Claude" page
`tools/pages/built-with-claude.html` + the "Built with Claude" link in `footer()` of `tools/build_pages.py`. To remove: delete the page, delete that link, rerun the build, delete the `built-with-claude/` folder.

## Contact form delivery on Vercel

The contact page uses `/api/contact` to send a plain-text inquiry to one configured inbox. It never accepts a recipient from the visitor. Replies go to the visitor's validated email address. Without a complete configuration the form clearly offers an email draft instead; a draft is not a delivered inquiry.

Configure these in the **viralx-rework** Vercel project, first for the review branch's Preview environment:

- `CONTACT_TO_EMAIL`: the destination inbox.
- `CONTACT_FROM_EMAIL`: a plain sender address on a domain verified by your Resend account. Use the provider's prescribed DNS records, not new nameservers.
- `RESEND_API_KEY`: a sending-only Resend key, stored as a secret.
- `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`: a Cloudflare Turnstile widget for the exact preview hostname. Store the secret server-side only.

Deploy a fresh preview after updating variables. Submit a synthetic inquiry and confirm inbox receipt and the Reply-To header. Do not use test Turnstile keys or a sandbox sender in production. Before releasing, configure production equivalents for `viralx.in` and confirm receipt there. Where possible, restrict the email key to the verified sending domain.

Run the isolated integration tests with `node --test tools/tests/contact.test.cjs`. They do not make network requests or send email.
