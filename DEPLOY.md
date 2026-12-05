# Deploying Focus Guild

End-to-end guide for getting Focus Guild on the internet using:
- **Server** → Railway (free tier)
- **Client** → Vercel (free tier)
- **Database** → Neon (already set up)
- **Auth** → Clerk (optional; without it the server runs in dev-mode auth, which must never face the public)
- **AI** → each member's own key under Advanced → Your AI; `ANTHROPIC_API_KEY` is an optional fallback

Total time: ~20 minutes if all accounts are created.

---

## 0. Prerequisites

- A GitHub repo containing this code (push the `main` branch).
- Accounts (all free):
  - [Railway](https://railway.app) — connect with GitHub.
  - [Vercel](https://vercel.com) — connect with GitHub.
  - [Clerk](https://clerk.com) — only if you want real sign-in (skip for now to ship faster).
  - [Anthropic](https://console.anthropic.com) — only if you want the AI Decomposer.
- Your existing Neon `DATABASE_URL` (already in `server/.env`).

---

## 1. Server → Railway

1. Railway dashboard → **New Project** → **Deploy from GitHub repo** → pick this repo.
2. After the initial import, click **Settings** → **Root Directory** → set to `server`.
3. Click **Variables** and add:

   | Variable             | Value                                                                                          |
   | -------------------- | ---------------------------------------------------------------------------------------------- |
   | `DATABASE_URL`       | (copy from your local `server/.env`)                                                           |
   | `CLIENT_URL`         | Leave empty for now — you'll fill it in after the Vercel deploy in step 2.                     |
   | `CLERK_SECRET_KEY`   | *(optional)* from Clerk dashboard → API Keys → "Secret keys". Leave empty to use dev-mode auth. |
   | `ANTHROPIC_API_KEY`  | *(optional)* from console.anthropic.com. The AI features run on whatever each person connects under Advanced → Your AI; this is the fallback for people who connect nothing. |
   | `AI_KEYS_SECRET`     | *(recommended)* any long random string. Seals the API keys people save under Your AI. Without it `CLERK_SECRET_KEY` is used, and saved keys must be pasted again if that ever changes. See sections 4 and 5. |
   | `APPLE_TEAM_ID`, `APP_LINK_RETURN` | *(optional, later)* switch the iPhone app's sign-in hand-off to a Universal Link. Leave both unset until the steps in `docs/UNIVERSAL_LINKS.md` say otherwise; unset, nothing changes. |

   `PORT` is set by Railway automatically — do **not** set it yourself.

4. Railway auto-deploys. Wait for the build to finish (~2 minutes).
5. **Settings → Networking → Generate Domain**. You'll get something like `focus-guild-api-production.up.railway.app`.
6. Hit `https://YOUR-RAILWAY-URL/health` in your browser — should return `{ "status": "ok" }`. ✅

The build command is `npm ci && npm run build` (runs `prisma generate && tsc`).
The start command is `npm run start` (runs `prisma migrate deploy && node dist/src/index.js`),
so the Neon schema is brought to head every deploy.

---

## 2. Client → Vercel

1. Vercel dashboard → **Add New** → **Project** → import the same GitHub repo.
2. **Configure Project**:
   - **Root Directory**: `client`
   - **Framework Preset**: should auto-detect as Vite — leave it.
   - **Build Command**: `npm run build` (default)
   - **Output Directory**: `dist` (default)
3. **Environment Variables** — add:

   | Variable                      | Value                                                                           |
   | ----------------------------- | ------------------------------------------------------------------------------- |
   | `VITE_API_URL`                | `https://YOUR-RAILWAY-URL` (no trailing slash)                                  |
   | `VITE_CLERK_PUBLISHABLE_KEY`  | *(optional)* from Clerk → API Keys → "Publishable keys". Leave empty for now.   |

4. Click **Deploy**. Wait ~1 minute.
5. You'll get a URL like `focus-guild.vercel.app`. **Copy this URL.**

---

## 3. Wire the two together

Back in **Railway → Variables**:

- Set `CLIENT_URL` = `https://focus-guild.vercel.app` (your Vercel URL — no trailing slash).
- If you have a custom domain on Vercel too, comma-separate:
  `CLIENT_URL=https://focus-guild.vercel.app,https://focusguild.app`

Save → Railway redeploys (~30s).

Open your Vercel URL. The app should load, fetch your existing dev data, and Just Work. 🎉

---

## 4. Sign-in with Clerk

The client already uses Clerk (`@clerk/clerk-react`) and sends a Bearer token on every request; nothing needs wiring by hand. The server verifies those tokens whenever `CLERK_SECRET_KEY` is set. Without it the server accepts `X-Dev-Clerk-Id` instead, which lets anyone act as anyone: only for local work.

1. Clerk dashboard → your application → API Keys.
2. Publishable key (`pk_test_…` or `pk_live_…`) → Vercel as `VITE_CLERK_PUBLISHABLE_KEY`.
3. Secret key (`sk_test_…` or `sk_live_…`) → Railway as `CLERK_SECRET_KEY`.
4. Redeploy both. The client reads its key at build time, so Vercel must rebuild.

### Moving sign-in from a Clerk development instance to production

The live site started on a Clerk development instance (`pk_test_…`, shows "Development mode"). A production instance is a different Clerk instance with different keys and different user ids. Do these in order; the first two are the ones that lose data if skipped.

1. **Before changing any key: set `AI_KEYS_SECRET` in Railway to the exact current `CLERK_SECRET_KEY` value.** Saved AI keys are sealed under `CLERK_SECRET_KEY` while `AI_KEYS_SECRET` is unset. Switch the Clerk key first and every saved key becomes unreadable ("The saved key for … can no longer be read"); members must paste them again. Setting `AI_KEYS_SECRET` to the same value first changes nothing for now and keeps the seals readable afterwards.
2. **Existing members need remapping.** Each member is stored by their Clerk user id (`users.clerkId`). A production instance issues new ids, so without remapping every member, you included, signs in to a brand-new empty account and the old one is orphaned. Plan it before the switch: import the members into the production instance (Clerk's user import or API), then in one SQL update per member set `users."clerkId"` from the old id to the new id, matching by email. Take a Neon backup or branch first. Do the update when the keys are switched, not before: after it, the old instance can no longer sign in.
3. Add the production domain in Clerk (DNS records it asks for), its allowed origins and redirect URLs (the website and `/app-link`), and your own Google and Apple sign-in credentials (the development instance uses Clerk's shared ones).
4. Add the new domain to `CLIENT_URL` in Railway (comma-separated, keep the old one until the switch is done).
5. Switch `VITE_CLERK_PUBLISHABLE_KEY` on Vercel and `CLERK_SECRET_KEY` on Railway together, redeploy, and sign in as yourself: your quests should all be there. The iPhone app signs in through the website once, then keeps its own device token.

---

## 5. Environment variables

Every variable the code reads. "Required" means the server or site does not work properly without it.

**Railway (server)**

| Variable | Required | What it does |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Postgres connection string (Neon). The server stops at start without it. |
| `CLIENT_URL` | Yes in production | Comma-separated website origins allowed to call the API (CORS). Exact origin, https, no trailing slash. Falls back to `http://localhost:5173`. |
| `PORT` | No | Set by Railway. Do not set it. |
| `CLERK_SECRET_KEY` | Yes for real sign-in | Verifies Clerk tokens. When set, the dev sign-in header is refused. Also the fallback sealing secret for saved AI keys. |
| `AI_KEYS_SECRET` | Recommended | Seals the AI keys members save under Advanced → Your AI (16+ characters). Falls back to `CLERK_SECRET_KEY`, then `DATABASE_URL`. Changing it makes saved keys unreadable. With none set, the Your AI page says keys cannot be kept. |
| `ANTHROPIC_API_KEY` | No | The server's own Claude key, used for AI features (Break down, Ask, manifests) only for members who have not connected their own AI. |
| `APPLE_TEAM_ID` | No | 10-character Apple team id. Serves `/.well-known/apple-app-site-association`; without it that answers 404. |
| `IOS_BUNDLE_ID` | No | The iPhone app's bundle id for the same file. Defaults to `com.focusguild.app`. |
| `APP_LINK_RETURN` | No | Exactly `universal` hands iPhone sign-in back through a Universal Link (needs `APPLE_TEAM_ID`). Anything else keeps `focusguild://`. See `docs/UNIVERSAL_LINKS.md`. |
| `RAILWAY_GIT_COMMIT_SHA` | Automatic | Set by Railway; shown by `/health` as `commit`. |
| `NODE_ENV` | Automatic | `production` on Railway. Turns off the background calendar timer when `test`. |

**Vercel (client, read at build time)**

| Variable | Required | What it does |
| --- | --- | --- |
| `VITE_API_URL` | Yes | The Railway address, no trailing slash. |
| `VITE_CLERK_PUBLISHABLE_KEY` | Yes for real sign-in | Clerk publishable key. |
| `VITE_WEB_URL` | No | The website's own address, set only in the iPhone app builds (`client/.env.ios`): the app opens `<this>/app-link` to sign in. |
| `VITE_DEMO` | No | Turns on the sample-data demo build. Leave unset. |

**The Claude connector (`mcp/`, on your own computer)**

| Variable | Required | What it does |
| --- | --- | --- |
| `FOCUS_GUILD_URL` | Yes | The API address (Railway, or `http://127.0.0.1:3000`). |
| `FOCUS_GUILD_TOKEN` | Yes | The personal token from Settings → Advanced → Connections → Inbox. |

---

## 6. AI features

Each member connects their own AI under **Settings → Advanced → Your AI** (Claude, ChatGPT, Gemini or another). Their key is sealed with `AI_KEYS_SECRET` (see section 5) and never sent back to the browser. If the server has no sealing secret, that page says so before a key is pasted.

`ANTHROPIC_API_KEY` is optional: it makes the Guild's AI features work for members who connect nothing. Without it, those members see a plain "connect an AI" message (Ask points at the Bundle tab instead). The built-in model is `AI_MODEL` in `server/src/lib/ai.ts`. "Ask" now lives under Advanced → Records → Ask.

---

## 7. What a deploy does, and how to check it worked

**What happens.** Every push to `main` makes both hosts build the same commit:

- **Vercel** builds `client/` (`npm run build`) and publishes it. Deploys for `ios-app`, `ci-shots` and `ci-signin` are switched off in `client/vercel.json`.
- **Railway** builds `server/` (`npm ci && npm run build`, which runs `prisma generate && tsc`), then starts it with `npm run start`, which runs `prisma migrate deploy` and then the server. So **migrations run at start, on every deploy**, against the live database. A failing migration stops the server from starting; Railway keeps serving the previous deployment until the new one answers `/health`.
- When the server starts it also reads every stale calendar once, a few seconds later, then every 15 minutes.

**Check it worked.**

1. `GET https://YOUR-RAILWAY-URL/health` answers `{ "status": "ok", "commit": "<7 chars>" }`. Compare with `git rev-parse --short main`. `commit: null` means it is not a Railway build.
2. Client: fetch the Vercel page, find the `assets/index-*.js` name and search that bundle for a string new in the release. Open the site and hard-reload once; an open tab from before the deploy can fail on its next page until reloaded.
3. If a migration shipped: the new rows in `_prisma_migrations` (Neon console or HTTP driver) confirm it.
4. Sign in and open Today, Quests and Route.

**Schema changes.** Write migrations as plain SQL, additive and safe to run twice (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, `DO $$ … EXCEPTION WHEN duplicate_object …`), no table rewrites on big tables. `prisma migrate dev` cannot reach Neon from the Windows dev machine: write the SQL by hand under `server/prisma/migrations/<timestamp>_<name>/`, run `npx prisma generate` locally and let the deploy apply it. A local server that shares the live database errors after a schema change until the deploy has applied the migration; give local its own Neon branch.

**What is live with no setup:** the PWA (`client/public/manifest.webmanifest`, `sw.js`); the token-authed `POST /inbox` (personal token, `fgpat_…`) and `GET /calendar/<token>.ics` (the plan feed's own token, `fgcal_…`, read-only), both skipped by sign-in; and the 15-minute calendar sync.

**Old plan feed links.** Plan feed links made before 19 November 2026 carried the personal token and stopped working when the feed got its own token (every fetch of one is a plain 404). A calendar still asking with one shows a notice in Connections. Fix: make a new link under Settings → Advanced → Connections → Plan feed, subscribe the calendar to it, remove the old Focus Guild calendar, then make a new personal token for the inbox and Claude connector.

---

## Troubleshooting

| Symptom                                                          | Cause / fix                                                                 |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Client loads but every request errors with CORS                  | Check `CLIENT_URL` in Railway matches your Vercel URL **exactly** (https + no trailing slash). |
| Railway build fails with "Prisma client not generated"           | Confirm `package.json` has `"postinstall": "prisma generate"` (it does).    |
| `prisma migrate deploy` fails on first deploy                    | Verify `DATABASE_URL` in Railway matches your Neon connection string.       |
| Schedule endpoints all 401 in prod                               | You set `CLERK_SECRET_KEY` but no Clerk Bearer token is being sent. Check that `VITE_CLERK_PUBLISHABLE_KEY` is set on Vercel and the client was rebuilt (step 4); never clear `CLERK_SECRET_KEY` on a public site, because that turns on the open dev sign-in. |
| Neon DB sleeps and first request after idle takes ~5 seconds      | Normal — Neon serverless cold-start. Hit `/health` from a cron to keep warm. |
| `/health` still names the old commit long after a push that carried a migration | The new server did not start. Read the Railway deploy log. `P3009` means a migration was cut off part-way and is recorded as failed: mark it rolled back (`npx prisma migrate resolve --rolled-back <name>` from a machine that reaches the database, or the same in `_prisma_migrations` from the Neon console) and redeploy. Migrations here are written to be safe to run twice. Until the server is up, the new client talks to the old API: a hard reload does not help, the redeploy does. |
