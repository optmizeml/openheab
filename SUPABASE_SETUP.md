# Supabase Setup Guide

## Quick Setup

You need to add these Supabase environment variables to your `.env.local` file:

```bash
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
```

## How to Get Your Supabase Keys

### Step 1: Sign in to Supabase
1. Go to [supabase.com](https://supabase.com)
2. Sign in to your account

### Step 2: Create or Select a Project
1. If you don't have a project, click "New Project"
2. Enter a project name and database password
3. Wait for the project to finish creating (takes ~2 minutes)

### Step 3: Get Your API Keys
1. In your Supabase project dashboard, go to **Settings** (gear icon) → **API**
2. You'll see two keys:
   - **Project URL** - Copy this as `NEXT_PUBLIC_SUPABASE_URL`
   - **anon/public key** - Copy this as `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role key** - Copy this as `SUPABASE_SERVICE_ROLE_KEY` (⚠️ Keep this secret!)

### Step 4: Add to .env.local
1. Open `.env.local` in your project root
2. Add these lines (replace with your actual values):

```bash
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
```

### Step 5: Restart Dev Server
After adding the variables, restart your Next.js dev server:
```bash
# Stop the current server (Ctrl+C), then:
npm run dev
```

## Verify Setup

Visit `http://localhost:3000/setup` to verify your configuration is correct.

## Example .env.local Format

```bash
# Supabase (Required)
NEXT_PUBLIC_SUPABASE_URL=https://abcdefghijklmnop.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# OpenAI (Required)
OPENAI_API_KEY=sk-...

# Stripe (Optional - you already have these)
STRIPE_SECRET_KEY=sk_live_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...

# App URL (Optional)
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

## Security Notes

- ⚠️ **Never commit `.env.local` to git** - it's already in `.gitignore`
- ⚠️ **Service Role Key** is very powerful - keep it secret and server-side only
- ✅ **Anon Key** is safe to expose in client-side code (that's why it's prefixed with `NEXT_PUBLIC_`)

## Need Help?

If you're having trouble:
1. Make sure you copied the entire key (they're long!)
2. Make sure there are no extra spaces or quotes
3. Restart your dev server after making changes
4. Check the `/setup` page for specific error messages
