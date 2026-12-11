import { BadRequestException, Controller, Get, Param, Query, Res, UseFilters } from "@nestjs/common";
import { Roles } from "@thallesp/nestjs-better-auth";
import type { Response } from "express";
import { ApiErrorsFilter } from "../common/api-errors.filter.js";
import { Audited } from "../audit/audit.interceptor.js";
import { ReportsService } from "./reports.service.js";

const ZONE_ID = /^[A-Za-z0-9_-]{1,40}$/;

function sendPdf(res: Response, pdf: Buffer, filename: string) {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(pdf);
}

/** PDF reports for the challenge presentation: risk distribution and prevention plan per zone. */
@UseFilters(ApiErrorsFilter)
@Roles(["admin", "planner", "planificador"])
@Controller("api")
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get("reports/zones.pdf")
  @Audited("reports.all_zones_pdf", "report")
  async allZones(@Res() res: Response) {
    sendPdf(res, await this.reports.allZonesPdf(), "previa-reporte-zonas.pdf");
  }

  @Get("reports/zones/:zoneId.pdf")
  @Audited("reports.zone_pdf", "zone")
  async zone(@Param("zoneId") zoneId: string, @Res() res: Response, @Query("ai") ai?: string) {
    if (!ZONE_ID.test(zoneId)) throw new BadRequestException({ code: "VALIDATION_ERROR", message: "zoneId inválido" });
    sendPdf(res, await this.reports.zonePdf(zoneId, ai === "1"), `previa-reporte-${zoneId}.pdf`);
  }
}
