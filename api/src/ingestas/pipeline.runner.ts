import { Injectable } from "@nestjs/common";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parse } from "csv-parse/sync";

export interface ResultadoPipeline {
  reporte: { resumen: Record<string, number>; pasos: Array<Record<string, unknown>> };
  inmuebles: Record<string, string>[];
  hogares: Record<string, string>[];
}

/** Ejecuta el Data Quality Pipeline Python (api/pipeline/) como proceso hijo (D-028). */
@Injectable()
export class PipelineRunner {
  private readonly python = process.env.PIPELINE_PYTHON ?? "python3";
  private readonly src = resolve(process.env.PIPELINE_SRC ?? join(process.cwd(), "pipeline", "src"));

  async ejecutar(f: { inmuebles: Buffer; hogares: Buffer; zonas: Buffer }): Promise<ResultadoPipeline> {
    const dir = await mkdtemp(join(tmpdir(), "tp-ingesta-"));
    try {
      await writeFile(join(dir, "inmuebles.csv"), f.inmuebles);
      await writeFile(join(dir, "hogares.csv"), f.hogares);
      await writeFile(join(dir, "zonas_amenaza.geojson"), f.zonas);
      const out = join(dir, "salida");
      await new Promise<void>((ok, fail) =>
        execFile(
          this.python,
          ["-m", "territorio.pipeline", dir, "--out", out],
          { env: { ...process.env, PYTHONPATH: this.src }, timeout: 120_000, maxBuffer: 10 * 1024 * 1024 },
          (err, _o, stderr) => (err ? fail(new Error(`Pipeline falló: ${stderr || err.message}`)) : ok()),
        ),
      );
      const leer = async (n: string) => readFile(join(out, n), "utf8");
      const csv = (s: string) => parse(s, { columns: true, skip_empty_lines: true, bom: true }) as Record<string, string>[];
      return {
        reporte: JSON.parse(await leer("reporte_calidad.json")),
        inmuebles: csv(await leer("inmuebles_limpios.csv")),
        hogares: csv(await leer("hogares_limpios.csv")),
      };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
