import { createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { generateCall, makeCall, type CallFamily } from "../core/corpus/generator";
import { arg, intArg } from "./args";

const FAMILIES: CallFamily[] = [
  "clean",
  "clean_negated",
  "threat",
  "third_party",
  "no_disclosure",
  "abuse",
  "optout_pressure",
  "pii_request",
  "implied_threat",
  "code_mixed",
];

async function main(): Promise<void> {
  const count = intArg("count", 1000);
  const seed = intArg("seed", 42);
  const out = arg("out", path.join("data", "sample", "calls.jsonl"))!;
  const family = arg("family") as CallFamily | undefined;
  if (family && !FAMILIES.includes(family)) {
    throw new Error(`Unknown family ${family}. Use one of: ${FAMILIES.join(", ")}`);
  }

  await fs.mkdir(path.dirname(out), { recursive: true });
  const stream = createWriteStream(out, { encoding: "utf8" });
  for (let index = 0; index < count; index += 1) {
    const call = family
      ? makeCall(`sim-${String(index).padStart(6, "0")}`, family)
      : generateCall(index, seed);
    stream.write(`${JSON.stringify(call)}\n`);
  }
  await new Promise<void>((resolve, reject) => {
    stream.end(() => resolve());
    stream.on("error", reject);
  });
  console.log(`generated ${count} calls (seed=${seed}${family ? `, family=${family}` : ""}) -> ${out}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
