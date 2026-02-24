# Where to find your Supabase database password

Supabase **does not show** the database password in plain text after the project is created. You only get it when you first create the project, or you **reset it**. Here’s how to get a password you can use.

## Option 1: Use the “Connect” button (easiest)

1. Open your project: **https://supabase.com/dashboard/project/qdzmseeidiynvotgzdmp** (or pick your project).
2. On the **left sidebar**, click **“Project Settings”** (gear icon at the bottom).
3. In the **Database** section (or under **Settings → Database**), find the **“Connect”** / **“Connection string”** area.
4. You’ll see connection strings that look like:
   - `postgresql://postgres:[YOUR-PASSWORD]@db.xxxxx.supabase.co:5432/postgres`
5. The **password** is not shown there. You have two choices:
   - If you **saved the password** when you created the project, use that.
   - If you **don’t have it**, use **Option 2** to reset it.

## Option 2: Reset the database password

1. Go to **https://supabase.com/dashboard**
2. Select your project (e.g. **qdzmseeidiynvotgzdmp**).
3. Left sidebar → **Project Settings** (gear icon).
4. Click **“Database”** in the left menu under Project Settings.
5. Scroll to **“Database password”**.
6. Click **“Reset database password”** (or “Generate new password”).
7. **Copy the new password** and store it somewhere safe. Supabase often shows it only once.
8. Use this password in `.env.local` as either:
   - **Full URI:**  
     `DATABASE_URL=postgresql://postgres:THE_NEW_PASSWORD@db.qdzmseeidiynvotgzdmp.supabase.co:5432/postgres`  
     (replace `THE_NEW_PASSWORD` and `qdzmseeidiynvotgzdmp` if your project ref is different.)
   - **Or just the password:**  
     `SUPABASE_DB_PASSWORD=THE_NEW_PASSWORD`  
     (the app will build the URL from `NEXT_PUBLIC_SUPABASE_URL`.)

## Option 3: Copy connection string from “Connect”

1. In the dashboard, open your project.
2. Click the **“Connect”** button (often at the top right of the project view).
3. Choose **“Direct connection”** (or “URI”).
4. You’ll see a connection string with `[YOUR-PASSWORD]` as a placeholder.
5. Replace `[YOUR-PASSWORD]` with the password from **Option 2** (or the one you saved at project creation).
6. Copy the full string and put it in `.env.local`:
   ```bash
   DATABASE_URL=postgresql://postgres:your_actual_password@db.qdzmseeidiynvotgzdmp.supabase.co:5432/postgres
   ```

## Summary

- The **password is never shown again** after project creation unless you **reset** it.
- **Reset path:** Dashboard → your project → **Project Settings** (gear) → **Database** → **Reset database password**.
- Then add to `.env.local` either `DATABASE_URL=...` (full URI) or `SUPABASE_DB_PASSWORD=...` (password only).

After that, run: `npm run migrate:110`
