# Deploying Evangadi Forum to cPanel

This guide puts the forum online on a cPanel (shared hosting) account, then optionally
automates future deploys with Jenkins.

At the end you will have:

| Address | What runs there |
|---|---|
| `https://yourdomain.com` | the React website (files in `public_html`) |
| `https://api.yourdomain.com` | the Express backend ("Setup Node.js App") |

Replace `yourdomain.com` and `cpaneluser` with your real domain and cPanel username everywhere.

Do the parts **in order**. Each one ends with a ✅ check. Don't continue until the check passes.

---

## Part 0: What you need first

In cPanel, use the search box to confirm these exist:

| Feature | Why |
|---|---|
| **Setup Node.js App** with Node **20 or 22** | runs the backend. **Without it the backend cannot run on this plan.** Ask the host to enable it. |
| **MySQL Databases** + **phpMyAdmin** | the database |
| **SSL/TLS Status** (AutoSSL) | HTTPS (Telegram requires it) |
| **Terminal** or **SSH Access** | only needed for Jenkins (Part 6) |

You also need, sent to you **privately** (never through Git or a group chat):

- the AI keys: `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `GEMINI_API_KEY`
- nothing else: you create the bot, passwords and secrets yourself below

---

## Part 1: Create a production Telegram bot

Production needs its **own** bot. If the server and someone's laptop use the same bot token,
Telegram returns `Conflict: terminated by other getUpdates request` and linking breaks.

1. In Telegram, open **@BotFather** → `/newbot` → choose a name and a username ending in `bot`.
2. Save the **token** and the **username**. You need them in Part 3.

✅ Check: `https://api.telegram.org/bot<TOKEN>/getMe` returns `"ok":true`.

---

## Part 2: Domain, HTTPS and database

### 2.1 API subdomain
cPanel → **Domains** → **Create A New Domain** → `api.yourdomain.com`
(uncheck "Share document root").

### 2.2 HTTPS
cPanel → **SSL/TLS Status** → select `yourdomain.com` **and** `api.yourdomain.com` → **Run AutoSSL**.

✅ Check: both show a valid certificate.

### 2.3 Database
1. cPanel → **MySQL Databases**
   - Create a database, e.g. `evangadi` (cPanel adds a prefix: `cpaneluser_evangadi`).
   - Create a user, e.g. `evangadi`, with a strong password.
   - **Add User To Database** → tick **ALL PRIVILEGES**.
2. cPanel → **phpMyAdmin** → select the new database → **Import** → choose `backend/db/schema.sql` → **Go**.

> ⚠️ `schema.sql` starts with `DROP TABLE`. Only import it into a **new, empty** database.
> Never import it into a database that already has real data.

✅ Check: phpMyAdmin lists `users`, `questions`, `answers`, `question_vectors`, `documents`,
`password_reset_tokens`, `telegram_link_codes`, ...

---

## Part 3: Backend (Express)

### 3.1 Create the Node.js app
cPanel → **Setup Node.js App** → **Create Application**:

| Field | Value |
|---|---|
| Node.js version | **22** (or 20) |
| Application mode | **Production** |
| Application root | `evangadi-api` |
| Application URL | `api.yourdomain.com` (leave the path empty) |
| Application startup file | **`server.cjs`** |

Click **Create**. At the top, cPanel shows a command like:

```
source /home/cpaneluser/nodevenv/evangadi-api/22/bin/activate && cd /home/cpaneluser/evangadi-api
```

📝 Copy it. Jenkins needs the `.../bin/activate` path (Part 6).

> Why `server.cjs`? cPanel starts apps with `require()`, but this backend is an ES module.
> `server.cjs` is a tiny bridge that loads `index.js` with `import()`.

### 3.2 Upload the code
1. On your computer, zip the **`backend` folder** but **leave out `node_modules` and `.env`**.
2. cPanel → **File Manager** → open `evangadi-api/` → **Upload** the zip → **Extract**.
   `index.js`, `server.cjs`, `package.json` and `src/` must be **directly inside** `evangadi-api/`
   (not inside `evangadi-api/backend/`).

### 3.3 Create the production `.env`
File Manager → `evangadi-api/` → **+ File** → `.env` → **Edit**:

```
PORT=3777
NODE_ENV=production

DB_HOST=localhost
DB_PORT=3306
DB_USER=cpaneluser_evangadi
DB_PASSWORD=the-database-password
DB_NAME=cpaneluser_evangadi

JWT_SECRET=a-long-random-string-at-least-32-characters
JWT_EXPIRES_IN=1d

FRONTEND_URL=https://yourdomain.com

TELEGRAM_BOT_TOKEN=token-from-part-1
TELEGRAM_BOT_USERNAME=username_from_part_1_bot
TELEGRAM_MODE=webhook
TELEGRAM_WEBHOOK_SECRET=random-letters-and-numbers-only

AI_PROVIDER=codex
AI_BASE_URL=...
AI_API_KEY=...
AI_MODEL=...
GEMINI_API_KEY=...

SMTP_HOST=mail.yourdomain.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_FROM=Evangadi Forum <no-reply@yourdomain.com>
SMTP_USER=no-reply@yourdomain.com
SMTP_PASSWORD=the-email-account-password
```

Tips:
- **SMTP**: create an email account in cPanel → **Email Accounts** (e.g. `no-reply@yourdomain.com`).
  Its **Connect Devices** page shows the exact SMTP host and port.
- `TELEGRAM_MODE=webhook` is required on cPanel: shared hosting stops background loops,
  so Telegram calls the server instead of the server polling Telegram.
- Never commit this file.

### 3.4 Install and start
**Setup Node.js App** → your app → **Run NPM Install** → **Restart**.

✅ Check: `https://api.yourdomain.com/health` shows `{"status":"ok",...}`.

If not, open `evangadi-api/stderr.log` in File Manager: it shows the server's errors
(wrong DB password, missing package, ...).

---

## Part 4: Frontend (React)

1. On your computer, in the `frontend` folder (PowerShell):
   ```powershell
   npm ci
   $env:VITE_API_BASE_URL="https://api.yourdomain.com"; npm run build
   ```
   (macOS/Linux: `VITE_API_BASE_URL=https://api.yourdomain.com npm run build`)
2. File Manager → **Settings** → tick **Show Hidden Files**.
3. Open `public_html/`. Delete the host's default `index.html` if there is one.
   **Do not delete** `.well-known` or `cgi-bin`.
4. Zip the **contents** of `frontend/dist/` (`index.html`, `assets/`, `.htaccess`, ...),
   upload the zip into `public_html/` and **Extract**.

> `.htaccess` (from `frontend/public/`) sends every page to `index.html`,
> so refreshing `/dashboard` doesn't give a 404.

✅ Check:
- `https://yourdomain.com` opens the forum
- you can register and log in
- refreshing `https://yourdomain.com/dashboard` still works

---

## Part 5: Turn on Telegram (one time)

Open this in a browser (one line, with your values):

```
https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://api.yourdomain.com/api/telegram/webhook&secret_token=<TELEGRAM_WEBHOOK_SECRET>&allowed_updates=["message"]
```

✅ Reply: `{"ok":true,"result":true,"description":"Webhook was set"}`

Check its health any time:

```
https://api.telegram.org/bot<TOKEN>/getWebhookInfo
```

`"pending_update_count": 0` and no `last_error_message` means it works.

✅ Full test:
1. Log in → sidebar → **Connect Telegram** → **START** in Telegram → the bot replies "✅ Connected!"
2. From **another account**, post a question → your phone gets "❓ New question ..."
3. From another account, answer one of your questions → your phone gets "💬 ... answered your question"

Common problems:

| Symptom | Fix |
|---|---|
| `getWebhookInfo` shows `401 Unauthorized` | `secret_token` in the URL ≠ `TELEGRAM_WEBHOOK_SECRET` in `.env` (restart the app after changing `.env`) |
| `SSL error` | AutoSSL hasn't finished for `api.yourdomain.com` |
| bot says the link is invalid | the link is older than 15 minutes: click **Connect Telegram** again |

---

## Part 6 (optional): Automatic deploys with Jenkins

Jenkins can't run on cPanel. It runs elsewhere (here: Docker on a laptop), runs the tests,
builds the frontend and uploads everything to cPanel over SSH. The pipeline is in `Jenkinsfile`.

### 6.1 SSH key for cPanel
cPanel → **SSH Access** → **Manage SSH Keys** → **Generate a New Key** (no passphrase)
→ **Manage** → **Authorize** → download the **private** key.
📝 Note the SSH **port** (often `22`, sometimes `2222` or `21098`).

### 6.2 Run Jenkins in Docker
Create a folder (e.g. `C:\jenkins`) with this `Dockerfile`:

```dockerfile
FROM jenkins/jenkins:lts-jdk21
USER root
RUN apt-get update && apt-get install -y curl rsync openssh-client \
 && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
 && apt-get install -y nodejs && rm -rf /var/lib/apt/lists/*
USER jenkins
```

```powershell
docker build -t evangadi-jenkins .
docker run -d --name jenkins -p 8081:8080 -v jenkins_home:/var/jenkins_home --restart unless-stopped evangadi-jenkins
docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

Open `http://localhost:8081` → paste the password → **Install suggested plugins** → create an admin.
Then **Manage Jenkins → Plugins** → install **SSH Agent**.

### 6.3 Credentials
**Manage Jenkins → Credentials → Global → Add Credentials**:

| Kind | ID | Value |
|---|---|---|
| SSH Username with private key | `cpanel-ssh` | username = cPanel username, key = the private key from 6.1 |
| Username with password | `github-creds` | GitHub username + Personal Access Token (only if the repo is private) |

### 6.4 Edit `Jenkinsfile`
Change every value marked `CHANGE ME` (domain, cPanel username, SSH port, `NODE_VENV` path from Part 3.1),
then commit and push.

### 6.5 Create the job
**New Item** → `evangadi-forum` → **Pipeline** → **Pipeline script from SCM** → Git →
repository URL (+ `github-creds` if private) → branch `*/master` → Script Path `Jenkinsfile` → **Save** → **Build Now**.

✅ Check: every stage is green, or yellow for the lint stage (see below). After that, Jenkins checks GitHub every 5 minutes and redeploys on every push to `master`.

### 6.6 What the pipeline does

| Stage | What it does | If it fails |
|---|---|---|
| Backend: install & test | `npm ci`, `npm test` | build stops, nothing deployed |
| Frontend: install, test & build | `npm ci`, `npm test`, `npm run build` | build stops, nothing deployed |
| Frontend: lint (report only) | `npm run lint` | build turns **yellow (UNSTABLE)**, deploy still happens |
| Deploy to cPanel | rsync site + API, `npm install`, restart | build fails |
| Health check | calls `https://api.yourdomain.com/health` (6 tries, 10 s apart) | build fails: read `stderr.log` |

- Only the `master` branch is deployed (`DEPLOY_BRANCH` in `Jenkinsfile`). To test other branches,
  set the job's branch to `**`: they get tested, never deployed.
- Lint is report-only because the frontend still has lint errors. Once `npm run lint` is clean,
  make it blocking (the comment in that stage says how).
- What the pipeline never overwrites on the server: `.env`, `uploads/` (users' PDFs), `node_modules/`, `.well-known/`.

### 6.7 Database changes are NOT automatic
Jenkins deploys code, not database changes. When a feature adds a file in `backend/db/migrations/`
(for example `002_stuck_detector.sql`), run it **once** on the production database
**before** pushing that code: cPanel → **phpMyAdmin** → your database → **SQL** → paste → **Go**.
Never import `schema.sql` on production: it starts with `DROP TABLE`.

---

## Local development is unchanged

- Backend: `npm run dev` (`TELEGRAM_MODE` empty → the bot uses polling)
- Use a **different** bot token locally than in production
- `server.cjs`, the webhook route and `.htaccess` only matter on cPanel
