import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Append-only evidence log. This is the scale seam: 100k calls/day is a small
 * append workload, and the log can be partitioned by day and shipped to S3 or
 * ClickHouse without changing the audit engine. The JSON store is only the
 * control-plane cache used by the console.
 */
export class JsonlEvidenceLog {
  constructor(private readonly filePath: string) {}

  async append(record: unknown): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.appendFile(this.filePath, `${JSON.stringify(record)}\n`, "utf8");
  }

  async readAll<T = unknown>(): Promise<T[]> {
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      return raw
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => JSON.parse(line) as T);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }

  filePathValue(): string {
    return this.filePath;
  }
}
