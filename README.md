# Fynloq — free AI personal finance app (React + Express + MySQL)

A neumorphic, light-blue personal finance app. **Everything is free** for users and designed so it costs **you ₹0** to run: free hosting, free database, free email, free AI tiers with hard caps so you can never be billed.

```
fynloq/
├─ frontend/   React + Vite + Tailwind + Recharts + Lucide
├─ backend/    Express API: auth, 2FA, email verify/reset, transactions, budgets, dashboard, AI, CSV, admin  (+ tests)
├─ api/        Vercel serverless entry (wraps the Express app)
├─ database/   schema.sql
├─ .github/    CI that runs every test against a real MySQL (free)
└─ vercel.json rewrites + security headers
```

> **Read this first — what is and isn't verified.** Every backend and frontend file passes a syntax check, and both import graphs resolve. The pure-logic tests pass (money math, dates, CSV-injection guard, **TOTP against the official RFC 6238 vectors**, 2FA-secret encryption, backup codes, fair AI-pool rules). I could **not** run `npm install`, MySQL, a browser, the email service or the AI providers while building this (no network in my workspace). So the database/end-to-end tests and the screens have **never been run**. Your first `npm install && npm test`, plus a click-through (Section 1, step 9), is mandatory before real users. The GitHub CI in Section 1 does the database tests for you automatically.

---

## 1. Run it on your computer (step by step)

You need: **Node.js 20 or newer** ([nodejs.org](https://nodejs.org), pick "LTS"), **MySQL 8** ([dev.mysql.com/downloads/installer](https://dev.mysql.com/downloads/installer/) — remember the root password you choose), and a terminal. No other accounts are needed to run locally.

**Step 1 — open a terminal in the project folder** (the folder that contains `package.json`). Windows: open the folder, click the address bar, type `cmd`, Enter.

**Step 2 — install everything** (one command, installs frontend + backend):
```bash
npm install
```
This also creates `package-lock.json`. Keep it (it pins exact versions).

**Step 3 — create the database.** Open "MySQL Command Line Client" (or any MySQL tool), log in, run:
```sql
CREATE DATABASE fynloq CHARACTER SET utf8mb4;
```

**Step 4 — create your settings file.**
```bash
# Mac/Linux
cp backend/.env.example backend/.env
# Windows
copy backend\.env.example backend\.env
```
Open `backend/.env` and set:
- `DB_PASSWORD=` your MySQL root password
- `JWT_SECRET=` a long random value. Generate one with:
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```
Leave the `MAIL_*` and `AI_*` lines empty for now.

**Step 5 — create the tables:**
```bash
npm run migrate
```
You should see `Schema applied`.

**Step 6 — start the app (API on port 4000 + website on port 5173):**
```bash
npm run dev
```

**Step 7 — open the website:** go to **http://localhost:5173**

**Step 8 — create your account.** Click "Create free account". Because no email service is set up locally, the confirmation link is **printed in the terminal** where `npm run dev` is running (look for `[mail:dev]`). Copy that link into your browser to confirm your email. (Same for "Forgot password".)

**Step 9 — click through everything** (this is your acceptance test): add income and expenses, edit/delete one, create a budget and push it past 80% and 100%, open Analytics, try the CSV export then re-import it (duplicates are flagged), turn on two-factor login in Settings, log out and back in with a code, change your password.

**See it on your phone (same Wi-Fi as your computer):**
1. Find your computer's local address (Windows: `ipconfig` → "IPv4 Address", e.g. `192.168.1.5`).
2. In `backend/.env` set `CLIENT_ORIGIN=http://192.168.1.5:5173` (your address). The API only accepts the exact address in the browser, otherwise saves fail with 403.
3. Restart, but expose the website: `npm run dev -w backend` in one terminal and `npm run dev -w frontend -- --host` in another.
4. Open `http://192.168.1.5:5173` on your phone. If Windows asks, allow Node.js on private networks.
5. Set `CLIENT_ORIGIN` back to `http://localhost:5173` for normal laptop use. Once hosted on Vercel, just open your `https://…vercel.app` link on the phone.

**Turn on the AI locally (optional):** get a free key at [console.groq.com](https://console.groq.com) → put it in `backend/.env` as `AI_API_KEY=...`, restart `npm run dev`. Optional second key from [aistudio.google.com](https://aistudio.google.com) as `AI2_API_KEY=...` (automatic fallback). Without a key the assistant honestly says it isn't configured; it never fakes answers.

### Make yourself the admin
The admin panel can **only** be unlocked from the database, never from the website:
1. Register your own account in the app and confirm the email.
2. Run: `npm run make-admin -- you@example.com`
3. In **Settings → Two-factor login → Set up** (admins must have it), scan the QR with an authenticator app, enter the code, save the backup codes.
4. Log out, log in with your code. An **Admin** item appears in the sidebar.

To remove admin rights: `npm run make-admin -- you@example.com --revoke`.

### Tests
```bash
npm test                      # unit + security tests (no database needed; DB tests are skipped)
# Full end-to-end incl. user isolation, lockout, 2FA, reset, admin lock-down, CSV (needs an EMPTY test database):
#   CREATE DATABASE fynloq_test;   then in backend/.env use DB_NAME=fynloq_test, run npm run migrate, then:
RUN_DB_TESTS=1 npm test       # Windows PowerShell: $env:RUN_DB_TESTS="1"; npm test
```
**Easiest:** push to GitHub — `.github/workflows/ci.yml` starts a MySQL, migrates, runs *all* tests and the frontend build for free on every push (check the repo's **Actions** tab).

---

## 2. Staying at ₹0 (no way to get billed)

| Part | Free service | What keeps it free |
|---|---|---|
| Website + API | **Vercel Hobby** | Free plan, no card needed. It is for non-commercial use — fine for a free app; if you ever add ads or payments, upgrade or move (check Vercel's current terms). Hobby has fixed limits (verify in their docs whether it pauses or bills when exceeded). |
| Database | **TiDB Cloud Starter** (MySQL-compatible) | Don't add a payment method; keep the monthly spend limit at 0. |
| Email | **Brevo** (free daily emails; verify one sender address, no domain needed) or **Resend** (free tier; sends only to your own address until you verify a domain) | Daily send cap; the app also caps sign-ups (`SIGNUP_DAILY_GLOBAL`). |
| AI | **Groq** (primary) + **Google Gemini** (automatic fallback) | Free tiers, no card. The app holds a **shared pool** (`AI_POOL_DAILY=100` messages/day) below the provider's free quota. |
| Domain | `yourapp.vercel.app` | A custom domain costs money; skip it. |

**The AI pool (fair sharing).** Every user always gets `AI_BASE_PER_USER` (3) messages a day; up to `AI_MAX_PER_USER` (10) if there's spare capacity — extras only while the whole app has used under 60% of the pool, so heavy users can never starve others and unused capacity isn't wasted. A global limit of 3 messages/minute keeps you under the providers' per-minute token limits. When Groq returns an error (rate limit/outage) the app automatically tries Gemini. When the pool is empty the assistant says so; the rest of the app keeps working. Groq's published free limits for its chat models were about 1,000 requests and 200,000 tokens per day when I checked, and the app sends ~1,500 tokens per message, which is why the default pool is 100. **Check your own limits in each provider's console and lower `AI_POOL_DAILY` if they are smaller** (Gemini's free limits are not published on its docs page and change often).

Free tiers change. Re-check limits and terms every few months.

---

## 3. Host it for free (GitHub → TiDB → Vercel)

### 3.1 Get your free keys
1. **TiDB Cloud** (tidbcloud.com): sign up → create a **Starter** cluster → **Connect** → note host, port (4000), user, password → create a database named `fynloq` (run `CREATE DATABASE fynloq;` in their SQL editor).
2. **Brevo** (brevo.com): sign up → *Senders & IP* → add and verify your sender email → *SMTP & API* → create an **API key**. (`MAIL_PROVIDER=brevo`, `MAIL_FROM=<that sender email>`.)
3. **Groq** (console.groq.com) → API Keys → create. **Gemini** (aistudio.google.com) → Get API key. Don't attach billing to either.

### 3.2 Create the tables on TiDB (from your computer, once)
Do **not** reuse your local `.env`. Pass the cloud values on the command line:
```bash
cd backend
# Mac/Linux:
DB_HOST=<host> DB_PORT=4000 DB_USER=<user> DB_PASSWORD='<password>' DB_NAME=fynloq DB_SSL=true node scripts/migrate.js
# Windows PowerShell:  $env:DB_HOST="<host>"; $env:DB_PORT="4000"; $env:DB_USER="<user>"; $env:DB_PASSWORD="<password>"; $env:DB_NAME="fynloq"; $env:DB_SSL="true"; node scripts/migrate.js
```
(`JWT_SECRET` isn't needed for migrate.)

### 3.3 Push to GitHub
```bash
git init && git add . && git commit -m "Fynloq"
# create an empty PRIVATE repo on github.com, then:
git remote add origin https://github.com/<you>/fynloq.git && git push -u origin main
```
Check `git status` shows **no `.env`** (it's git-ignored). Open the repo's **Actions** tab and confirm CI is green.

### 3.4 Deploy on Vercel
1. vercel.com → sign up with GitHub → **Add New → Project** → import the repo. Keep **Root Directory = repo root** (`vercel.json` sets build and output).
2. **Settings → Environment Variables** (Production). Add:

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `CLIENT_ORIGIN` | your exact site URL, e.g. `https://fynloq.vercel.app` (no trailing slash) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | from TiDB |
| `DB_SSL` | `true` |
| `DB_POOL_SIZE` | `3` |
| `JWT_SECRET` | a **new** random 48-byte hex (not your local one) |
| `ENCRYPTION_KEY` | another random 48-byte hex (encrypts 2FA secrets; **don't lose it** or users must re-enroll 2FA) |
| `MAIL_PROVIDER`, `MAIL_API_KEY`, `MAIL_FROM` (+ `SMTP_USER`) | `smtp` with a Gmail App Password (best deliverability, see "Emails going to spam") or Brevo |
| `AI_API_KEY` | Groq key (defaults: Groq + `openai/gpt-oss-20b`) |
| `AI2_API_KEY` | Gemini key (defaults: Gemini + `gemini-2.5-flash`) — verify model names in each provider's docs |
| `AI_POOL_DAILY` | `100` (lower it if your provider limits are lower) |

3. Click **Deploy**. If the URL Vercel gives you differs from `CLIENT_ORIGIN`, fix the variable and **redeploy** (a mismatch makes writes fail with 403 — that's the CSRF protection working). Preview URLs will fail by design; test on the production URL.
4. Check `https://<your-site>/api/health` → `{"ok":true}`.
5. Register on the live site, click the emailed link, then make yourself admin against TiDB (same command-line variables as 3.2):
   ```bash
   cd backend
   DB_HOST=<host> DB_PORT=4000 DB_USER=<user> DB_PASSWORD='<password>' DB_NAME=fynloq DB_SSL=true node scripts/make-admin.js you@example.com
   ```
   Then enable 2FA in Settings and log in again (Section 1, "Make yourself the admin").
6. Fill in the placeholders in `frontend/src/pages/Legal.jsx` (your name, address, support and grievance emails, city), push, and let it redeploy.

---

## 4. Security — what's built in, and what's on you

| Threat | What Fynloq does |
|---|---|
| **API keys leaking** | All secrets (DB, JWT, email, AI) live only in server environment variables. The browser never receives them; AI and email calls happen on the backend. `.env` is git-ignored. The frontend has **no** secrets. |
| **Password theft** | bcrypt (cost 12); never stored or logged. 10+ chars with mixed case and a number. |
| **Brute-force login** | 10 tries/15 min per IP+email, 30/15 min per IP, **account lock 15 min after 5 failures** (also counts wrong 2FA codes). Same error for unknown email and wrong password, equal timing. |
| **Mass sign-ups / fake accounts** | 5/hour and 20/day per IP, plus a global daily cap (`SIGNUP_DAILY_GLOBAL`). **Email must be confirmed** before any data feature works. |
| **Session theft (XSS)** | Session token is in an **httpOnly, Secure, SameSite=Strict cookie**; strict CSP; React escapes output. |
| **CSRF** | SameSite=Strict + required `X-Requested-With` header + Origin check on every write. |
| **SQL injection** | All queries parameterized. |
| **Reading other users' data** | `user_id` comes only from the verified session. Every query has `user_id = ?`. Other users' records return 404. Covered by the integration tests. |
| **Account takeover** | Optional **authenticator-app 2FA** (RFC 6238, secrets AES-256-GCM encrypted, single-use codes, 8 one-time backup codes). Password reset links are one-time, expire in 30 min, are stored hashed, and a reset signs out every device. Password alone never creates a session when 2FA is on. |
| **Admin panel abuse** | `is_admin` can be set **only** in the database (`npm run make-admin`) — there is no API for it. Checked from the database on **every** request (cookies can't carry admin rights). Non-admins get **404**. Admins also need confirmed email + 2FA **and** a session that passed the 2FA code, can't act on themselves or other admins, and every action is audit-logged. The panel shows no transactions/budgets/chats. |
| **AI abuse / cost** | Free providers only (no card = no bill); shared daily pool + per-user cap + 3/min global limit; 1000-char input; capped output. Only aggregated numbers are sent (no password, token, email or transaction descriptions). The model has no ability to change data and is told to refuse prompt-injection. |
| **Stolen device / cookie** | "Log out everywhere" and password change/reset revoke all sessions instantly. |
| **Spreadsheet formula injection** | CSV export neutralizes cells starting with `= + - @`. |
| **Clickjacking / transport** | `frame-ancestors 'none'`, HSTS, nosniff, strict CSP (see `vercel.json`); Helmet on the API. |
| **Spoofed IP headers** | `X-Forwarded-For` is trusted only on Vercel (or with `TRUST_PROXY=true` behind your own proxy). |
| **Rate limits on serverless** | Counters live in the database, so they work across Vercel instances. |

**Still on you:** turn on 2FA for your GitHub, Vercel, TiDB, Brevo, Groq and Google accounts (they are the keys to the kingdom); run `npm audit` now and then (CI does it too); have a lawyer review the Terms/Privacy before you grow; back up your database export occasionally. **Not built:** shared/family accounts, bank sync, CAPTCHA (add Cloudflare Turnstile if bots appear), changing your email address, invoices (not needed while free).

**Token storage trade-off:** an httpOnly cookie can't be stolen by XSS but needs CSRF defences (included) and same-site hosting (that's why the API is served from the same domain via rewrites). `localStorage` tokens are simpler for cross-domain APIs but any XSS bug exposes them — avoided on purpose. `bcryptjs` (pure JS, same algorithm as `bcrypt`) is used so it installs reliably on serverless.

---

## 5. Troubleshooting
- **`npm install` errors** → use Node 20+ (`node -v`).
- **403 "Origin not allowed" / "Missing request header"** → `CLIENT_ORIGIN` doesn't exactly match the address in the browser (including `https://`, no trailing slash).
- **`/api/health` is 404 on Vercel** → project root must be the repo root; check the deployment's *Functions* tab lists `api/index.js`; redeploy after fixing. (If Vercel can't bundle the monorepo, the backend runs as a normal Node server on any host: `npm start -w backend`.)
- **`Invalid environment configuration`** → `JWT_SECRET` missing or shorter than 32 chars.
- **`ECONNREFUSED` / `ER_ACCESS_DENIED`** → wrong DB host/user/password; cloud databases need `DB_SSL=true`.
- **`ER_NO_SUCH_TABLE`** → run the migrate step against *that* database.
- **Emails land in spam** → see the section below, "Emails going to spam".
- **No verification email** → check spam; on the live site confirm `MAIL_*` are set, the Brevo sender is verified, and Vercel logs show `[mail]` errors. Locally the link prints in the terminal.
- **"Check your email" screen forever** → click "Resend email"; links last 24 h.
- **AI says "not configured"** → `AI_API_KEY` empty on the server; on Vercel redeploy after adding variables.
- **AI 502 "temporarily unavailable"** → wrong model name/base URL or provider limit; with `AI2_API_KEY` set it falls back automatically. Server logs show only the status code, never your data.
- **"Admin" item missing / `ADMIN_2FA_REQUIRED`** → run `make-admin`, enable 2FA in Settings, then log out and log in using your code.
- **Lost phone** → log in with a backup code. No backup codes left? As the operator, clear that user's 2FA in the database after verifying their identity: `UPDATE users SET totp_enabled=0, totp_secret_enc=NULL, backup_codes=NULL WHERE email='…';`
- **Login "locked"** → wait 15 minutes (5 wrong attempts).


---

## Emails going to spam (and the free fix)

**Why it happens:** Brevo/Resend send mail from *their* servers. If the "From" address is a `@gmail.com` one, Gmail sees mail claiming to be from Gmail that did not come from Google, so it fails the sender checks (SPF/DKIM/DMARC) and files it as spam. A brand-new sender with no history makes it worse.

**Free fix (about 3 minutes): send through Gmail itself.** Mail then leaves from Google's servers, passes every check, and arrives in the inbox.

1. Use a Google account that has **2-Step Verification** turned on.
2. Open https://myaccount.google.com/apppasswords, create an app password named "Fynloq" and copy the 16 characters.
3. In Vercel → Settings → Environment Variables set (keep real values only there, never in chat or GitHub):
   - `MAIL_PROVIDER` = `smtp`
   - `MAIL_API_KEY` = the 16-character app password
   - `MAIL_FROM` = your Gmail address
   - `SMTP_USER` = your Gmail address
   - `MAIL_FROM_NAME` = `Fynloq`
4. Redeploy. Register with a different email and check the inbox.

Gmail's free limit is about 500 emails a day, plenty for now. For a custom domain later, authenticate it (SPF + DKIM) at Brevo and use `brevo`.

## Where is the admin page?

Log in as your admin account (the one you ran `UPDATE users SET is_admin = 1 ...` on). You must have **2FA turned on** (Settings → Two-factor) and log in with a code. Then:
- Desktop: **Admin** appears at the bottom of the left sidebar.
- Mobile: the **shield icon** in the top bar.
- Or open `/app/admin` directly. Everyone else gets nothing there.

It shows sign-ups, a system check (database, email, AI keys), user search, disable / sign out / delete, **Mark verified** (for people whose email went missing) and an audit log.
