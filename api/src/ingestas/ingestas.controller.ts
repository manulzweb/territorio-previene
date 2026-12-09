import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { Roles, Session, UserSession } from "@thallesp/nestjs-better-auth";
import { IngestasService } from "./ingestas.service.js";

type Archivos = Record<"inmuebles" | "hogares" | "zonas", Express.Multer.File[] | undefined>;

const MAX_TEXT = 2000;
const EXTENSIONS: Record<keyof Archivos, RegExp> = { inmuebles: /\.csv$/i, hogares: /\.csv$/i, zonas: /\.(geo)?json$/i };

/** Optional free text from the body: must be a string of at most MAX_TEXT characters (audit M-04). */
function optionalText(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string" || value.length > MAX_TEXT) {
    throw new BadRequestException(`${field} debe ser texto de máximo ${MAX_TEXT} caracteres`);
  }
  return value;
}

@Roles(["admin"])
@Controller("api")
export class IngestasController {
  constructor(private readonly svc: IngestasService) {}

  @Post("ingestas")
  @UseInterceptors(
    FileFieldsInterceptor(
      [{ name: "inmuebles", maxCount: 1 }, { name: "hogares", maxCount: 1 }, { name: "zonas", maxCount: 1 }],
      { limits: { fileSize: 25 * 1024 * 1024, files: 3, fields: 10, fieldSize: 64 * 1024 } },
    ),
  )
  crear(@UploadedFiles() files: Archivos, @Session() s: UserSession) {
    const falta = (["inmuebles", "hogares", "zonas"] as const).filter((k) => !files?.[k]?.[0]);
    if (falta.length) throw new BadRequestException(`Faltan archivos: ${falta.join(", ")}`);
    const invalidos = (["inmuebles", "hogares", "zonas"] as const).filter((k) => !EXTENSIONS[k].test(files[k]![0].originalname));
    if (invalidos.length) throw new BadRequestException(`Extensión no permitida en: ${invalidos.join(", ")}`);
    return this.svc.crear(s.user.id, { inmuebles: files.inmuebles![0].buffer, hogares: files.hogares![0].buffer, zonas: files.zonas![0].buffer });
  }

  @Get("ingestas")
  listar() { return this.svc.listar(); }

  @Get("ingestas/:id")
  obtener(@Param("id", ParseUUIDPipe) id: string) { return this.svc.obtener(id); }

  @Get("ingestas/:id/errores")
  errores(@Param("id", ParseUUIDPipe) id: string) { return this.svc.errores(id); }

  @Post("ingestas/:id/publicar")
  @HttpCode(200)
  publicar(@Param("id", ParseUUIDPipe) id: string, @Body() b: { confirmar?: unknown; justificacion?: unknown } | undefined, @Session() s: UserSession) {
    return this.svc.publicar(id, s.user.id, b?.confirmar === true, optionalText(b?.justificacion, "justificacion"));
  }

  @Post("ingestas/:id/rechazar")
  @HttpCode(200)
  rechazar(@Param("id", ParseUUIDPipe) id: string, @Body() b: { motivo?: unknown } | undefined, @Session() s: UserSession) {
    return this.svc.rechazar(id, s.user.id, optionalText(b?.motivo, "motivo") ?? "");
  }

  @Post("ingestas/:id/restaurar")
  @HttpCode(200)
  restaurar(@Param("id", ParseUUIDPipe) id: string, @Session() s: UserSession) {
    return this.svc.restaurar(id, s.user.id);
  }

  @Get("admin/kpis")
  kpis() { return this.svc.kpis(); }
}
