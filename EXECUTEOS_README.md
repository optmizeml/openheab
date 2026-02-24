# ExecuteOS

**Outcome-Only Execution Layer**

ExecuteOS is a Manus-style execution system that focuses on outcomes, not tasks. Users interact with 3 primary goals:

1. **Get Me Clients** - Automatically find and reach out to potential clients
2. **Apply Everywhere For Me** - Search and apply to jobs automatically
3. **Run My Social Media** - Generate and post content automatically

## Architecture

### Core Components

- **Goal Execution Engine** (`lib/executeos/engine.ts`) - Single entry point `executeGoal()`
- **Goal Pipelines** (`lib/executeos/pipelines/`) - Execution logic for each goal type
- **Event System** - Timeline feed of all execution events
- **Metrics System** - Counter metrics for outcomes

### Database Schema

- `goals` - User's desired outcomes
- `execution_runs` - Individual execution attempts
- `execution_events` - Timeline feed events
- `outcome_metrics` - Counter metrics

See `supabase/migrations/010_executeos_core.sql` for full schema.

## How to Run

### Prerequisites

- Node.js 18+
- Supabase account and project
- Environment variables configured (see `.env.example`)

### Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   # Edit .env.local with your values
   ```

3. **Run database migrations**
   ```bash
   # Apply migration 010_executeos_core.sql in Supabase dashboard
   # Or use Supabase CLI:
   supabase migration up
   ```

4. **Start development server**
   ```bash
   npm run dev
   ```

5. **Open browser**
   ```
   http://localhost:3000
   ```

## Environment Variables

See `.env.example` for required variables:

- `NEXT_PUBLIC_SUPABASE_URL` - Your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` - Supabase anonymous key
- `SUPABASE_SERVICE_ROLE_KEY` - Supabase service role key (server-side)
- `OPENAI_API_KEY` - OpenAI API key for AI features
- `STRIPE_SECRET_KEY` - Stripe secret key (if using payments)
- `STRIPE_WEBHOOK_SECRET` - Stripe webhook secret

## How Each Goal Works

### GET_CLIENTS

1. User provides: niche, offer, target customer, preferred channel, calendar link
2. System generates target client list
3. System generates personalized outreach messages
4. System sends messages (rate-limited, max 10 per run)
5. System monitors for replies (if email channel)

**Metrics tracked:**
- `targets_found` - Number of potential clients found
- `messages_sent` - Number of outreach messages sent
- `clients_contacted` - Number of unique clients contacted

### APPLY_JOBS

1. User provides: roles, location, remote preference, salary range
2. System searches for matching job postings
3. System generates personalized cover letters
4. System submits applications (where possible)

**Metrics tracked:**
- `jobs_found` - Number of matching jobs found
- `applications_submitted` - Number of applications submitted

### RUN_SOCIAL

1. User provides: platform, niche, tone, posting frequency
2. System generates social media content
3. System schedules/publishes posts

**Metrics tracked:**
- `posts_generated` - Number of posts generated
- `posts_published` - Number of posts published

## API Endpoints

### `POST /api/goals/execute`

Execute a goal.

**Request:**
```json
{
  "goalType": "GET_CLIENTS",
  "input": {
    "niche": "SaaS for small businesses",
    "offer": "Automated email marketing",
    "targetCustomer": "Small business owners",
    "preferredChannel": "email",
    "calendarLink": "https://cal.com/yourname"
  }
}
```

**Response:**
```json
{
  "goalId": "uuid",
  "runId": "uuid",
  "success": true
}
```

### `POST /api/goals/[id]/stop`

Stop a running goal.

### `GET /api/goals/[id]/events`

Get timeline events for a goal.

**Query params:**
- `limit` - Max number of events (default: 100)
- `since` - ISO timestamp to get events after

### `GET /api/goals/[id]/metrics`

Get outcome metrics for a goal.

## Extending Adapters

Tool adapters are located in `lib/adapters/` (to be created). Each adapter should:

1. Have a typed interface
2. Handle errors gracefully
3. Implement rate limiting
4. Support safe mode (cap actions per day by plan)

Example adapter structure:
```typescript
export class GmailAdapter {
  static async sendMessage(
    to: string,
    subject: string,
    body: string,
    supabase: any
  ): Promise<void> {
    // Implementation
  }
}
```

## UI Structure

- `/` - Home page with 3 primary buttons
- `/goal/get-clients/start` - Start GET_CLIENTS flow
- `/goal/apply-jobs/start` - Start APPLY_JOBS flow
- `/goal/run-social/start` - Start RUN_SOCIAL flow
- `/goals/[id]` - Goal execution page (timeline + metrics)
- `/goals` - List of all goals

## Development

### Type Checking
```bash
npm run typecheck
```

### Linting
```bash
npm run lint
```

### Testing
```bash
npm test
```

### Build
```bash
npm run build
```

## Migration from Old System

The old Autopilot system has been refactored into ExecuteOS. Old UI surfaces have been archived. The core execution logic has been preserved and adapted to the new goal-based architecture.

## License

[Your License Here]
