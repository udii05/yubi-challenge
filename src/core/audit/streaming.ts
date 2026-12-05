import type { AuditResult, CallRecord, PolicyPack, PolicyRule, Turn } from "../types";
import type { CompiledPolicy } from "../policy/compiler";
import { auditDeterministic } from "../audit";

type PolicyInput = PolicyRule[] | PolicyPack | CompiledPolicy;

/**
 * Incremental auditor for the live monitor. It re-audits the accumulated prefix
 * on every turn, which is O(n^2) in turns but keeps the strongest correctness
 * property: streaming output is exactly the batch output for that prefix
 * (invariant I8). Calls are short (8-30 turns), so this is the right trade-off
 * for the live path; the 100k batch path uses the single-pass scanner.
 */
export class StreamingAuditor {
  private readonly base: CallRecord;
  private turns: Turn[] = [];

  constructor(call: CallRecord, private readonly policy: PolicyInput) {
    this.base = call;
  }

  addTurn(turn: Turn): AuditResult {
    this.turns = [...this.turns, turn];
    return this.audit();
  }

  replaceTurns(turns: Turn[]): AuditResult {
    this.turns = [...turns];
    return this.audit();
  }

  finalize(): AuditResult {
    return this.audit();
  }

  getTurns(): Turn[] {
    return [...this.turns];
  }

  snapshot(): CallRecord {
    const last = this.turns[this.turns.length - 1];
    return {
      ...this.base,
      turns: this.getTurns(),
      durationMs: last?.endMs ?? 0,
    };
  }

  private audit(): AuditResult {
    return auditDeterministic(this.snapshot(), this.policy);
  }
}
