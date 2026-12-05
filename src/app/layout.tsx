import type { Metadata } from "next";
import "./globals.css";
import { Brand, NavLinks } from "@/components/nav";
import { Badge } from "@/components/ui";
import { hasApiKey } from "@/lib/judge";
import { bolnaConfigured } from "@/lib/bolna";
import { readDb } from "@/lib/store";
import { readBenchmark } from "@/lib/benchmarks";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pramaan 2.0 — voice safety invariants",
  description:
    "Invariant verification for autonomous voice agents at 100,000 calls a day. Built on Pramaan, Top 50 at the Symphony Bolna Hackathon.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const db = await readDb();
  const benchmark = readBenchmark();
  const mode = db.settings?.judgeMode ?? "heuristic";
  const engine =
    mode === "heuristic"
      ? "Heuristic floor"
      : hasApiKey()
        ? "Semantic layer"
        : "Semantic (no key)";
  const bolna = bolnaConfigured() ? "Bolna adapter live" : "Adapters offline";
  const invariantPass = benchmark
    ? benchmark.invariants.filter((entry) => entry.ok).length
    : 0;
  const invariantTotal = benchmark?.invariants.length ?? 10;
  const invariantsGreen = benchmark ? invariantPass === invariantTotal : false;

  return (
    <html lang="en">
      <body>
        <div className="app-shell">
          <header className="topbar no-print">
            <div className="topbar-brand">
              <Brand />
            </div>
            <nav className="topbar-nav" aria-label="Main navigation">
              <NavLinks />
            </nav>
            <div className="topbar-status">
              <span className="status-dot" />
              <span className="hidden font-mono text-[9px] uppercase tracking-[0.08em] text-[#7d9197] xl:inline">
                100k/day proof
              </span>
              <Badge tone={invariantsGreen ? "success" : benchmark ? "warning" : "muted"}>
                {benchmark ? `${invariantPass}/${invariantTotal} invariants` : "invariants not run"}
              </Badge>
              <Badge tone={mode !== "heuristic" && hasApiKey() ? "info" : "muted"}>{engine}</Badge>
              <Badge tone={bolnaConfigured() ? "success" : "muted"}>{bolna}</Badge>
            </div>
          </header>

          <main className="workspace">{children}</main>
        </div>
      </body>
    </html>
  );
}
