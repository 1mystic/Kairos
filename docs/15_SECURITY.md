# 15 · Security and bot protection

What protects the live site, and the console steps only the owner can do. Everything here is free on the Spark plan.

## in the code
| layer | what it does | where |
|---|---|---|
| Firestore rules | default deny, owner-only data, field and size limits, day-bounded counters, community uploads closed | `firebase/firestore.rules`, tests in `firebase/rules-tests` |
| Content Security Policy (enforced) | only our own scripts, Google sign-in and reCAPTCHA can run; no other site can frame Kairos | `firebase.json`, checked by `app/src/lib/csp.test.ts` |
| App Check | tells the real app from scripts using our public API key; off until a site key is set | `app/src/lib/appCheck.ts` |
| Dependencies | `pnpm audit` is clean; version floors in `pnpm-workspace.yaml`; CI fails on a high advisory in a shipped package | `.github/workflows/ci.yml` |
| Crawlers | `robots.txt` keeps polite bots away from heavy data; it does not stop hostile ones | `app/public/robots.txt` |

## deploying
Deploys run from the owner's computer with their own Firebase login (`firebase login`). No deploy key exists in GitHub, so the public repo holds nothing that can publish the site. Order matters, rules first: `pnpm test:rules`, `pnpm deploy:rules`, `pnpm deploy:hosting`.

`VERIFY`: the `CI` workflow failed at startup until 9 November 2026 and has not run since. Check GitHub, Settings, Actions, General.

## owner checklist, in this order
1. **App Check key.** Create a reCAPTCHA v3 key for `kairos-76a0d.web.app` and `kairos-76a0d.firebaseapp.com`. In Firebase console, App Check, Apps, register the web app with the **secret** key. Put the **site** key (public) in `app/.env.production.local` as `VITE_RECAPTCHA_SITE_KEY=...`.
2. **Deploy** as above, then test Google sign-in, email sign-in and one mock on the live site.
3. **Enforce App Check** only after its metrics show nearly all requests verified for a few days: App Check, APIs, Cloud Firestore, Enforce; then Authentication if offered. Enforcing earlier locks out students whose browser still runs an older cached version.
4. **Restrict the API key.** Google Cloud console, Credentials, browser key: website restriction to the two domains above plus `localhost`; API restriction to Identity Toolkit, Token Service, Cloud Firestore, Firebase Installations and Firebase App Check.
5. **Authentication settings:** turn on email enumeration protection and a password policy; keep authorised domains to the two above plus `localhost`.
6. **GitHub, Settings, Advanced Security:** turn on secret scanning, push protection and Dependabot security updates.

## known limits
- Spark has hard daily quotas (Firestore reads and writes, hosting transfer). When one runs out, that part of the site stops until the reset; there is no surprise bill. Hosting files are public, so App Check cannot stop someone downloading the question bank repeatedly. The fix for that is a free CDN such as Cloudflare in front, which needs a custom domain.
- Rules cannot rate-limit a signed-in account that sends valid writes. App Check is the main defence.
- App Check makes abuse expensive, not impossible.
- Practice shards include answers by design. Mock keys stay out of the client.
