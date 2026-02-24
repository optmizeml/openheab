# Lead Sourcing System

ExecuteOS includes first-class lead sourcing and management capabilities. Users never need to ask "where do leads come from?" - the system handles lead discovery, ingestion, and management automatically.

## Overview

The lead sourcing system provides three ways to get leads:

1. **Paste Import** - Quick text paste with flexible format
2. **CSV Upload** - Structured CSV file import
3. **Auto Sourcing** - Automatic discovery from public business sources (PRO/ELITE only)

All leads are stored in the `leads` table, deduplicated by (goalId + email), and linked to goals for tracking.

## Data Model

### Leads Table

```sql
CREATE TABLE leads (
  id UUID PRIMARY KEY,
  goal_id UUID REFERENCES goals(id),
  user_id UUID REFERENCES users(id),
  email TEXT NOT NULL,
  name TEXT,
  company TEXT,
  role TEXT,
  website TEXT,
  source TEXT CHECK (source IN ('csv', 'paste', 'auto', 'api')),
  status TEXT CHECK (status IN ('new', 'contacted', 'replied', 'qualified', 'ignored')),
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  UNIQUE(goal_id, email) -- Deduplication
);
```

### Lead Sources

- **`csv`** - Imported from CSV file
- **`paste`** - Imported from pasted text
- **`auto`** - Automatically sourced from public sources
- **`api`** - Imported via API

### Lead Statuses

- **`new`** - Just imported, not yet contacted
- **`contacted`** - Email sent
- **`replied`** - Received reply
- **`qualified`** - Positive reply, ready for follow-up
- **`ignored`** - Negative reply or unsubscribed

## Import Methods

### 1. Paste Import

**Format:** Flexible text format, one lead per line

**Examples:**
```
john@example.com
jane@example.com,Jane Doe,Acme Corp
bob@example.com,Bob Smith,XYZ Inc,CEO
```

**Features:**
- Auto-detects email addresses
- Extracts name and company when available
- Validates email format
- Skips invalid rows

### 2. CSV Upload

**Format:** CSV with flexible column headers

**Required Column:**
- `email` (or `e-mail`)

**Optional Columns:**
- `name` (or `full name`, `first name`)
- `company` (or `organization`)
- `role` (or `title`, `position`)
- `website` (or `url`, `site`)

**Example CSV:**
```csv
email,name,company,role
john@example.com,John Doe,Acme Corp,CEO
jane@example.com,Jane Smith,XYZ Inc,CTO
```

**Features:**
- Flexible column header matching
- Validates all emails
- Discards invalid rows
- Emits `leads_imported` and `leads_deduped` events

### 3. Auto Sourcing

**Inputs:**
- `niche` / `industry` - Industry or niche to target
- `location` (optional) - Geographic location
- `role` (optional) - Job title/role
- `maxLeads` - Maximum leads to source (plan-based)

**Plan Limits:**
- **FREE:** Not available
- **PRO:** 50 leads/day
- **ELITE:** 500 leads/day

**Safety & Compliance:**
- ✅ No LinkedIn scraping
- ✅ No login-required sources
- ✅ Only public business information
- ✅ Rate-limited discovery
- ✅ Clear labeling: "Public business contact discovery"

**Status:** Phase 2 - Currently simulated. Real implementation will:
1. Search business directories (Google Maps, Yelp, etc.)
2. Extract public contact info from websites
3. Validate emails
4. Store in leads table

## Execution Integration

### GET_CLIENTS Pipeline Flow

1. **Check for existing leads** in database
2. **If no leads:**
   - If `importMethod === 'auto'` → Run auto sourcing
   - Otherwise → Wait for user to provide leads
3. **If leads provided:**
   - Parse (CSV or paste)
   - Import to database (with deduplication)
   - Emit `leads_imported` event
4. **Continue execution:**
   - Draft emails
   - Send emails
   - Track replies

### Execution Events

- **`leads_imported`** - Leads successfully imported
- **`leads_deduped`** - Duplicate leads skipped
- **`lead_search_started`** - Auto sourcing started
- **`lead_found`** - Individual lead discovered (auto sourcing)
- **`leads_sourced`** - Auto sourcing completed

## UI Components

### Leads Panel

**Location:** `/goals/[id]` (for GET_CLIENTS goals)

**Features:**
- Shows total lead count
- Status breakdown (new, contacted, replied, qualified, ignored)
- Source indicators (CSV, paste, auto)
- Expandable list view
- Auto-refreshes every 5 seconds

### Start Form

**Location:** `/goal/get-clients/start`

**Features:**
- Three import method buttons (Paste, Upload CSV, Auto Source)
- CSV file upload with preview
- Paste textarea with format hints
- Auto source form (niche input)

## API Endpoints

### `GET /api/goals/[id]/leads`

Get all leads for a goal.

**Response:**
```json
{
  "leads": [
    {
      "id": "uuid",
      "email": "john@example.com",
      "name": "John Doe",
      "company": "Acme Corp",
      "role": "CEO",
      "website": "https://example.com",
      "source": "csv",
      "status": "new",
      "createdAt": "2024-01-01T00:00:00Z"
    }
  ]
}
```

### `POST /api/goals/[id]/leads/import`

Import leads for a goal.

**Request:**
```json
{
  "leadsText": "email,name,company\njohn@example.com,John Doe,Acme Corp",
  "isCSV": true
}
```

**Response:**
```json
{
  "success": true,
  "imported": 10,
  "deduped": 2,
  "total": 12
}
```

## Extending Lead Sourcing

### Add New Source

1. **Add source type** to `LeadSource` type in `lib/executeos/leads.ts`
2. **Update database constraint** in migration
3. **Implement parsing logic** if needed
4. **Add UI option** in start form

### Implement Real Auto Sourcing

1. **Create discovery function** in `lib/executeos/lead-sourcing.ts`
2. **Add search strategies:**
   - Google Maps API (business listings)
   - Yelp API (business directory)
   - Website scraping (public contact pages)
3. **Implement rate limiting** (respect plan caps)
4. **Add email validation** and deduplication
5. **Emit events** for each lead found

### Add Lead Enrichment

1. **Create enrichment function** to add:
   - Company info (size, industry)
   - Social profiles
   - Recent news/activity
2. **Call after import** or on-demand
3. **Store in `leads` table** or separate `lead_enrichments` table

## Limits

### Plan-Based Limits

| Plan | Auto Sourcing | Daily Cap |
|------|---------------|-----------|
| FREE | ❌ Not available | N/A |
| PRO  | ✅ Available | 50 leads/day |
| ELITE | ✅ Available | 500 leads/day |

### Rate Limiting

- **CSV/Paste:** No limits (user-provided data)
- **Auto Sourcing:** Respects plan caps
- **API Import:** No limits (user-controlled)

## Safety & Compliance

### What We Do

✅ Extract public business information  
✅ Use only publicly available data  
✅ Rate limit all discovery requests  
✅ Validate all emails before storage  
✅ Deduplicate leads automatically  
✅ Clear labeling of source and method  

### What We Don't Do

❌ LinkedIn scraping  
❌ Login-required sources  
❌ Private data extraction  
❌ Aggressive rate limiting  
❌ Unvalidated data storage  

## Testing

### Test CSV Import

1. Create CSV file:
   ```csv
   email,name,company
   test1@example.com,Test One,Company A
   test2@example.com,Test Two,Company B
   ```

2. Upload via GET_CLIENTS start form
3. Verify leads appear in database
4. Check `leads_imported` event in timeline

### Test Paste Import

1. Paste text:
   ```
   test1@example.com,Test One,Company A
   test2@example.com
   test3@example.com,Test Three
   ```

2. Submit form
3. Verify leads imported
4. Check deduplication works (try pasting same email twice)

### Test Auto Sourcing

1. Select "Auto Source" in start form
2. Enter niche: "SaaS"
3. Start goal
4. Verify `lead_search_started` event
5. Check plan limits enforced (FREE should show upgrade required)

## Future Enhancements

- [ ] Real auto sourcing implementation
- [ ] Lead enrichment (company data, social profiles)
- [ ] Lead scoring (quality metrics)
- [ ] Lead export (CSV download)
- [ ] Lead filtering and search
- [ ] Bulk status updates
- [ ] Lead notes and tags

---

**The system ensures users never ask "where do leads come from?" - leads are sourced, ingested, and managed automatically as part of goal execution.**
