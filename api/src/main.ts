import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { IncomingMessage } from "node:http";
import helmet from "helmet";
import { AppModule } from "./app.module.js";
import { auth } from "./auth/auth.js";
import { ensureAdmin, type AdminContext } from "./auth/bootstrap-admin.js";
import { originGuard } from "./security/origin-guard.js";

async function bootstrap() {
  // bodyParser:false lo exige Better Auth; el módulo reañade los parsers para el resto de rutas.
  // Un despliegue nuevo no tiene usuarios: con ADMIN_EMAIL y ADMIN_PASSWORD se crea el primer admin (idempotente).
  try {
    const result = await ensureAdmin(() => auth.$context as unknown as Promise<AdminContext>);
    if (result === "created") console.log(`Primer administrador creado: ${process.env.ADMIN_EMAIL}`);
  } catch (error) {
    console.error(`No se pudo crear el administrador inicial: ${(error as Error).message}`);
  }
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const trustedOrigins = (process.env.TRUSTED_ORIGINS ?? "http://localhost:5173").split(",");
  // Security headers (audit H-01). The API only returns JSON/CSV, so the strictest CSP applies here;
  // the SPA's CSP is set by nginx.
  app.use(
    helmet({
      // useDefaults:false: helmet's default CSP (style-src https:, upgrade-insecure-requests...) would be merged in.
      contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: "same-site" },
    }),
  );
  // req.ip must be the real client behind the nginx proxy (rate limits on public invitation routes).
  app.getHttpAdapter().getInstance().set("trust proxy", process.env.TRUST_PROXY ?? "loopback,uniquelocal");
  // Meta signs the exact bytes of the webhook body (X-Hub-Signature-256), so keep them before any parser runs.
  app.use("/api/webhooks/whatsapp", (req: IncomingMessage & { body?: unknown; _body?: boolean }, _res: unknown, next: () => void) => {
    if (req.method !== "POST") return next();
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => { size += c.length; if (size <= 1_000_000) chunks.push(c); });
    req.on("end", () => { req.body = Buffer.concat(chunks); req._body = true; next(); });
  });
  app.use(originGuard(trustedOrigins));
  app.enableCors({ origin: trustedOrigins, credentials: true });
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
