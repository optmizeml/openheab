# OpenHeab — Vercel setup

## 1. Connect GitHub to Vercel

1. Go to [vercel.com](https://vercel.com) and sign in (use “Continue with GitHub” if you use GitHub).
2. Click **Add New…** → **Project**.
3. **Import** the repo `jmtrades/Openheab` from GitHub (Vercel will list your repos).
4. Leave **Framework Preset** as **Next.js** and **Root Directory** as `.`.
5. Click **Deploy** (first deploy may fail until env vars are set—that’s OK).

---

## 2. Set environment variables

In Vercel: **Project → Settings → Environment Variables**. Add these for **Production** (and optionally Preview/Development):

| Variable | Where to get it | Required |
|----------|-----------------|----------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | Yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API (secret) | Yes |
| `NEXT_PUBLIC_APP_URL` | Your live URL, e.g. `https://openheab.vercel.app` or your custom domain | Yes |
| `CRON_SECRET` | Create a long random string (e.g. `openssl rand -hex 32`); used to secure cron routes | Yes (for crons) |
| `STRIPE_SECRET_KEY` | Stripe Dashboard → API keys | If you use billing |
| `STRIPE_WEBHOOK_SECRET` | Stripe → Webhooks → signing secret | If you use billing |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe Dashboard | If you use billing |

**Important:** After adding or changing env vars, trigger a **Redeploy** (Deployments → ⋮ on latest → Redeploy) so the new values are used.

---

## 3. Set `NEXT_PUBLIC_APP_URL` to your real URL

- First deploy: use the Vercel URL, e.g. `https://openheab-xxx.vercel.app`.
- In **Settings → Environment Variables**, set:
  - `NEXT_PUBLIC_APP_URL` = `https://openheab-xxx.vercel.app`
- Then **Redeploy** so auth redirects and links use the correct domain.

---

## 4. Cron jobs (optional)

The repo has `vercel.json` with cron paths (e.g. `/api/cron/recurring-goals`, `/api/cron/watchdog`). On the **Pro** plan, Vercel runs these on the schedule. Ensure `CRON_SECRET` is set; cron routes should check `Authorization: Bearer <CRON_SECRET>`.

---

## 5. Custom domain (optional)

1. **Settings → Domains** → Add your domain (e.g. `openheab.com`).
2. Add the DNS records Vercel shows (usually CNAME or A).
3. Set `NEXT_PUBLIC_APP_URL` to `https://openheab.com` and redeploy.

---

## 6. Supabase auth redirect

In **Supabase → Authentication → URL Configuration**:

- **Site URL:** `https://your-vercel-url.vercel.app` (or your custom domain).
- **Redirect URLs:** add `https://your-vercel-url.vercel.app/**` and `https://your-vercel-url.vercel.app/auth/callback`.

Use the same base URL you set in `NEXT_PUBLIC_APP_URL`.

---

## Quick checklist

- [ ] Repo `jmtrades/Openheab` connected to Vercel.
- [ ] `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` set.
- [ ] `NEXT_PUBLIC_APP_URL` set to the Vercel (or custom) URL.
- [ ] `CRON_SECRET` set (needed for cron routes).
- [ ] Redeploy after changing env vars.
- [ ] Supabase redirect URLs updated for the live URL.
