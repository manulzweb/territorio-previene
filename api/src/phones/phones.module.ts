import { Module } from "@nestjs/common";
import { PgPhoneStore } from "./pg-phone.store.js";
import { PHONE_STORE } from "./phone.store.js";
import { PhonesController } from "./phones.controller.js";
import { PHONE_TWILIO, PhonesService, twilioForPhonesFromEnv } from "./phones.service.js";

@Module({
  controllers: [PhonesController],
  providers: [
    { provide: PHONE_STORE, useClass: PgPhoneStore },
    { provide: PHONE_TWILIO, useFactory: () => twilioForPhonesFromEnv(process.env) },
    { provide: PhonesService, useFactory: (store: PgPhoneStore, twilio: ReturnType<typeof twilioForPhonesFromEnv>) =>
      new PhonesService(store, twilio), inject: [PHONE_STORE, PHONE_TWILIO] },
  ],
  exports: [PhonesService],
})
export class PhonesModule {}
