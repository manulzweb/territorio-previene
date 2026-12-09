import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { Roles, Session, UserSession } from "@thallesp/nestjs-better-auth";
import { IngestasService } from "./ingestas.service.js";

type Archivos = Record<"inmuebles" | "hogares" | "zonas", Express.Multer.File[] | undefined>;

@Roles(["admin"])
@Controller("api")
export class IngestasController {
  constructor(private readonly svc: IngestasService) {}

  @Post("ingestas")
  @UseInterceptors(
    FileFieldsInterceptor(
      [{ name: "inmuebles", maxCount: 1 }, { name: "hogares", maxCount: 1 }, { name: "zonas", maxCount: 1 }],
      { limits: { fileSize: 25 * 1024 * 1024, files: 3 } },
    ),
  )
  crear(@UploadedFiles() files: Archivos, @Session() s: UserSession) {
    const falta = (["inmuebles", "hogares", "zonas"] as const).filter((k) => !files?.[k]?.[0]);
    if (falta.length) throw new BadRequestException(`Faltan archivos: ${falta.join(", ")}`);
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
  publicar(@Param("id", ParseUUIDPipe) id: string, @Body() b: { confirmar?: boolean; justificacion?: string }, @Session() s: UserSession) {
    return this.svc.publicar(id, s.user.id, b?.confirmar === true, b?.justificacion);
  }

  @Post("ingestas/:id/rechazar")
  @HttpCode(200)
  rechazar(@Param("id", ParseUUIDPipe) id: string, @Body() b: { motivo?: string }, @Session() s: UserSession) {
    return this.svc.rechazar(id, s.user.id, b?.motivo ?? "");
  }

  @Post("ingestas/:id/restaurar")
  @HttpCode(200)
  restaurar(@Param("id", ParseUUIDPipe) id: string, @Session() s: UserSession) {
    return this.svc.restaurar(id, s.user.id);
  }

  @Get("admin/kpis")
  kpis() { return this.svc.kpis(); }
}
