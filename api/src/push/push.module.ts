import { Module } from "@nestjs/common";
import { PushController } from "./push.controller.js";
import { PgPushStore } from "./pg-push.store.js";
import { PUSH_STORE } from "./push.store.js";
import { PushService, PUSH_SENDER, PUSH_VAPID, PUSH_SERVICE } from "./push.service.js";
import { vapidFromEnv } from "./vapid.js";
import { WebPushSender } from "./web-push-sender.js";

@Module({
  controllers: [PushController],
  providers: [
    PushService, { provide: PUSH_SERVICE, useExisting: PushService },
    { provide: PUSH_STORE, useClass: PgPushStore },
    { provide: PUSH_VAPID, useFactory: () => vapidFromEnv(process.env) },
    { provide: PUSH_SENDER, inject: [PUSH_VAPID], useFactory: (vapid: ReturnType<typeof vapidFromEnv>) => vapid ? new WebPushSender(vapid) : null },
  ],
  exports: [PushService, PUSH_SERVICE],
})
export class PushModule {}
