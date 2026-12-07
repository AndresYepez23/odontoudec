# OdontoUdeC — Cloudflare migration handoff

Date: 2026-11-16

## Goal and safety rules

Move OdontoUdeC hosting and its three Netlify Functions to Cloudflare without changing Supabase data, Resend, PostHog, or OneSignal. Keep the Netlify site available until the Cloudflare Worker is attached to the custom domain and the complete browser test matrix passes.

Do not commit secret values. Do not change registrar nameservers or delete the Netlify site before the DNS cutover is verified.

## Git state

- Repository: `AndresYepez23/odontoudec`
- Migration branch: `migration/cloudflare-workers`
- Branch baseline: latest successful Netlify production commit `ddc1822157570d9a48e68416a2b78de11397223a` (SEO Cartagena guide cluster).
- Backup branch: `backup/pre-seo-rollback-20261116`.
- Netlify production remains on deployment `6af4d7718906c2b57d1e72d9`; the later rollback deployment was skipped because the Netlify account exceeded its credit usage limit.
- The live SEO pages are preserved in the migration branch.

## Application architecture

- Multi-page static site: HTML, CSS and JavaScript at the repository root.
- No root `package.json`, no `netlify.toml`, and no traditional build step.
- Public files: root HTML, `assets/`, `guias/`, `oauth/consent/`, `manifest.webmanifest`, `OneSignalSDKWorker.js`, `academia-enhancements.js`, `enhancements.css`, `robots.txt`, and `sitemap.xml`.
- The three original Netlify Functions are:
  - `netlify/functions/admin-api.js`
  - `netlify/functions/giphy-config.js`
  - `netlify/functions/posthog-analytics.js`
- Frontend calls retain their original paths:
  - `/.netlify/functions/admin-api`
  - `/.netlify/functions/giphy-config`
  - `/.netlify/functions/posthog-analytics`
- Cloudflare source modules are in `src/worker.js`, `src/admin-api.js`, `src/giphy-config.js`, and `src/posthog-analytics.js`.

## Cloudflare production deployment — current verified state

The Worker named `odontoudec-staging` is now the active Cloudflare production candidate. It is tagged `odontoudec`, `production`, and `kv-static-assets`. Its workers.dev endpoint is enabled and previews are disabled.

- Worker URL: `https://odontoudec-staging.andressimonyepezarrieta23.workers.dev`
- Health endpoint: `/_cloudflare/health`
- Latest deployment ID: `b185d11b-cde7-462f-bf86-7489a6bf9dbb`
- Latest version ID: `5519f354-72f8-4b0d-b43f-93c536419c6c`
- Traffic allocation: 100% of this Worker.
- Worker source compiled and deployed successfully through the Cloudflare API.
- A new Worker named `odontoudec-production` was briefly created without all secrets due tool security restrictions, then deleted. Do not use it.
- The older Worker named `odontoudec` from 2026-11-08 was not overwritten.

### Static files

The static site uses a dedicated Workers KV namespace because the direct Workers Static Assets upload flow required a short-lived upload JWT that was not accepted by the connected API session. The KV approach uses Cloudflare's supported KV bulk API and Worker KV binding.

- Namespace: `ODONTOUDEC_STATIC_ASSETS`
- Namespace ID: `65c7a40b759a473891bb8c9fbba9b91c`
- Worker binding: `ODO_ASSETS`
- Verified uploaded key count: 85.
- Includes all public HTML, SEO guides, CSS, JS, SVG, PNG, PWA manifest, OneSignal service worker, robots.txt and sitemap.xml.
- Internal docs, scripts, Supabase migrations, and Netlify function source are not published as static assets.
- Worker serves static files from KV, caches responses with Cloudflare Cache API, supports GET/HEAD, preserves multi-page URLs, and redirects `/guias` to `/guias/`.
- Health endpoint checks the root page, guides page, and presence of all seven secrets without exposing secret values.

### Server functions

The Worker preserves the existing frontend routes and runs the three server functions:

1. `admin-api`: validates the Supabase user session and `is_admin` RPC before using the privileged Supabase key for admin actions.
2. `giphy-config`: validates authenticated Supabase sessions before returning the GIPHY key for the requested scope. Key mapping:
   - community: `GIPHY_API_KEY`
   - private: `GIPHY_API_KEY_2`
   - groups: `GIPHY_API_KEY_3`
3. `posthog-analytics`: checks `is_admin` before running HogQL queries for project `714898` at `https://us.posthog.com`.

### Worker secrets

Cloudflare confirmed all seven bindings on the deployed Worker, each stored as `secret_text`:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GIPHY_API_KEY`
- `GIPHY_API_KEY_2`
- `GIPHY_API_KEY_3`
- `POSTHOG_PERSONAL_API_KEY`

No secret values are stored in Git. The user plans to rotate the two privileged API keys later; update the Worker secrets after rotation.

## Domain and DNS

- Cloudflare account connection is active.
- Account Workers subdomain: `andressimonyepezarrieta23`.
- Zone: `odontoudec.online`.
- Zone status: `pending`; registrar delegation has not yet been changed.
- Cloudflare nameservers:
  - `keira.ns.cloudflare.com`
  - `pranab.ns.cloudflare.com`
- Registrar is identified by Cloudflare as INWX GmbH. Cowabi appears to be the user-facing reseller/panel; the user must make the nameserver change in the domain management panel.
- Do not claim the custom domain is already served by Cloudflare. It is not attached yet.
- The pending zone currently keeps the temporary Netlify fallback:
  - Apex A: `odontoudec.online -> 75.2.60.5`
  - WWW CNAME: `www.odontoudec.online -> odontoudec.netlify.app`
- After the user changes nameservers and Cloudflare marks the zone active, attach `odontoudec.online` and `www.odontoudec.online` to the production Worker using Cloudflare Worker custom domains. Confirm HTTPS before switching any remaining traffic.
- Keep the old `odontoudec` Worker untouched unless a later explicit migration plan needs it.

## Resend DNS

Resend domain `auth.odontoudec.online` remains verified, sending enabled, receiving disabled.

The pending Cloudflare zone contains these DNS-only records:
- TXT `resend._domainkey.auth.odontoudec.online` — DKIM.
- CNAME `rsend.auth.odontoudec.online -> rsend-sae1.forge.rmta.net`.
- CNAME `send.auth.odontoudec.online -> send.forge.rmta.net`.
- TXT `_dmarc.odontoudec.online` — `v=DMARC1; p=none;`.

Keep all mail/authentication records DNS-only. Before nameserver cutover, audit Cowabi's complete DNS zone, especially any MX/SPF records or other subdomains, and copy only verified current records.

## Remaining validation and cutover

1. Ask the user to open `https://odontoudec-staging.andressimonyepezarrieta23.workers.dev/_cloudflare/health` and verify the response reports `status: ok`, both pages ready, and seven configured secrets.
2. Test root page, all sitemap URLs, SEO guides, PWA manifest, OneSignal service worker, chat, GIPHY scopes, admin actions, PostHog admin metrics, Supabase login/registration/recovery/OAuth, forms, and mobile layout.
3. The current web/tool environment cannot directly fetch workers.dev URLs, so do not claim browser end-to-end validation until the user or an accessible browser test confirms it.
4. Audit the full live DNS zone at Cowabi and verify mail records before the user changes nameservers to the Cloudflare pair.
5. Once Cloudflare zone status is `active`, attach the apex and www custom domains to the production Worker and verify HTTPS.
6. Keep Netlify available for rollback until the custom domain and full functional matrix pass. Do not delete Netlify until explicit final confirmation.

## Important implementation constraints

- This is a multi-page site, not an SPA. Do not configure an SPA fallback.
- Preserve the existing HTML paths, query strings, SEO URLs, PWA routes, and function paths.
- Do not migrate Supabase data or change auth configuration as part of the hosting cutover.


## Production deployment verification — 2026-11-16

- Cloudflare Worker `odontoudec-staging` is deployed at 100% on version `5519f354-72f8-4b0d-b43f-93c536419c6c` (deployment `b185d11b-cde7-462f-bf86-7489a6bf9dbb`).
- The Worker source includes the router and all three modules: `admin-api.js`, `giphy-config.js`, and `posthog-analytics.js`.
- Routes preserved: `/.netlify/functions/admin-api`, `/.netlify/functions/giphy-config`, `/.netlify/functions/posthog-analytics`.
- Static website is stored in KV namespace `ODO_ASSETS`; 85 keys confirmed, including index, chat, academic pages, PWA files, sitemap, robots, and all guide pages.
- Health route: `/_cloudflare/health` (reports presence of all seven secrets and key assets).
- Custom domains `odontoudec.online` and `www.odontoudec.online` are attached and enabled on the Worker. `cf-test.odontoudec.online` is also attached for testing.
- Cloudflare zone is `active`; nameservers are `keira.ns.cloudflare.com` and `pranab.ns.cloudflare.com`.
- Resend DKIM TXT, DMARC TXT, and two sending CNAMEs are DNS-only.
- A live HTTP smoke test from the execution environment was blocked by outbound-domain restrictions. Cloudflare API confirms deployment, routing source, assets, secrets, custom domains, and active zone; user should still test critical browser flows.
- Netlify remains intact as rollback until end-to-end verification is complete.

## Editorial API synchronization prepared — 2026-12-05

The `integration/editorial-worker-sync` branch prepares the Cloudflare Worker for the
editorial actions added to `netlify/functions/admin-api.js` on
`expansion/odontoudec-2027`. **This branch has not been deployed.** The active
`odontoudec-staging` deployment remains `b185d11b-cde7-462f-bf86-7489a6bf9dbb`
(version `5519f354-72f8-4b0d-b43f-93c536419c6c`, 100% traffic), as confirmed
through the Cloudflare API on 2026-12-05. Its `admin-api.js` has no editorial actions.

Commit `7cf27f8` deleted the four `src/` files while adding the production
verification note. This branch restores them from `1fdd872`, the last commit
containing the full Worker source. The restored `src/admin-api.js` matched the
current Cloudflare module before the editorial additions. It preserves the
`createAdminHandler(env)` adapter, the Fetch router in `src/worker.js`, the three
existing function routes, and the `ODO_ASSETS` KV binding. The new administrative
actions are `editorial`, `editorial-item`, `editorial-history`, `editorial-export`,
`editorial-save`, and `editorial-status`.

Run the local Worker integration checks with:

```sh
node --test scripts/test-worker-editorial.mjs
git diff --check
```

Do not use a direct `PUT /workers/scripts/odontoudec-staging`: that endpoint
activates code immediately. The release uses the Versions endpoint without
traffic, followed by a separate deployment. The current deployed KV namespace
contains 85 keys and remains the rollback target. The new version must retain
all seven secrets through explicit `inherit` bindings from the deployed version.

## Static-first release prepared on 2026-12-05

Supabase is on the Free plan with no verified database backup, so the three
new SQL migrations remain unapplied. `survey-submissions` v6 and
`patient-bank-intake` v8 are deployed and backward compatible with the present
schema. Market and editorial UI stay unpublished until the schema and access
tests are ready.

`scripts/build-kv-release.mjs` builds a reviewable KV package from the clean
expansion checkout. In `static-first` mode it preserves seven current pages or
scripts that depend on backend rollout, and includes the other 331 public files.
The package contains 338 values (about 6.84 MB) plus `_release.json`: 339 keys
total. `scripts/verify-kv-release.mjs` checked the 220 sitemap routes, hashes,
MIME types, exclusion list and 6,108 HTML/CSS/PWA links. Browser checks at 390
and 1280 px loaded the mixed site without JavaScript errors, missing local
assets or horizontal overflow. The Worker tests passed 9/9.

The package was built from expansion commit `8457844`; Worker cache and release
marker use `expansion-2027-8457844`. A new KV namespace must receive all 339
keys; never overwrite the current namespace. Stage the Worker as a new version
with `ODO_ASSETS` bound to that namespace, inherited secrets from version
`5519f354-72f8-4b0d-b43f-93c536419c6c`, and zero production traffic.
Check its health, index, sitemap, version URL, functions, 404, and critical
mobile routes. Only then deploy it to the domain. Rollback deploys the old
Worker version, which still binds the untouched old KV namespace. Database
changes and their data require a separate backup and rollback plan.

### Remote staging result

The isolated namespace `ODONTOUDEC_STATIC_ASSETS_2027_8457844`
(`e2010874a1034abf84372bfd93fe1626`) now contains all 339 expected keys.
Cloudflare listed 339 keys and returned the correct release marker. SHA-256
matches were checked after upload for `index.html`, `404.html`, `sitemap.xml`,
the large PDF worker, and the preserved survey and admin script. The previous
namespace `65c7a40b759a473891bb8c9fbba9b91c` was not modified.

Worker version 13 (`78ff1a22-738b-4610-9841-53311fc45128`) was uploaded
without a deployment. Its `ODO_ASSETS` binding points to the isolated namespace
and all seven `secret_text` bindings were inherited from the preceding version.
Cloudflare's Versions API accepted only `version_id: "latest"` for inheritance;
the uploader checked that `latest` was exactly the deployed version
`5519f354-72f8-4b0d-b43f-93c536419c6c` immediately before upload.
The deployment list still shows that old version at 100% traffic.

Version URLs remained disabled. Automatic approval review rejected enabling
them because they would add a public URL for a Worker with production bindings.
The owner subsequently requested direct publication. The Worker version was
therefore deployed to the existing domain, with the old version and KV kept for
rollback.

### Production activation

Deployment `0892134d-66bc-4b6e-97a3-b4bedd9a24f3` now assigns 100% of
`odontoudec-staging` traffic to version 13
(`78ff1a22-738b-4610-9841-53311fc45128`). The domain health response is
`ok`, reports 339 assets, seven configured secrets and release
`expansion-2027-8457844`. A `curl` crawl checked all 220 indexable routes for
HTTP 200, H1 and canonical, with no failures. Chromium loaded eight key routes
at 390 and 1280 px without JavaScript errors or horizontal overflow. The
SDK asset serves as JavaScript, `sitemap.xml` as XML, and missing routes return
`404.html` with HTTP 404. Unauthenticated requests to the three server
functions returned HTTP 401. No authenticated or database write flow was
tested during activation. The market and editorial SQL migrations remain
unapplied; their UI is still held from this release.

Rollback: deploy version 12 `5519f354-72f8-4b0d-b43f-93c536419c6c` at
100% to rebind the untouched original KV namespace
`65c7a40b759a473891bb8c9fbba9b91c`. Check `/_cloudflare/health` for 85
assets afterward. Do not delete either namespace until the later database
activation is verified.

## Navigation and content release — 2026-12-06

Site commit `09dbd78` restores the pre-expansion student navigation order on
Inicio. Newly added sections appear last in Más on mobile and desktop. The
shared public-page header uses a compact, accessible mobile menu. Actualidad
and Sobre OdontoUdeC gained practical guidance. The site validator now checks
unique titles and descriptions and the presence of interactive tool forms.

Worker commit `7b6ed56` serves a scoped KV overlay before the unchanged base
namespace. The overlay `ODONTOUDEC_NAV_OVERLAY_09dbd78`
(`ca734fb02bd540848282c28d7e0797b3`) contains 218 changed public HTML/CSS
files plus `_release.json`. All 218 hashes and the exact set of 219 keys were
verified. It excludes the existing survey-options asset, which stays only in
the base namespace `e2010874a1034abf84372bfd93fe1626`. No Supabase data or
schema was changed.

Worker version 14 (`37c9ab70-10d4-4d99-a488-d02f5c9a248b`) inherited the
seven production secrets and binds both KV namespaces. Deployment
`7b160d21-5408-4c12-94e8-5643be9c2cf4` routes 100% of traffic to v14.
Production health reports `ok`, 339 assets, seven secrets and
`expansion-2027-09dbd78`. All 220 sitemap routes returned source-matching
bytes, one H1 and the expected canonical. Chromium checked 390 and 1280 px:
the mobile header is one row, the new sections are last in Más, and there is
no horizontal overflow or JavaScript page error.

Rollback: deploy v13 `78ff1a22-738b-4610-9841-53311fc45128` at 100%.
That version ignores the overlay and serves the prior static release.

An incomplete, unbound upload namespace
`ODONTOUDEC_STATIC_ASSETS_2027_09dbd78`
(`72be7a7b9dbd41e99279957db51bb06b`) had 17 files from release staging.
The owner explicitly authorized cleanup on 2026-12-06. After confirming v14
did not bind that namespace, it was deleted. The earlier automatic review had
rejected deletion before that authorization.

## Illustrated guide release — 2026-12-06

Site commit `ab43daa` adds eight original, decorative SVG illustrations and
topic colors. The 177 generated guides now have an article-specific table of
contents derived from their real section headings, source count and review
date. The topic landing pages use readable cards. The text and cited sources
remain specific to each guide; this release did not generate duplicate article
prose or unsourced factual diagrams.

Worker commit `db96f8b` sets cache release `expansion-2027-ab43daa` and binds
the new overlay `ODONTOUDEC_VISUAL_OVERLAY_AB43DAA`
(`7ed2f470b6e74dbe950f065bee8dd261`). It contains 219 changed public
HTML/CSS/SVG assets plus `_release.json`, including every file from the v14
overlay. The base namespace remains `e2010874a1034abf84372bfd93fe1626`;
the separate survey-options file was not uploaded again. All 219 hashes and
the exact 220-key set were verified before activation.

Worker version 15 (`32a1b419-06ea-434f-a465-bcecc2e6a868`) retained all
seven production secrets. Deployment `bf4217e4-2d99-49d8-91d6-48b869b6a24f`
routes 100% of traffic to v15. Health reports `ok`, 340 assets and seven
secrets. All 220 sitemap pages matched source bytes, H1 and canonical. Live
Chromium checks at 390 and 1280 px found rendered SVG art, working table of
contents links, no horizontal overflow and no JavaScript page error.

Rollback: deploy v14 `37c9ab70-10d4-4d99-a488-d02f5c9a248b` at 100%. Its
overlay `ca734fb02bd540848282c28d7e0797b3` is intentionally retained.

## Guide navigation and photographs

Site commit `fbdebe0` groups 80 guides by topic, collapses the guide index
on mobile, adds step lists to eight guides and credits the two new Commons
photographs on Universidad and Cartagena.

Worker commit `0c3eb58` uses overlay `77e44e960bac42a2adcc2f3078d3b15d`.
All 221 asset hashes matched before activation. Deployment
`a7af511a-1ee5-428b-890e-b9acfeb99423` directs 100% of traffic to v16
(`76b13de0-4766-4ae4-aaee-ed1a6d0f052c`). Production health reports 342
assets. All 220 sitemap routes and both photos matched the published files.
For rollback, deploy v15 `32a1b419-06ea-434f-a465-bcecc2e6a868` at 100%.
