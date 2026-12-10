import { Module } from "@nestjs/common";
import { PgPhoneStore } from "./pg-phone.store.js";
import { PHONE_STORE } from "./phone.store.js";
import { PhonesController } from "./phones.controller.js";
import { PHONE_BREVO_SMS, PHONE_TWILIO, PhonesService, brevoSmsForPhonesFromEnv, twilioForPhonesFromEnv } from "./phones.service.js";

@Module({
  controllers: [PhonesController],
  providers: [
    { provide: PHONE_STORE, useClass: PgPhoneStore },
    { provide: PHONE_TWILIO, useFactory: () => twilioForPhonesFromEnv(process.env) },
    { provide: PHONE_BREVO_SMS, useFactory: () => brevoSmsForPhonesFromEnv(process.env) },
    { provide: PhonesService, useFactory: (store: PgPhoneStore, twilio: ReturnType<typeof twilioForPhonesFromEnv>, brevo: ReturnType<typeof brevoSmsForPhonesFromEnv>) =>
      new PhonesService(store, twilio, undefined, brevo), inject: [PHONE_STORE, PHONE_TWILIO, PHONE_BREVO_SMS] },
  ],
  exports: [PhonesService],
})
export class PhonesModule {}
