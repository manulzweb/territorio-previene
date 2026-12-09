import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { NotificacionesService } from "./notificaciones.service.js";

@Controller("api/notificaciones")
export class NotificacionesController {
  constructor(private readonly notificaciones: NotificacionesService) {}

  @Get()
  @Roles(["admin", "planificador"])
  listar() { return this.notificaciones.listar(); }

  @Post()
  @Roles(["planificador"])
  crear(@Body() body: Record<string, unknown> | undefined) {
    const { id_zona, canal, tipo } = body ?? {};
    if (typeof id_zona !== "string" || !id_zona.trim() || (canal !== "sms" && canal !== "whatsapp")
      || (tipo !== "alerta_zona" && tipo !== "mensaje_hogares")) {
      throw new BadRequestException("Se requieren zona, canal y tipo válidos");
    }
    return this.notificaciones.crear({ id_zona, canal, tipo });
  }

  @Post(":id/aprobar")
  @HttpCode(202)
  @Roles(["planificador"])
  aprobar(@Param("id", ParseUUIDPipe) id: string, @Session() sesion: UserSession) {
    return this.notificaciones.aprobar(id, sesion.user.id);
  }
}
