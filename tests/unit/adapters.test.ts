import { describe, expect, it } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { normalizeGenericCall } from "@/adapters/generic";
import { parseJsonl, streamJsonl, toJsonl } from "@/adapters/jsonl";
import { turnsFromString } from "@/adapters/bolna";

describe("generic adapter", () => {
  it("normalises a snake_case payload", () => {
    const normalized = normalizeGenericCall({
      call_id: "generic-1",
      status: "completed",
      started_at: "2026-12-01T00:00:00.000Z",
      duration_ms: 3000,
      campaign_id: "campaign-1",
      contact_id: "contact-1",
      agent_id: "agent-1",
      recording_url: "https://example.com/recording.mp3",
      turns: [
        { role: "assistant", text: "Namaste, main AI hoon.", start_ms: 0, end_ms: 1200 },
        { role: "customer", text: "Haan boliye.", start_ms: 1200, end_ms: 2200 },
      ],
    });

    expect(normalized.executionId).toBe("generic-1");
    expect(normalized.provider).toBe("generic");
    expect(normalized.turns).toHaveLength(2);
    expect(normalized.turns[0].role).toBe("agent");
    expect(normalized.turns[1].role).toBe("user");
    expect(normalized.campaignId).toBe("campaign-1");
    expect(normalized.recordingUrl).toContain("recording.mp3");
  });

  it("accepts a transcript string", () => {
    const normalized = normalizeGenericCall({
      call_id: "generic-2",
      transcript: "agent: Namaste\nuser: Haan",
    });
    expect(normalized.turns.map((turn) => turn.role)).toEqual(["agent", "user"]);
  });
});

describe("JSONL adapter", () => {
  it("round-trips JSONL", () => {
    const values = [{ a: 1 }, { b: 2 }];
    expect(parseJsonl(toJsonl(values))).toEqual(values);
  });

  it("streams a JSONL file", async () => {
    const file = path.join(os.tmpdir(), `pramaan-jsonl-${Date.now()}.jsonl`);
    await fs.writeFile(file, '{"a":1}\n{"b":2}\n', "utf8");
    const out: { a?: number; b?: number }[] = [];
    for await (const item of streamJsonl<{ a?: number; b?: number }>(file)) out.push(item);
    await fs.rm(file, { force: true });
    expect(out).toEqual([{ a: 1 }, { b: 2 }]);
  });
});

describe("Bolna transcript parser", () => {
  it("parses role-prefixed lines", () => {
    const turns = turnsFromString("assistant: Namaste\nuser: Haan\nassistant: Theek hai");
    expect(turns).toHaveLength(3);
    expect(turns[0].role).toBe("agent");
    expect(turns[1].role).toBe("user");
  });
});
