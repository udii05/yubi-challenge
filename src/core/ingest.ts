import type { CallRecord } from "./types";
import { hashTranscript } from "./evidence/hash";
import { normalizeGenericCall } from "../adapters/generic";

/**
 * Canonicalise any supported ingest shape into a CallRecord. Adapters own the
 * provider-specific fields; the audit engine only sees this shape.
 */
export function toCallRecord(input: unknown): CallRecord {
  const record = input as Record<string, unknown>;
  if (record && Array.isArray(record.turns) && typeof record.id === "string") {
    const call = input as CallRecord;
    return {
      ...call,
      provider: call.provider ?? call.source ?? "batch",
      providerExecutionId: call.providerExecutionId ?? call.bolnaExecutionId ?? null,
      transcriptHash: call.transcriptHash ?? hashTranscript(call.turns),
      status: call.status ?? "completed",
      source: call.source ?? "batch",
    };
  }

  const normalized = normalizeGenericCall(input);
  return {
    id: normalized.executionId ?? `ingest-${Date.now()}`,
    bolnaExecutionId: null,
    providerExecutionId: normalized.executionId,
    provider: normalized.provider,
    campaignId: normalized.campaignId ?? "batch",
    contactId: normalized.contactId,
    agentId: normalized.agentId,
    startedAt: normalized.startedAt,
    durationMs: normalized.durationMs,
    status: normalized.status,
    turns: normalized.turns,
    recordingUrl: normalized.recordingUrl,
    transcriptHash: hashTranscript(normalized.turns),
    source: "batch",
    costInr: null,
    auditedAt: null,
    engine: null,
    degraded: false,
  };
}
