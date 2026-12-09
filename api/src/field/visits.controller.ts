import {
  BadRequestException, Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Res, UploadedFile,
  UseFilters, UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import type { Response } from "express";
import { ApiErrorsFilter } from "../common/api-errors.filter.js";
import { Audited } from "../audit/audit.interceptor.js";
import { InvalidImageError, MAX_PHOTO_BYTES } from "./image.js";
import { type Actor, parseNewVisit, VisitsService } from "./visits.service.js";

const actor = (s: UserSession): Actor => ({ id: s.user.id, role: (s.user as { role?: string | null }).role ?? "" });

/** Field visits with photo and geolocation (contract `listVisits`, `createVisit`, `assignFieldZone` + photo routes). */
@UseFilters(ApiErrorsFilter)
@Controller("api")
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Get("visits")
  @Roles(["admin", "planner", "field", "planificador", "campo"])
  @Header("Cache-Control", "no-store")
  list(@Session() s: UserSession, @Query("status") status?: string, @Query("zoneId") zoneId?: string) {
    if (status !== undefined && status !== "pending" && status !== "done") {
      throw new BadRequestException({ code: "VALIDATION_ERROR", message: "status debe ser pending o done" });
    }
    return this.visits.list(actor(s), { status, zoneId: zoneId || undefined });
  }

  @Post("visits")
  @Roles(["field", "campo"])
  create(@Session() s: UserSession, @Body() body: unknown) {
    return this.visits.create(actor(s), parseNewVisit(body));
  }

  @Get("visits/:visitId")
  @Roles(["admin", "planner", "field", "planificador", "campo"])
  @Header("Cache-Control", "no-store")
  get(@Session() s: UserSession, @Param("visitId", ParseUUIDPipe) id: string) {
    return this.visits.get(actor(s), id);
  }

  /** Multipart field `photo` (JPEG, PNG or WebP, up to 5 MB). */
  @Post("visits/:visitId/photos")
  @Roles(["field", "campo"])
  @UseInterceptors(FileInterceptor("photo", { limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 5 } }))
  async addPhoto(@Session() s: UserSession, @Param("visitId", ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException({ code: "VALIDATION_ERROR", message: "Adjunte la foto en el campo photo" });
    try {
      return await this.visits.addPhoto(actor(s), id, file.buffer);
    } catch (e) {
      if (e instanceof InvalidImageError) throw new BadRequestException({ code: "VALIDATION_ERROR", message: e.message });
      throw e;
    }
  }

  @Get("visits/:visitId/photos/:photoId")
  @Roles(["admin", "planner", "field", "planificador", "campo"])
  @Audited("visits.photo_view", "visit")
  async photo(@Session() s: UserSession, @Param("visitId", ParseUUIDPipe) visitId: string,
    @Param("photoId", ParseUUIDPipe) photoId: string, @Res() res: Response) {
    const p = await this.visits.getPhoto(actor(s), visitId, photoId);
    res.setHeader("Content-Type", p.mimeType);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'");
    res.end(p.content);
  }

  /** Soft delete (D-030): the visit and its photos are kept with `deleted_at`. */
  @Post("visits/:visitId/deactivate")
  @HttpCode(200)
  @Roles(["field", "planner", "campo", "planificador"])
  deactivate(@Session() s: UserSession, @Param("visitId", ParseUUIDPipe) id: string) {
    return this.visits.deactivate(actor(s), id);
  }

  @Put("users/:userId/zone")
  @Roles(["planner", "planificador"])
  assignZone(@Session() s: UserSession, @Param("userId") userId: string, @Body() body: { zoneId?: unknown } | undefined) {
    return this.visits.assignZone(actor(s), userId, body?.zoneId);
  }

  @Get("field/assignments")
  @Roles(["admin", "planner", "planificador"])
  assignments() {
    return this.visits.assignments();
  }

  @Get("field/assignment")
  @Roles(["field", "campo"])
  myAssignment(@Session() s: UserSession) {
    return this.visits.myAssignment(actor(s));
  }
}
