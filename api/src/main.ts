import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";

async function bootstrap() {
  // bodyParser:false lo exige Better Auth; el módulo reañade los parsers para el resto de rutas.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.enableCors({
    origin: (process.env.TRUSTED_ORIGINS ?? "http://localhost:5173").split(","),
    credentials: true,
  });
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
