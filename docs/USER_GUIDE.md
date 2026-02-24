# OpenHeab — Where things live & how others use it

## Where tasks are completed (after you sign in)

| What you want | Where to go |
|---------------|-------------|
| **Main app (chat, run things)** | **[/app](http://localhost:3000/app)** — Command bar, status, approvals, routines |
| **Dashboard (protected, recently handled, value)** | **[/](http://localhost:3000)** — “Protected right now”, “Recently handled”, “Potential issues”, value saved |
| **Things needing your approval** | **[/approvals](http://localhost:3000/approvals)** — Fix it / Not now cards |
| **Tasks list** | **[/tasks](http://localhost:3000/tasks)** — Task status, link to approvals |
| **Routines (scheduled work)** | **[/app/routines](http://localhost:3000/app/routines)** — Active routines |
| **Starter packs** | **[/app/packs](http://localhost:3000/app/packs)** — Install packs |
| **Activity feed** | **[/app/activity](http://localhost:3000/app/activity)** — Proof stories / recent activity |
| **Value & paywall** | **[/app/continue](http://localhost:3000/app/continue)** — What OpenHeab did, what stops, upgrade |

**First time:** Go to **[/landing](http://localhost:3000/landing)** → **Get started** → sign in. Then use **[/app](http://localhost:3000/app)** or **[/](http://localhost:3000)**.

---

## How it runs on someone’s device

OpenHeab is a **web app**. People use it in a browser (or install it like an app).

1. **You deploy it**  
   - Deploy the Next.js app (e.g. [Vercel](https://vercel.com), or any Node host).  
   - Set `NEXT_PUBLIC_APP_URL` to your live URL (e.g. `https://openheab.com`).  
   - Configure Supabase (and Stripe/OAuth if you use them).  
   - Share the URL (e.g. `https://openheab.com` or `https://yourapp.vercel.app`).

2. **They open the URL**  
   - On **phone or tablet**: open the link in Safari/Chrome. They can “Add to Home Screen” (PWA) so it opens like an app.  
   - On **desktop**: open in Chrome/Edge/Firefox.  
   - Optional: **[/public/mobile](http://localhost:3000/public/mobile)** is a mobile-optimized console.

3. **PWA (install on device)**  
   - The app has a manifest (`/manifest.json`) and service worker.  
   - On supported browsers, users get “Install” / “Add to Home Screen” and can open OpenHeab from their home screen like an app.

4. **No separate “device app”**  
   - There is no iOS/Android app in an app store. One URL works on all devices.  
   - For power users there is a **browser extension** (e.g. sidecar) in the repo; that’s optional.

**Summary:** Deploy → share URL → users open it in the browser (or install via PWA). Completed work and “what’s next” are in **/app** and **/** after they sign in.
