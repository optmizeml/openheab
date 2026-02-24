# Install Stripe CLI

## Option 1: Homebrew (macOS)

If you have Homebrew installed, run in your terminal:

```bash
brew install stripe/stripe-cli/stripe
```

Then login:
```bash
stripe login
```

## Option 2: Direct Download (All Platforms)

1. **Download Stripe CLI**:
   - Go to: https://stripe.com/docs/stripe-cli
   - Download for your platform (macOS, Linux, Windows)
   - Extract and install

2. **Or use installer script**:
   ```bash
   # macOS/Linux
   curl -s https://packages.stripe.com/api/security/keypair/stripe-cli-gpg/public | gpg --dearmor | sudo tee /usr/share/keyrings/stripe.gpg
   echo "deb [signed-by=/usr/share/keyrings/stripe.gpg] https://packages.stripe.com/stripe-cli-debian-local stable main" | sudo tee -a /etc/apt/sources.list.d/stripe.list
   sudo apt update
   sudo apt install stripe
   ```

3. **Verify installation**:
   ```bash
   stripe --version
   ```

4. **Login**:
   ```bash
   stripe login
   ```

## Option 3: Use Production Webhook (Skip CLI)

If you prefer not to use CLI for local testing, you can:

1. **Create Production Webhook**:
   - Stripe Dashboard → Developers → Webhooks
   - Add endpoint: `https://your-domain.com/api/stripe/webhook`
   - Select all required events
   - Copy signing secret
   - Add to production environment variables

2. **Test in Production**:
   - Use test cards in production environment
   - Monitor webhook logs in Stripe Dashboard
   - Check `stripe_events` table in database

---

## After Installation

Once Stripe CLI is installed and you're logged in:

### Next Steps:

1. **Start Dev Server** (Terminal 1):
   ```bash
   npm run dev
   ```

2. **Start Webhook Listener** (Terminal 2):
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

3. **Copy Webhook Secret**:
   - From the listener output: `Ready. Your webhook signing secret is whsec_xxxxx`
   - Copy the secret (starts with `whsec_`)

4. **Add to `.env.local`**:
   ```bash
   STRIPE_WEBHOOK_SECRET=whsec_your-secret-here
   ```

5. **Test Webhook** (Terminal 3):
   ```bash
   stripe trigger checkout.session.completed
   ```

6. **Verify Configuration**:
   ```bash
   ./scripts/check-stripe-config.sh
   ```

---

## Troubleshooting

**Command not found?**
- Make sure Stripe CLI is in your PATH
- Try restarting your terminal
- Verify installation: `which stripe`

**Login issues?**
- Make sure you're logged into Stripe account
- Try: `stripe login --interactive`
- Check: https://stripe.com/docs/stripe-cli

---

**Ready?** Install Stripe CLI using one of the methods above, then continue with webhook setup!
