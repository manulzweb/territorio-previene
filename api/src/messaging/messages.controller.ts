import { BadRequestException, Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post,
  Query } from "@nestjs/common";
import { Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { LEVEL_COPY, RISK_LEVELS, type RiskLevel } from "./risk-copy.js";
import { MESSAGE_STATUSES, type MessageStatus } from "./message-store.js";
import { MessagesService, publicLink } from "./messages.service.js";
import { type MessageChannel, renderMessage, TEMPLATE_VERSION } from "./templates/renderer.js";

const CHANNELS: readonly MessageChannel[] = ["email", "sms", "whatsapp", "push"];
const isChannel = (value: unknown): value is MessageChannel => CHANNELS.includes(value as MessageChannel);
const isLevel = (value: unknown): value is RiskLevel => RISK_LEVELS.includes(value as RiskLevel);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller("api/messages")
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get("dashboard")
  @Header("Cache-Control", "no-store")
  @Roles(["admin", "planner", "planificador"])
  dashboard() {
    return this.messages.dashboard();
  }

  @Get()
  @Header("Cache-Control", "no-store")
  @Roles(["admin", "planner", "planificador"])
  list(@Query("status") status?: string, @Query("channel") channel?: string, @Query("dispatchId") dispatchId?: string,
    @Query("limit") limit?: string, @Query("offset") offset?: string) {
    if (status !== undefined && !MESSAGE_STATUSES.includes(status as MessageStatus)) {
      throw new BadRequestException("Estado de mensaje no válido");
    }
    if (channel !== undefined && !isChannel(channel)) throw new BadRequestException("Canal no válido");
    if (dispatchId !== undefined && !UUID.test(dispatchId)) throw new BadRequestException("Envío no válido");
    const take = Math.min(200, Math.max(1, Number.parseInt(limit ?? "50", 10) || 50));
    const skip = Math.max(0, Number.parseInt(offset ?? "0", 10) || 0);
    return this.messages.list({ status: status as MessageStatus | undefined, channel, dispatchId, limit: take, offset: skip });
  }

  @Post("dispatch")
  @HttpCode(202)
  @Roles(["admin", "planner", "planificador"])
  dispatch(@Body() body: Record<string, unknown> | undefined, @Session() session: UserSession) {
    const { zoneId, notificationId, channels, minLevel } = body ?? {};
    const zoneOk = typeof zoneId === "string" && /^[\w-]{1,40}$/.test(zoneId);
    const notificationOk = typeof notificationId === "string" && UUID.test(notificationId);
    if ((!zoneOk && !notificationOk) || (zoneId !== undefined && !zoneOk) || (notificationId !== undefined && !notificationOk)) {
      throw new BadRequestException("Indica una zona o una notificación aprobada");
    }
    if (!Array.isArray(channels) || !channels.length || !channels.every(isChannel)) {
      throw new BadRequestException("Indica al menos un canal: email, sms, whatsapp o push");
    }
    if (minLevel !== undefined && !isLevel(minLevel)) throw new BadRequestException("Nivel de riesgo no válido");
    return this.messages.dispatch({
      zoneId: zoneOk ? zoneId : undefined, notificationId: notificationOk ? notificationId : undefined,
      channels: [...new Set(channels)], minLevel,
    }, session.user.id);
  }

  @Get("templates")
  @Roles(["admin", "planner", "planificador"])
  templates() {
    return {
      version: TEMPLATE_VERSION,
      items: CHANNELS.flatMap((channel) => RISK_LEVELS.map((level) => {
        const sample = this.sample(channel, level);
        return { id: sample.templateId, channel, level, label: LEVEL_COPY[level].label, priority: LEVEL_COPY[level].priority,
          subject: sample.subject, characters: sample.html ? null : [...sample.text].length, segments: sample.segments };
      }).reverse()),
    };
  }

  @Get("templates/:channel/:level/preview")
  @Header("Cache-Control", "no-store")
  @Roles(["admin", "planner", "planificador"])
  preview(@Param("channel") channel: string, @Param("level") level: string, @Query("zoneName") zoneName?: string) {
    if (!isChannel(channel) || !isLevel(level)) throw new BadRequestException("Plantilla no disponible");
    if (zoneName !== undefined && (zoneName.length > 60 || !zoneName.trim())) throw new BadRequestException("Zona no válida");
    return { version: TEMPLATE_VERSION, ...this.sample(channel, level, zoneName?.trim()) };
  }

  @Get(":messageId")
  @Header("Cache-Control", "no-store")
  @Roles(["admin", "planner", "planificador"])
  get(@Param("messageId", ParseUUIDPipe) id: string) {
    return this.messages.get(id);
  }

  @Post(":messageId/retry")
  @HttpCode(202)
  @Roles(["admin"])
  retry(@Param("messageId", ParseUUIDPipe) id: string) {
    return this.messages.retry(id);
  }

  private sample(channel: MessageChannel, level: RiskLevel, zoneName = "Ladera Norte (ejemplo)") {
    return renderMessage(channel, level, {
      zoneName, link: publicLink(), sentAt: new Date(), messageId: "00000000-preview", simulated: true,
    });
  }
}
