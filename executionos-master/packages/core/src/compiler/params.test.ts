import { describe, it, expect } from "vitest";
import { extractIntentParams } from "./params";
import type { GoalType } from "./types";

describe("extractIntentParams", () => {
  const defaultCurrency = "GBP" as const;

  it("extracts brand and domain from Netflix intent", () => {
    const p = extractIntentParams("Cancel my Netflix subscription", defaultCurrency, "COMMERCE");
    expect(p.brandHint?.toLowerCase()).toBe("netflix");
    expect(p.domainHint).toBeDefined();
    expect(p.goalType).toBe("COMMERCE");
  });

  it("extracts urgency high from ASAP", () => {
    const p = extractIntentParams("Cancel my Netflix subscription ASAP", defaultCurrency, "COMMERCE");
    expect(p.urgency).toBe("high");
  });

  it("extracts urgency high from urgent/today", () => {
    expect(extractIntentParams("Do this today", defaultCurrency, "RESEARCH").urgency).toBe("high");
    expect(extractIntentParams("Urgent: contact support", defaultCurrency, "SUPPORT").urgency).toBe("high");
  });

  it("extracts urgency low from whenever", () => {
    const p = extractIntentParams("Cancel subscription whenever", defaultCurrency, "COMMERCE");
    expect(p.urgency).toBe("low");
  });

  it("extracts budget from under £20 / max $50", () => {
    const p1 = extractIntentParams("Book something under £20", defaultCurrency, "SCHEDULING");
    expect(p1.budget?.currency).toBe("GBP");
    expect(p1.budget?.max).toBe(20);

    const p2 = extractIntentParams("Spend max $50 on ads", defaultCurrency, "COMMUNICATION");
    expect(p2.budget?.currency).toBe("USD");
    expect(p2.budget?.max).toBe(50);
  });

  it("extracts account email when present", () => {
    const p = extractIntentParams("Send report to john@example.com", defaultCurrency, "COMMUNICATION");
    expect(p.accountEmailHint).toBe("john@example.com");
  });

  it("extracts tone firm/friendly", () => {
    expect(extractIntentParams("Send a firm email", defaultCurrency, "COMMUNICATION").messageTone).toBe("firm");
    expect(extractIntentParams("Friendly follow-up", defaultCurrency, "COMMUNICATION").messageTone).toBe("friendly");
  });

  it("extracts keywords and caps at 12", () => {
    const p = extractIntentParams("Cancel Netflix subscription and get refund for billing issue", defaultCurrency, "COMMERCE");
    expect(p.keywords?.length).toBeLessThanOrEqual(12);
    expect(p.keywords).toContain("cancel");
    expect(p.keywords).toContain("netflix");
    expect(p.keywords).toContain("subscription");
  });

  it("extracts Adobe for support template", () => {
    const p = extractIntentParams("Contact support for Adobe billing issue, open a ticket", defaultCurrency, "SUPPORT");
    expect(p.brandHint?.toLowerCase()).toBe("adobe");
    expect(p.domainHint).toBeDefined();
  });

  it("timeWindow tomorrow", () => {
    const ref = new Date("2025-02-10T12:00:00Z");
    const p = extractIntentParams("Schedule meeting tomorrow", defaultCurrency, "SCHEDULING", ref);
    expect(p.timeWindow?.earliestISO).toBe("2025-02-11");
    expect(p.timeWindow?.latestISO).toBe("2025-02-11");
  });

  it("CONTENT: extracts filePath from /path/ or file: or upload name", () => {
    const p1 = extractIntentParams("Post /tmp/video.mp4 to TikTok", defaultCurrency, "CONTENT");
    expect(p1.attachments?.[0]?.filePath).toBe("/tmp/video.mp4");

    const p2 = extractIntentParams("Upload file: ./my-video.mov to LinkedIn", defaultCurrency, "CONTENT");
    expect(p2.attachments?.[0]?.filePath).toBe("./my-video.mov");

    const p3 = extractIntentParams("Post this video to TikTok", defaultCurrency, "CONTENT");
    expect(p3.attachments).toBeUndefined();

    const p4 = extractIntentParams("Upload clip.mp4 to Twitter", defaultCurrency, "CONTENT");
    expect(p4.attachments?.[0]?.name).toBe("clip.mp4");
  });
});
