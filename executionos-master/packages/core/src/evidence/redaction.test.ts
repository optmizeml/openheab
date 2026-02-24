import { describe, it, expect } from "vitest";
import { redactText, redactMetadata } from "./redaction";

describe("redactText", () => {
  it("redacts emails", () => {
    const { redacted, redactions } = redactText("Contact me at alice@example.com or bob@test.co.uk");
    expect(redacted).toContain("[REDACTED_EMAIL]");
    expect(redacted).not.toContain("alice@example.com");
    expect(redactions.some((r) => r.type === "EMAIL" && r.count >= 1)).toBe(true);
  });

  it("redacts phone numbers", () => {
    const { redacted } = redactText("Call +1-555-123-4567 or 555.999.8888");
    expect(redacted).toContain("[REDACTED_PHONE]");
    expect(redacted).not.toMatch(/\+1-555-123-4567/);
  });

  it("redacts credit card-like sequences", () => {
    const { redacted } = redactText("Card 4111-1111-1111-1111 or 4242424242424242");
    expect(redacted).toContain("[REDACTED_CARD]");
    expect(redacted).not.toContain("4111-1111-1111-1111");
  });

  it("redacts bearer and token-like strings", () => {
    const { redacted } = redactText("Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.xxx");
    expect(redacted).toContain("[REDACTED_TOKEN]");
    expect(redacted).not.toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
  });

  it("returns empty redactions for empty string", () => {
    const { redacted, redactions } = redactText("");
    expect(redacted).toBe("");
    expect(redactions).toEqual([]);
  });
});

describe("redactMetadata", () => {
  it("minimal: removes textSample and domSample", () => {
    const meta = {
      url: "https://example.com",
      title: "Page",
      timestamp: "2025-01-01T00:00:00Z",
      textSample: "Some body text with email user@test.com",
      domSample: "<html><body>secret</body></html>",
      detectedBlockers: { captcha: false, loginRequired: false, rateLimited: false, blocked: false, signals: [] },
    };
    const out = redactMetadata(meta, "minimal");
    expect(out.url).toBe(meta.url);
    expect(out.title).toBe(meta.title);
    expect(out.textSample).toBeUndefined();
    expect(out.domSample).toBeUndefined();
    expect(out.detectedBlockers).toEqual(meta.detectedBlockers);
  });

  it("standard: keeps redacted textSample, drops domSample", () => {
    const meta = {
      url: "https://example.com",
      textSample: "Email me at alice@example.com",
      domSample: "<div>secret</div>",
    };
    const out = redactMetadata(meta, "standard");
    expect(out.url).toBe(meta.url);
    expect(out.textSample).toContain("[REDACTED_EMAIL]");
    expect(out.textSample).not.toContain("alice@example.com");
    expect(out.domSample).toBeUndefined();
  });

  it("full: keeps both redacted textSample and domSample", () => {
    const meta = {
      url: "https://example.com",
      textSample: "Call 555-123-4567",
      domSample: "<input value=\"555-999-8888\">",
    };
    const out = redactMetadata(meta, "full");
    expect(out.textSample).toContain("[REDACTED_PHONE]");
    expect(out.domSample).toBeDefined();
    expect((out.domSample as string)).toContain("[REDACTED_PHONE]");
  });

  it("replaces secret-like keys with [REDACTED]", () => {
    const meta = { authorization: "Bearer secret123", cookie: "session=abc" };
    const out = redactMetadata(meta, "standard");
    expect(out.authorization).toBe("[REDACTED]");
    expect(out.cookie).toBe("[REDACTED]");
  });
});
