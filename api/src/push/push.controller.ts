import { Body, Controller, Get, Headers, Post } from "@nestjs/common";
import { Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { PushService } from "./push.service.js";

@Controller("api/family/push")
@Roles(["family"])
export class PushController {
  constructor(private readonly push: PushService) {}
  @Get("status") status(@Session() session: UserSession) { return this.push.status(session.user.id); }
  @Post("subscribe") subscribe(@Body() body: unknown, @Headers("user-agent") userAgent: string | undefined, @Session() session: UserSession) {
    return this.push.subscribe(session.user.id, body, userAgent);
  }
  @Post("unsubscribe") unsubscribe(@Body() body: { endpoint?: unknown }, @Session() session: UserSession) {
    return this.push.unsubscribe(session.user.id, body?.endpoint);
  }
  @Post("test") test(@Session() session: UserSession) { return this.push.sendTest(session.user.id); }
}
