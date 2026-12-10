/** `push` alerts are delivered through the message queue (see NotificationsService), never through this provider. */
export type Channel = "sms" | "whatsapp" | "push";
export type DispatchResult = { accepted: number; failed: number };

export interface NotificationProvider {
  readonly simulated: boolean;
  send(channel: Channel, message: string, eligible: number): Promise<DispatchResult>;
}

export class SimulationProvider implements NotificationProvider {
  readonly simulated = true;

  async send(_channel: Channel, _message: string, eligible: number): Promise<DispatchResult> {
    return { accepted: eligible, failed: 0 };
  }
}

export class TwilioProvider implements NotificationProvider {
  readonly simulated = false;

  constructor(private readonly env: NodeJS.ProcessEnv, private readonly http: typeof fetch = fetch) {}

  async send(channel: Channel, message: string, eligible: number): Promise<DispatchResult> {
    if (channel === "push") throw new Error("Las alertas push se envían por la cola de mensajes");
    const suffix = channel === "sms" ? "SMS" : "WHATSAPP";
    const prefix = channel === "whatsapp" ? "whatsapp:" : "";
    const sid = this.env.TWILIO_ACCOUNT_SID;
    const authToken = this.env.TWILIO_AUTH_TOKEN;
    const sender = this.env[`TWILIO_FROM_${suffix}`];
    const numbers = [...new Set((this.env[`TWILIO_TEST_NUMBERS_${suffix}`] ?? "")
      .split(",").map((value) => value.trim()).filter(Boolean))];
    const validNumber = (number: string) => /^\+[1-9]\d{7,14}$/.test(number);
    if (!sid || !/^AC[a-fA-F0-9]{32}$/.test(sid) || !authToken || !sender || !validNumber(sender)
      || !numbers.length || !numbers.every(validNumber)) {
      throw new Error("Configuración de pruebas Twilio incompleta");
    }

    const result = { accepted: 0, failed: 0 };
    for (const number of numbers.slice(0, eligible)) {
      try {
        const response = await this.http(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
          method: "POST",
          headers: { Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString("base64")}` },
          body: new URLSearchParams({ From: prefix + sender, To: prefix + number, Body: message }),
          signal: AbortSignal.timeout(5000),
          redirect: "error",
        });
        if (response.ok) result.accepted++;
        else result.failed++;
      } catch {
        result.failed++;
      }
    }
    return result;
  }
}
