import { describe, it, expect } from "vitest";
import { compileIntent } from "./intentCompiler";
import { extractIntentParams } from "./params";

const ctx = {
  userId: "test",
  browserAvailable: true,
  regionCurrency: "GBP" as const,
};

describe("compileIntent acceptance", () => {
  it("Cancel my Netflix subscription ASAP -> params extract brand/netflix, urgency high; graph has confirm_commit + verify", async () => {
    const intent = "Cancel my Netflix subscription ASAP";
    const params = extractIntentParams(intent, "GBP", "COMMERCE");
    expect(params.brandHint?.toLowerCase()).toBe("netflix");
    expect(params.urgency).toBe("high");

    const out = await compileIntent({ intent, ctx });
    expect(out.goalType).toBe("COMMERCE");
    const nodes = out.graph.nodes;
    expect(nodes.some((n) => n.type === "confirm_commit")).toBe(true);
    expect(nodes.some((n) => n.type === "verify")).toBe(true);
    expect(out.params?.brandHint?.toLowerCase()).toBe("netflix");
    expect(out.params?.urgency).toBe("high");
  });

  it("Contact support for Adobe billing issue -> support template with fallback search for adobe", async () => {
    const intent = "Contact support for Adobe billing issue, open a ticket";
    const out = await compileIntent({ intent, ctx });
    expect(out.goalType).toBe("SUPPORT");
    const nodes = out.graph.nodes;
    const searchNode = nodes.find((n) => {
      const q = String((n.toolInput as Record<string, unknown>)?.query ?? "");
      return q.includes("adobe") || q.includes("contact support ticket");
    });
    expect(searchNode).toBeDefined();
    expect(out.params?.brandHint?.toLowerCase()).toBe("adobe");
  });

  it("Post this video to TikTok without attachment -> ask_user for file path required", async () => {
    const intent = "Post this video to TikTok";
    const out = await compileIntent({ intent, ctx });
    expect(out.goalType).toBe("CONTENT");
    const nodes = out.graph.nodes;
    const askFile = nodes.find(
      (n) =>
        n.type === "ask_user" &&
        (n.input as { expected?: { fields?: { key: string }[] } })?.expected?.fields?.some((f) => f.key === "filePath")
    );
    expect(askFile).toBeDefined();
    const expected = (askFile?.input as { expected?: { fields?: { key: string; label: string; type: string; required?: boolean }[] } })?.expected;
    expect(expected?.fields?.some((f) => f.key === "filePath")).toBe(true);
    const filePathField = expected?.fields?.find((f) => f.key === "filePath");
    expect(filePathField?.type).toBe("filePath");
    expect(filePathField?.required).toBe(true);
    const uploadNode = nodes.find(
      (n) => (n.toolInput as Record<string, unknown>)?.filePath === "__prev:filePath" || (n.tool === "browser.uploadFile" && (n.toolInput as Record<string, unknown>)?.filePath)
    );
    expect(uploadNode).toBeDefined();
    expect((uploadNode?.toolInput as Record<string, unknown>)?.filePath).toBe("__prev:filePath");
    expect((uploadNode?.dependsOn ?? []).includes(askFile!.id)).toBe(true);
  });
});
