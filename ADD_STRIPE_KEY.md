# Add Stripe Secret Key to Environment

## ✅ You Have Your Secret Key

Your Stripe secret key: add from Stripe Dashboard → Developers → API keys (starts with `sk_live_` or `sk_test_`). Do not commit.

⚠️ **Important**: This is a **LIVE** key - real payments will be processed!

## Add to `.env.local`

### Option 1: Manual (Recommended)

1. **Create or edit `.env.local`** in your project root:
   ```bash
   # In project root directory
   nano .env.local
   # or
   code .env.local  # VS Code
   # or
   vim .env.local
   ```

2. **Add these lines** (use your keys from Stripe Dashboard):
   ```bash
   # Stripe Configuration
   STRIPE_SECRET_KEY=sk_live_xxxxx
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_xxxxx
   ```

3. **Save and exit**

### Option 2: Command Line

```bash
# Add secret key (replace with your key from Stripe Dashboard)
echo "STRIPE_SECRET_KEY=sk_live_xxxxx" >> .env.local

# Add publishable key (replace with your key from Stripe Dashboard)
echo "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_xxxxx" >> .env.local
```

## Verify Configuration

After adding the keys, verify:

```bash
# Check configuration
./scripts/check-stripe-config.sh
```

**Expected output:**
```
✅ STRIPE_SECRET_KEY: Set (Live Mode)
✅ STRIPE_WEBHOOK_SECRET: Not set  ← Next step!
```

## ⚠️ Security Reminders

1. **Never commit `.env.local` to git** (it's in `.gitignore`)
2. **Keep secret keys secure** - don't share publicly
3. **Use test keys for development** when possible
4. **Rotate keys** if accidentally exposed

## Next Steps

After adding the keys:

1. ✅ **Verify**: Run `./scripts/check-stripe-config.sh`
2. ✅ **Create Product**: Follow `STRIPE_QUICK_SETUP.md` → Step 2
3. ✅ **Update Database**: Add Price ID
4. ✅ **Configure Webhook**: Get webhook secret

## Test vs Live Mode

Since you're using **LIVE keys**, remember:
- ✅ Real payments will be processed
- ✅ Real money will be charged
- ⚠️ Use carefully - only for production
- 💡 For development, consider using test mode keys

To switch to test mode:
1. Stripe Dashboard → Toggle "Test mode" (top right)
2. Get test keys (`sk_test_...`, `pk_test_...`)
3. Replace in `.env.local`

---

**Ready?** Add the keys to `.env.local` and then run `./scripts/check-stripe-config.sh`!
