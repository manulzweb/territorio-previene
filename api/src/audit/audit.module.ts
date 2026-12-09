import { Global, Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { AuditController } from "./audit.controller.js";
import { AuditInterceptor } from "./audit.interceptor.js";
import { AuditService } from "./audit.service.js";
import { AuthAuditHook } from "./auth-audit.hook.js";

/** Audit log: global AuditService, automatic audit of staff requests and of Better Auth user administration. */
@Global()
@Module({
  controllers: [AuditController],
  providers: [AuditService, AuthAuditHook, { provide: APP_INTERCEPTOR, useClass: AuditInterceptor }],
  exports: [AuditService],
})
export class AuditModule {}
