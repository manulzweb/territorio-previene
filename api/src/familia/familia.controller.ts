import { BadRequestException, Body, Controller, Get, Header, Headers, HttpCode, Post } from "@nestjs/common";
import { Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { FamiliaService } from "./familia.service.js";

@Controller("api/familia")
@Roles(["familia"])
export class FamiliaController {
  constructor(private readonly familia: FamiliaService) {}

  @Get("ficha")
  @Header("Cache-Control", "no-store")
  ficha(@Session() sesion: UserSession, @Headers("x-invitacion-familia") token?: string) {
    return this.familia.consultar(sesion.user.id, token);
  }

  @Post("consentimiento")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  consentimiento(@Session() sesion: UserSession, @Headers("x-invitacion-familia") token: string | undefined,
    @Body() body: Record<string, unknown> | undefined) {
    const { canal, acepta } = body ?? {};
    if ((canal !== "sms" && canal !== "whatsapp") || typeof acepta !== "boolean") {
      throw new BadRequestException("Indica un canal válido y si aceptas recibir notificaciones");
    }
    return this.familia.consultar(sesion.user.id, token, { canal, acepta });
  }
}
