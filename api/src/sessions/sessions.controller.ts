import { Controller, Get, HttpCode, Param, Post, Query, Res } from "@nestjs/common";
import { Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import type { Response } from "express";
import { auth } from "../auth/auth.js";
import { SessionsService } from "./sessions.service.js";

/** Contract: listMySessions, revokeAllMySessions, listActiveSessions, revokeSession, revokeUserSessions. */
@Controller("api")
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  /** Any authenticated user: their own active sessions (devices). */
  @Get("me/sessions")
  mine(@Session() s: UserSession) {
    return this.sessions.listOwn(s.user.id, s.session.id);
  }

  /** Any authenticated user: log out of all devices, this one included. Clears this browser's cookies. */
  @Post("me/sessions/revoke-all")
  @HttpCode(204)
  async revokeAllMine(@Session() s: UserSession, @Res({ passthrough: true }) res: Response) {
    await this.sessions.revokeAllOwn(s.user.id);
    const ctx = await auth.$context;
    for (const cookie of [ctx.authCookies.sessionToken, ctx.authCookies.sessionData]) {
      const { path = "/", secure, domain } = cookie.attributes;
      res.cookie(cookie.name, "", { path, secure, domain, httpOnly: true, sameSite: "lax", maxAge: 0 });
    }
  }

  @Roles(["admin"])
  @Get("admin/sessions")
  all(@Query("userId") userId?: string) {
    return this.sessions.listAll(typeof userId === "string" && userId ? userId : undefined);
  }

  @Roles(["admin"])
  @Post("admin/sessions/:sessionId/revoke")
  @HttpCode(204)
  revoke(@Session() s: UserSession, @Param("sessionId") sessionId: string) {
    return this.sessions.revokeSession(s.user.id, sessionId);
  }

  @Roles(["admin"])
  @Post("admin/users/:userId/sessions/revoke")
  @HttpCode(204)
  revokeUser(@Session() s: UserSession, @Param("userId") userId: string) {
    return this.sessions.revokeUserSessions(s.user.id, userId);
  }
}
