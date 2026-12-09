import { Injectable } from "@nestjs/common";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parse } from "csv-parse/sync";
import type { QualityReport } from "./quality-report.js";

export interface PipelineFiles { properties: Buffer; households: Buffer; zones: Buffer }

export interface PipelineResult {
  report: QualityReport;
  /** Clean rows. Keys are still the challenge source columns (NAMING.md §8: translated at the SQL columns). */
  properties: Record<string, string>[];
  households: Record<string, string>[];
}

/** Runs the Python Data Quality Pipeline (api/pipeline/) as a child process (D-028). */
@Injectable()
export class PipelineRunner {
  private readonly python = process.env.PIPELINE_PYTHON ?? "python3";
  private readonly src = resolve(process.env.PIPELINE_SRC ?? join(process.cwd(), "pipeline", "src"));

  /** Minimal environment: the child parses uploaded files and must never see API secrets (audit M-03). */
  private childEnv(): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = { PYTHONPATH: this.src, LANG: "C.UTF-8", PYTHONIOENCODING: "utf-8" };
    for (const key of ["PATH", "TMPDIR", "TEMP", "TMP", "SYSTEMROOT"]) {
      if (process.env[key] !== undefined) env[key] = process.env[key];
    }
    return env;
  }

  async run(files: PipelineFiles): Promise<PipelineResult> {
    const dir = await mkdtemp(join(tmpdir(), "tp-ingestion-"));
    try {
      // The pipeline reads the official challenge file names (input data, not code).
      await writeFile(join(dir, "inmuebles.csv"), files.properties);
      await writeFile(join(dir, "hogares.csv"), files.households);
      await writeFile(join(dir, "zonas_amenaza.geojson"), files.zones);
      const out = join(dir, "out");
      await new Promise<void>((ok, fail) =>
        execFile(
          this.python,
          ["-m", "territorio.pipeline", dir, "--out", out],
          { env: this.childEnv(), timeout: 120_000, maxBuffer: 10 * 1024 * 1024 },
          (err, _o, stderr) => (err ? fail(new Error(`Pipeline failed: ${stderr || err.message}`)) : ok()),
        ),
      );
      const read = async (n: string) => readFile(join(out, n), "utf8");
      const csv = (s: string) => parse(s, { columns: true, skip_empty_lines: true, bom: true }) as Record<string, string>[];
      return {
        report: JSON.parse(await read("quality_report.json")) as QualityReport,
        properties: csv(await read("inmuebles_limpios.csv")),
        households: csv(await read("hogares_limpios.csv")),
      };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
