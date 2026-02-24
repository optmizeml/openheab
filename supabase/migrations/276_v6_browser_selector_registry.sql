-- V6 — Browser Selector Registry
-- Only predefined selector templates per system
-- Reject free-form CSS selectors

CREATE TABLE IF NOT EXISTS browser_selector_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_system TEXT NOT NULL,
  selector_template TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_browser_selector_registry_target_system ON browser_selector_registry(target_system);

-- Predefined selectors for common systems
INSERT INTO browser_selector_registry (target_system, selector_template, description) VALUES
  ('stripe', 'button[data-testid="submit"]', 'Stripe submit button'),
  ('stripe', 'input[name="email"]', 'Stripe email input'),
  ('jira', 'button[data-testid="issue-create"]', 'Jira create issue button'),
  ('jira', 'input[id="summary"]', 'Jira summary input'),
  ('slack', 'button[data-qa="message_input_send_button"]', 'Slack send button'),
  ('slack', 'div[data-qa="message_input"]', 'Slack message input'),
  ('gmail', 'div[role="button"][aria-label*="Compose"]', 'Gmail compose button'),
  ('gmail', 'textarea[name="to"]', 'Gmail recipient input'),
  ('github', 'button[data-testid="submit-button"]', 'GitHub submit button'),
  ('github', 'input[name="title"]', 'GitHub title input')
ON CONFLICT DO NOTHING;

COMMENT ON TABLE browser_selector_registry IS 'V6 predefined selector templates per system (no free-form CSS)';
