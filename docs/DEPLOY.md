# Taking twiqo live at twiqo.ca

This gets one server running the whole app over HTTPS on your domain. Read "Before real money" at the end first: the software is ready to run, but a few things are about law and accounts, not code.

**What was and was not tested.** The API was compiled and started in production mode against a database and answered `/ready`, `/robots.txt`, share pages and the listings API. The compose file was validated with `docker compose config`. The Docker images themselves and the Caddy certificate step have **not** been built or run (the environment this was written in has no Docker daemon). Expect to spend a little time on first-deploy surprises, and do the dry run in step 1.

## What you need (and roughly what it costs; check current prices)

| Thing | Why | About |
|---|---|---|
| A server (VPS), 2 vCPU and 4 GB RAM or more, in Canada | Runs the app. Toronto or Montréal keeps data in Canada, which your privacy policy will want to say | CA$20 to 35 a month. DigitalOcean (Toronto), Vultr (Toronto), OVHcloud (Beauharnois, Québec) all work |
| Your domain twiqo.ca | Already bought | already paid |
| An email sending service (Postmark, Amazon SES in ca-central-1, or similar) | Verification, password reset, notifications. Nothing is emailed without it | free to about US$15 a month at the start |
| A Stripe account | Payments and payouts | no monthly fee; per-transaction fees |
| Somewhere to copy backups (Backblaze B2, S3, another provider) | A backup on the same disk is not a backup | a few dollars a month |

## 1. Rehearse on your laptop first (30 minutes, free)

You already run the app on your laptop. Run the packaged version too, so you find Docker problems before they cost anything. Install Docker Desktop, then in the repo folder:

```bash
docker compose up --build
```

Open http://localhost:8095 (not 8080, which many tools already use; if 8095 is taken too, change the number in `docker-compose.yml` in three places). This uses the fake payment and email providers and is safe. If it builds and loads, the images work.

## 2. Get the server

1. Create the server (Ubuntu 24.04 LTS) in a Canadian region.
2. Add your SSH key when creating it. Do not log in with a password.
3. In the provider's firewall allow only **22** (SSH), **80** and **443**.
4. Install Docker: follow the official steps at docs.docker.com/engine/install/ubuntu, then `sudo usermod -aG docker $USER` and log out and in again.

## 3. Point twiqo.ca at it

At your domain registrar's DNS settings, add:

| Type | Name | Value |
|---|---|---|
| A | `@` (twiqo.ca) | your server's IPv4 address |
| A | `www` | the same IPv4 address |
| AAAA | `@` and `www` | the server's IPv6 address, if it has one |

Use a short TTL (300 seconds) while setting up. Check it with `ping twiqo.ca`. Caddy cannot get a certificate until this resolves to the server.

## 4. Put the app on the server and configure it

```bash
git clone https://github.com/kidoxdavid/twiqo.git
cd twiqo
git checkout claude/cool-mendel-7dw2sv        # or main, once you have merged
cp deploy/.env.production.example deploy/.env.production
nano deploy/.env.production
```

Fill in:

- `JWT_SECRET` and `POSTGRES_PASSWORD`: generate each with `openssl rand -hex 48`.
- `ACME_EMAIL`: your real email (certificate notices).
- `STRIPE_*`: use **test** keys (`sk_test_...`) for now (see step 7).
- `SMTP_URL` and `EMAIL_FROM`: from your email service (step 6).

The API refuses to start in production with the fake payment or email providers or a default secret. That is on purpose.

## 5. Start it

```bash
docker compose --env-file deploy/.env.production -f deploy/docker-compose.prod.yml up -d --build
docker compose --env-file deploy/.env.production -f deploy/docker-compose.prod.yml ps
curl -s https://twiqo.ca/ready          # should answer ok once the certificate is issued (can take a minute)
```

Database migrations run automatically when the API starts. If something fails, `docker compose -f deploy/docker-compose.prod.yml logs api` says why.

## 6. Create your admin account (do not run the seed)

The development seed refuses to run in production and its accounts have public passwords. Create the first staff account like this, with your own details:

```bash
docker compose --env-file deploy/.env.production -f deploy/docker-compose.prod.yml exec \
  -e ADMIN_EMAIL=you@twiqo.ca -e ADMIN_USERNAME=yourname -e ADMIN_PASSWORD='a long passphrase of 12+ characters' \
  api node dist/db/create-admin.js
```

Sign in at https://twiqo.ca, then **turn on two-step verification** (Settings, Account security). Keep the number of admins small.

**Email.** In your email service add twiqo.ca as a sending domain and publish the SPF, DKIM and DMARC DNS records it gives you, otherwise mail lands in spam. Then register a test account and confirm the verification email arrives.

## 7. Stripe

1. In the Stripe dashboard stay in **test mode** for now.
2. Add two webhook endpoints, both pointing to `https://twiqo.ca/api/webhooks/stripe`: one for your account and one marked as a **Connect** endpoint. Add the events listed in `docs/LAUNCH-CHECKLIST.md` (subscriptions, identity, disputes). Put the two signing secrets in `STRIPE_WEBHOOK_SECRET` and `STRIPE_CONNECT_WEBHOOK_SECRET`.
3. Restart the API: `docker compose --env-file deploy/.env.production -f deploy/docker-compose.prod.yml up -d api`.
4. Run one full test purchase with Stripe's test cards.

## 8. Backups and watching it

- Nightly backup, copied off the server. The database is deliberately not reachable from outside, so run the dump inside its container and copy the file out. Put this in a daily cron job, then copy the file to your backup storage:

  ```bash
  docker compose -f deploy/docker-compose.prod.yml exec -T db pg_dump -U twiqo -Fc twiqo > /var/backups/twiqo-$(date +%F).dump
  ```

  Practise restoring one at least monthly into a scratch database, so you know the backup works before you need it (`scripts/restore-check.sh` shows the idea).
- Turn on your provider's server snapshots as well.
- Add a free uptime monitor (UptimeRobot, Better Stack) on `https://twiqo.ca/ready`, and set `ERROR_WEBHOOK_URL` to a Slack or Discord channel.
- Updating later: `git pull`, then the same `up -d --build` command. The database and uploads live in Docker volumes and survive.

## Before real money

Do a **closed beta** first: this exact setup with Stripe test keys and a few dozen invited people. Nobody can be charged. Fix what they find. Only then switch to live keys, and only after these (all in `docs/LAUNCH-CHECKLIST.md`):

1. A Canadian lawyer replaces the draft Terms, Privacy Policy and other legal pages. They are drafts and say so. This is not optional once real people and real money are involved.
2. Quebec: French legal pages and the Law 25 privacy steps, if you will have Quebec users.
3. Stripe live mode, Connect terms, and a decision on who charges sales tax on twiqo's fees.
4. A real person watching Admin (reports, documents, safety, disputes) every day.
5. A support inbox that exists (`support@twiqo.ca`, `privacy@twiqo.ca`). Add those as real mailboxes.

## Known limits of this setup

- One server is one point of failure. That is fine for a beta; move the database to a managed Postgres with point-in-time recovery when there is revenue.
- Video uses the server's own CPU (`VIDEO_PROVIDER=local`). Move to Bunny Stream before video becomes popular.
- Running more than one API instance needs the in-memory caches moved to Redis first.
- Uploaded files are scanned for type but not for viruses.
