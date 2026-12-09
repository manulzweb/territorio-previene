import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { Roles, Session, UserSession } from "@thallesp/nestjs-better-auth";
import { ingestionError } from "./ingestion.errors.js";
import { IngestionsService } from "./ingestions.service.js";

/** Multipart fields of `createIngestion` (contract v1.0.0); the files themselves keep the challenge names. */
const FIELDS = ["properties", "households", "zones"] as const;
type UploadField = (typeof FIELDS)[number];
type Uploads = Partial<Record<UploadField, Express.Multer.File[]>>;

const MAX_TEXT = 2000;
const EXTENSIONS: Record<UploadField, RegExp> = { properties: /\.csv$/i, households: /\.csv$/i, zones: /\.(geo)?json$/i };

/** Optional free text from the body: a string of at most MAX_TEXT characters (audit M-04). */
function optionalText(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string" || value.length > MAX_TEXT) {
    throw ingestionError("VALIDATION_ERROR", `${field} debe ser texto de máximo ${MAX_TEXT} caracteres`, { field });
  }
  return value;
}

@Roles(["admin"])
@Controller("api")
export class IngestionsController {
  constructor(private readonly svc: IngestionsService) {}

  @Post("ingestions")
  @HttpCode(202)
  @UseInterceptors(
    FileFieldsInterceptor(FIELDS.map((name) => ({ name, maxCount: 1 })),
      { limits: { fileSize: 25 * 1024 * 1024, files: 3, fields: 10, fieldSize: 64 * 1024 } }),
  )
  create(@UploadedFiles() files: Uploads | undefined, @Session() s: UserSession) {
    const missing = FIELDS.filter((k) => !files?.[k]?.[0]);
    if (missing.length) throw ingestionError("VALIDATION_ERROR", `Faltan archivos: ${missing.join(", ")}`, { missing });
    const invalid = FIELDS.filter((k) => !EXTENSIONS[k].test(files![k]![0].originalname));
    if (invalid.length) throw ingestionError("VALIDATION_ERROR", `Extensión no permitida en: ${invalid.join(", ")}`, { invalid });
    return this.svc.create(s.user.id, {
      properties: files!.properties![0].buffer, households: files!.households![0].buffer, zones: files!.zones![0].buffer,
    });
  }

  @Get("ingestions")
  list() { return this.svc.list(); }

  @Get("ingestions/:ingestionId")
  get(@Param("ingestionId", ParseUUIDPipe) id: string) { return this.svc.get(id); }

  @Get("ingestions/:ingestionId/errors")
  errors(@Param("ingestionId", ParseUUIDPipe) id: string) { return this.svc.errors(id); }

  @Post("ingestions/:ingestionId/publish")
  @HttpCode(200)
  publish(@Param("ingestionId", ParseUUIDPipe) id: string, @Body() b: { confirm?: unknown; justification?: unknown } | undefined,
    @Session() s: UserSession) {
    return this.svc.publish(id, s.user.id, b?.confirm === true, optionalText(b?.justification, "justification"));
  }

  @Post("ingestions/:ingestionId/reject")
  @HttpCode(200)
  reject(@Param("ingestionId", ParseUUIDPipe) id: string, @Body() b: { reason?: unknown } | undefined, @Session() s: UserSession) {
    return this.svc.reject(id, s.user.id, optionalText(b?.reason, "reason") ?? "");
  }

  @Post("ingestions/:ingestionId/restore")
  @HttpCode(200)
  restore(@Param("ingestionId", ParseUUIDPipe) id: string, @Session() s: UserSession) {
    return this.svc.restore(id, s.user.id);
  }

  @Post("ingestions/:ingestionId/risk-preview")
  @HttpCode(200)
  riskPreview(@Param("ingestionId", ParseUUIDPipe) id: string, @Session() s: UserSession) {
    return this.svc.riskPreview(id, s.user.id);
  }

  @Delete("ingestions/:ingestionId")
  @HttpCode(204)
  async remove(@Param("ingestionId", ParseUUIDPipe) id: string, @Session() s: UserSession): Promise<void> {
    await this.svc.remove(id, s.user.id);
  }

  @Get("admin/kpis")
  kpis() { return this.svc.kpis(); }
}
