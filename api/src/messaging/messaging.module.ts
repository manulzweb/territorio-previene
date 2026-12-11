import { Module } from "@nestjs/common";
import { ConsentModule } from "../consent/consent.module.js";
import { BullMqMessageQueue } from "./bullmq.queue.js";
import { InMemoryMessageQueue } from "./memory.queue.js";
import { MESSAGE_QUEUE, queueSettingsFromEnv } from "./message-queue.port.js";
import { MESSAGE_STORE } from "./message-store.js";
import { TwilioWebhookController } from "./twilio-webhook.controller.js";
import { WhatsAppWebhookController } from "./whatsapp-webhook.controller.js";
import { MessagesController } from "./messages.controller.js";
import { MESSAGE_PROVIDER, MessagesService } from "./messages.service.js";
import { PgMessageStore } from "./pg-message.store.js";
import { providerFromEnv } from "./providers.js";
import { PushModule } from "../push/push.module.js";
import { PushRoutingProvider } from "../push/push.provider.js";
import { PUSH_SERVICE, PushService } from "../push/push.service.js";

/**
 * Outbound messages: BullMQ queue on Redis (REDIS_URL, shared with the Better Auth sessions from
 * feature/security-hardening) with an in-memory fallback for local runs, simulated providers and branded templates.
 */
@Module({
  imports: [ConsentModule, PushModule],
  controllers: [MessagesController, TwilioWebhookController, WhatsAppWebhookController],
  providers: [
    MessagesService,
    { provide: MESSAGE_STORE, useClass: PgMessageStore },
    { provide: MESSAGE_PROVIDER, inject: [PushService], useFactory: (push: PushService) => new PushRoutingProvider(providerFromEnv(process.env), push) },
    {
      provide: MESSAGE_QUEUE,
      useFactory: () => {
        const settings = queueSettingsFromEnv(process.env);
        const url = process.env.REDIS_URL;
        if (url) return new BullMqMessageQueue(url, settings);
        if (process.env.APP_MODE === "production") throw new Error("REDIS_URL is required for the message queue in production");
        return new InMemoryMessageQueue(settings);
      },
    },
  ],
  exports: [MessagesService],
})
export class MessagingModule {}
