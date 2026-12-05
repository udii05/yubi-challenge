import { NextResponse } from "next/server";
import { readBenchmark } from "@/lib/benchmarks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const benchmark = readBenchmark();
  if (!benchmark) {
    return NextResponse.json(
      { error: "not_run", message: "Run `npm run bench -- --count 100000` first." },
      { status: 404 },
    );
  }
  return NextResponse.json(benchmark);
}
