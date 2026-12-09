import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import helmet from "helmet";
import { AppModule } from "./app.module.js";
import { originGuard } from "./security/origin-guard.js";

async function bootstrap() {
  // bodyParser:false lo exige Better Auth; el módulo reañade los parsers para el resto de rutas.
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
  app.use(originGuard(trustedOrigins));
  app.enableCors({ origin: trustedOrigins, credentials: true });
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
