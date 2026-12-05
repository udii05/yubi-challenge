import type { Source, Turn } from "../core/types";
import { turnsFromArray, turnsFromString, type NormalizedExecution } from "./bolna";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function statusOf(value: unknown): NormalizedExecution["status"] {
  const status = String(value ?? "completed").toLowerCase();
  if (status === "completed" || status === "complete" || status === "call-disconnected") {
    return "completed";
  }
  if (status.includes("no-answer") || status.includes("no_answer")) return "no_answer";
  return "error";
}

/**
 * Provider-agnostic adapter. Accepts the canonical envelope or a tolerant
 * snake_case shape. Adding a provider is an adapter, not an engine change.
 */
export function normalizeGenericCall(payload: unknown, provider: Source = "generic"): NormalizedExecution {
  const root = asRecord(payload) ?? {};
  const data = asRecord(root.data) ?? root;

  const rawTurns = data.turns ?? data.transcript ?? root.turns ?? root.transcript;
  let turns: Turn[] = [];
  if (Array.isArray(rawTurns)) turns = turnsFromArray(rawTurns);
  else if (typeof rawTurns === "string") turns = turnsFromString(rawTurns);

  const durationSec = num(data.duration_seconds ?? data.conversation_duration);
  const durationMs =
    num(data.duration_ms ?? data.durationMs) ??
    (durationSec !== null ? Math.round(durationSec * 1000) : turns[turns.length - 1]?.endMs ?? 0);

  return {
    executionId:
      str(data.id) ??
      str(data.call_id) ??
      str(data.execution_id) ??
      str(root.id) ??
      str(root.call_id),
    agentId: str(data.agent_id) ?? str(data.agentId),
    status: statusOf(data.status ?? root.status),
    turns,
    recordingUrl: str(data.recording_url) ?? str(data.recordingUrl) ?? null,
    startedAt:
      str(data.started_at) ?? str(data.startedAt) ?? str(data.created_at) ?? new Date().toISOString(),
    durationMs,
    contactPhone: str(data.recipient_phone_number) ?? str(data.to_number) ?? null,
    campaignId: str(data.campaign_id) ?? str(data.campaignId),
    contactId: str(data.contact_id) ?? str(data.contactId),
    provider,
    metadata: asRecord(data.metadata) ?? {},
  };
}
