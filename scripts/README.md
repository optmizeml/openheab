# Helper Scripts

This directory contains helper scripts to streamline setup and testing.

## Available Scripts

### `setup-stripe.sh`
Checks Stripe configuration and prints setup checklist.

**Usage:**
```bash
./scripts/setup-stripe.sh
```

**What it does:**
- Verifies environment variables are set
- Checks if Stripe CLI is installed
- Prints database migration checklist
- Prints Stripe configuration checklist

### `test-webhook-local.sh`
Tests Stripe webhooks locally using Stripe CLI.

**Usage:**
```bash
./scripts/test-webhook-local.sh
```

**What it does:**
- Checks if Stripe CLI is installed
- Starts webhook listener forwarding to local server
- Prints instructions for triggering test events

**In another terminal:**
```bash
stripe trigger checkout.session.completed
stripe trigger customer.subscription.updated
stripe trigger invoice.payment_failed
```

### `run-migrations.sh`
Helps run database migrations in order.

**Usage:**
```bash
./scripts/run-migrations.sh
```

**What it does:**
- Lists all required migrations
- Prints checklist for running migrations in Supabase
- Provides verification instructions

### `verify-migration.sql`
SQL queries to verify migration was applied correctly.

**Usage:**
1. Open Supabase Dashboard → SQL Editor
2. Copy contents of `scripts/verify-migration.sql`
3. Paste and run

**What it checks:**
- `stripe_events` table exists
- Unique index on `event_id` exists
- `resolve_user_entitlements` function exists
- `use_invite_code` function exists
- All required `user_subscriptions` columns exist
- RLS policies are set correctly

## Making Scripts Executable

If scripts aren't executable, run:
```bash
chmod +x scripts/*.sh
```

## Troubleshooting

**Script won't run?**
- Make sure it's executable: `chmod +x scripts/script-name.sh`
- Check if you're in the project root directory
- Verify shell is bash/zsh (not fish/csh)

**Stripe CLI not found?**
- Install: `brew install stripe/stripe-cli/stripe` (macOS)
- Or see: https://stripe.com/docs/stripe-cli

**Environment variables not set?**
- Copy `.env.example` to `.env.local`
- Fill in all required variables
- Restart your terminal/shell
