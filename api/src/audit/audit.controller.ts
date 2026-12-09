import { Controller, Get, Header, Query, UseFilters } from "@nestjs/common";
import { ApiErrorsFilter } from "../common/api-errors.filter.js";
import { Roles } from "@thallesp/nestjs-better-auth";
import { Audited } from "./audit.interceptor.js";
import { AUDIT_MAX_LIMIT, auditCsv, AuditService, parseAuditFilters } from "./audit.service.js";

const CSV_MAX_ROWS = 5000;

/** Audit log of staff actions (role permission `audit:read`: admin only). */
@UseFilters(ApiErrorsFilter)
@Roles(["admin"])
@Controller("api")
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get("audit-log")
  @Header("Cache-Control", "no-store")
  list(@Query() query: Record<string, unknown>) {
    return this.audit.list(parseAuditFilters(query));
  }

  /** Same filters as `GET /audit-log`, up to 5000 rows; the export itself is audited. */
  @Get("audit-log.csv")
  @Audited("audit_log.export")
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header("Content-Disposition", 'attachment; filename="audit-log.csv"')
  @Header("Cache-Control", "no-store")
  async exportCsv(@Query() query: Record<string, unknown>): Promise<string> {
    const filters = parseAuditFilters(query);
    const items = [];
    let before = filters.before;
    while (items.length < CSV_MAX_ROWS) {
      const page = await this.audit.list({ ...filters, before, limit: AUDIT_MAX_LIMIT });
      items.push(...page.items);
      if (page.nextCursor === null) break;
      before = page.nextCursor;
    }
    return auditCsv(items.slice(0, CSV_MAX_ROWS));
  }
}
