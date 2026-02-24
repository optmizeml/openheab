# ExecuteOS Pricing & Credits

**Last Updated:** 2026-01-30  
**Status:** ✅ Production Ready

---

## Pricing Tiers

### FREE - $0/month
**Perfect for getting started**

- **100 credits/month** (resets monthly)
- Basic automation
- Email execution (Gmail)
- Browser automation
- Community support
- Limited to 10 emails/day, 5 actions/day

**Best for:** Testing the platform, personal use, small tasks

---

### PRO - $29/month
**For serious operators**

- **1,000 credits/month** (resets monthly)
- All Free features
- Phone calling (Twilio)
- Social media automation
- Priority support
- Advanced analytics
- 100 emails/day, 50 actions/day

**Best for:** Freelancers, small businesses, regular users

---

### ELITE - $99/month
**For teams and power users**

- **10,000 credits/month** (resets monthly)
- All Pro features
- Team collaboration
- Custom integrations
- Dedicated support
- SLA guarantee
- 1,000 emails/day, 500 actions/day
- API access

**Best for:** Teams, agencies, power users, developers

---

## Credit Costs

Credits are deducted when actions are executed. Costs based on action complexity and risk:

| Action Type | Credits |
|------------|---------|
| `email.send` | 5 |
| `phone.call` | 20 |
| `social.post` | 10 |
| `social.dm` | 10 |
| `calendar.create_event` | 3 |
| `browser.submit` | 15 |
| `file.upload` | 2 |
| `content.generate` | 1 |
| `plan.generate` | 2 |

**Note:** Content generation (THINK mode) and planning (PREPARE mode) are free. Only execution actions consume credits.

---

## Enterprise Plans

Custom pricing for:
- **Workspaces** (multi-user organizations)
- **Approval chains** (for high-risk actions)
- **Audit logs** (compliance tracking)
- **SSO** (single sign-on)
- **Custom SLAs**
- **Dedicated infrastructure**

Contact: enterprise@executeos.com

---

## Upgrade Flow

1. User hits credit cap or daily limit
2. System pauses execution
3. Shows upgrade CTA with current usage
4. User clicks "Upgrade"
5. Redirects to Stripe checkout
6. After payment, execution auto-resumes
7. Credits immediately available

---

## Referral Rewards

- **Referrer:** 100 credits per successful referral
- **Referred:** 100 credits on signup
- **Both users** get bonus credits when referral completes

---

## Billing

- **Stripe** integration for payments
- **Webhooks** for subscription events
- **Automatic** credit allocation on plan start
- **Monthly** credit reset (1st of month)
- **Prorated** upgrades/downgrades

---

## FAQ

**Q: What happens if I run out of credits?**  
A: Execution pauses. You can upgrade or wait for monthly reset.

**Q: Do unused credits roll over?**  
A: No, credits reset monthly. Use them or lose them.

**Q: Can I buy more credits?**  
A: Yes, upgrade to a higher tier or contact us for custom allocation.

**Q: Are refunds available?**  
A: Yes, within 30 days of purchase. Contact support.

**Q: What if I need more than ELITE?**  
A: Contact us for Enterprise plans with custom limits.

---

## Stripe Configuration

**Required Environment Variables:**
- `STRIPE_SECRET_KEY` - Server-side API key
- `STRIPE_PUBLISHABLE_KEY` - Client-side key
- `NEXT_PUBLIC_STRIPE_PRO_PRICE_ID` - Pro plan price ID
- `NEXT_PUBLIC_STRIPE_ELITE_PRICE_ID` - Elite plan price ID
- `STRIPE_WEBHOOK_SECRET` - Webhook signature verification

**Webhook Endpoint:** `/api/webhooks/stripe`

**Events Handled:**
- `customer.subscription.created` - Allocate credits
- `customer.subscription.updated` - Update plan tier
- `customer.subscription.deleted` - Downgrade to FREE
- `invoice.payment_succeeded` - Reset monthly credits
- `invoice.payment_failed` - Pause access

---

## Implementation Status

✅ **Complete:**
- Credits system (`lib/billing/credits.ts`)
- Usage governor (`lib/billing/usage-governor.ts`)
- Pricing page (`app/pricing/page.tsx`)
- Stripe checkout integration
- Stripe webhook handler
- Upgrade CTA component
- Credit deduction on actions

⏳ **In Progress:**
- Production webhook verification
- Credit reset cron job
- Usage analytics dashboard

---

**For questions or custom pricing, contact:** support@executeos.com
