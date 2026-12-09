import {
  BadRequestException, Body, Controller, ForbiddenException, Get, Headers, HttpCode, Inject,
  NotFoundException, Param, Post, UseFilters,
} from "@nestjs/common";
import { Roles } from "@thallesp/nestjs-better-auth";
import { APIError } from "better-auth/api";
import type { Pool } from "pg";
import { BonusHttpErrorsFilter } from "../alerts/bonus-http-errors.filter.js";
import { auth } from "../auth/auth.js";
import { PG_POOL } from "../db/db.module.js";

const fields = `u.id, u.email, u.name, u.role, a.zone_id AS "zoneId",
  NOT (COALESCE(u.banned, false) AND (u."banExpires" IS NULL OR u."banExpires">now())) AS active`;

@Controller("api/users")
@UseFilters(BonusHttpErrorsFilter)
export class UsersController {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  @Get()
  @Roles(["admin"])
  async list() {
    return (await this.pool.query(`SELECT ${fields} FROM "user" u
      LEFT JOIN field_assignment a ON a.user_id=u.id AND a.deleted_at IS NULL ORDER BY u.email, u.id`)).rows;
  }

  @Post()
  @Roles(["admin"])
  async create(@Headers("cookie") cookie = "", @Body() body?: Record<string, unknown>) {
    const { email, name, role, password } = body ?? {};
    if (typeof email !== "string" || !email.trim() || email.length > 254
      || (name !== undefined && (typeof name !== "string" || name.length > 120))
      || (role !== "admin" && role !== "planner" && role !== "field")
      || (password !== undefined && (typeof password !== "string" || password.length < 10 || password.length > 128))) {
      throw new BadRequestException("Indica un correo, un nombre y un rol válidos");
    }
    try {
      const { user } = await auth.api.createUser({
        headers: new globalThis.Headers({ cookie }),
        body: { email: email.trim(), name: name?.trim() || email.trim(), role, password },
      });
      return this.findUser(user.id);
    } catch (error) {
      if (error instanceof APIError && error.statusCode === 400) throw new BadRequestException(error.message);
      throw error;
    }
  }

  @Post(":userId/deactivate")
  @Roles(["admin"])
  @HttpCode(200)
  async deactivate(@Param("userId") userId: string, @Headers("cookie") cookie = "") {
    const user = await this.findUser(userId);
    if (user.role === "admin") {
      throw new ForbiddenException({ code: "CANNOT_DEACTIVATE_ADMIN", message: "Un admin no puede desactivar a otro admin" });
    }
    await auth.api.banUser({ headers: new globalThis.Headers({ cookie }), body: { userId } });
    return this.findUser(userId);
  }

  @Post(":userId/restore")
  @Roles(["admin"])
  @HttpCode(200)
  async restore(@Param("userId") userId: string, @Headers("cookie") cookie = "") {
    await this.findUser(userId);
    await auth.api.unbanUser({ headers: new globalThis.Headers({ cookie }), body: { userId } });
    return this.findUser(userId);
  }

  private async findUser(userId: string) {
    const { rows: [user] } = await this.pool.query<{ id: string; role: string }>(
      `SELECT ${fields} FROM "user" u LEFT JOIN field_assignment a ON a.user_id=u.id AND a.deleted_at IS NULL WHERE u.id=$1`, [userId],
    );
    if (!user) throw new NotFoundException("Usuario no encontrado");
    return user;
  }
}
