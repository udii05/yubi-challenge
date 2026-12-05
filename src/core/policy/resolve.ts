import type { PolicyPack, PolicyRule } from "../types";
import { compilePolicy, type CompiledPolicy } from "./compiler";

function inlinePack(rules: PolicyRule[]): PolicyPack {
  return {
    id: "inline",
    name: "Inline policy",
    version: "inline",
    owner: "inline",
    createdAt: new Date(0).toISOString(),
    disclaimer: "Inline policy supplied by caller.",
    rules,
  };
}

export function resolveCompiledPolicy(
  input: PolicyRule[] | PolicyPack | CompiledPolicy,
): CompiledPolicy {
  if (input && typeof input === "object" && "pack" in input && "configHash" in input) {
    return input as CompiledPolicy;
  }
  if (input && typeof input === "object" && "rules" in input && "version" in input) {
    return compilePolicy(input as PolicyPack);
  }
  return compilePolicy(inlinePack(input as PolicyRule[]));
}
