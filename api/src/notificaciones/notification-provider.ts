export type Canal = "sms" | "whatsapp";
export type ResultadoEnvio = { aceptados: number; fallidos: number };

export interface NotificationProvider {
  readonly simulado: boolean;
  enviar(canal: Canal, mensaje: string, elegibles: number): Promise<ResultadoEnvio>;
}

export class SimulationProvider implements NotificationProvider {
  readonly simulado = true;

  async enviar(_canal: Canal, _mensaje: string, elegibles: number): Promise<ResultadoEnvio> {
    return { aceptados: elegibles, fallidos: 0 };
  }
}

export class TwilioProvider implements NotificationProvider {
  readonly simulado = false;

  constructor(private readonly env: NodeJS.ProcessEnv, private readonly http: typeof fetch = fetch) {}

  async enviar(canal: Canal, mensaje: string, elegibles: number): Promise<ResultadoEnvio> {
    const sufijo = canal === "sms" ? "SMS" : "WHATSAPP";
    const prefijo = canal === "whatsapp" ? "whatsapp:" : "";
    const sid = this.env.TWILIO_ACCOUNT_SID;
    const clave = this.env.TWILIO_AUTH_TOKEN;
    const origen = this.env[`TWILIO_FROM_${sufijo}`];
    const numeros = [...new Set((this.env[`TWILIO_TEST_NUMBERS_${sufijo}`] ?? "")
      .split(",").map((valor) => valor.trim()).filter(Boolean))];
    const numeroValido = (numero: string) => /^\+[1-9]\d{7,14}$/.test(numero);
    if (!sid || !/^AC[a-fA-F0-9]{32}$/.test(sid) || !clave || !origen || !numeroValido(origen)
      || !numeros.length || !numeros.every(numeroValido)) {
      throw new Error("Configuración de pruebas Twilio incompleta");
    }

    const resultado = { aceptados: 0, fallidos: 0 };
    for (const numero of numeros.slice(0, elegibles)) {
      try {
        const respuesta = await this.http(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
          method: "POST",
          headers: { Authorization: `Basic ${Buffer.from(`${sid}:${clave}`).toString("base64")}` },
          body: new URLSearchParams({ From: prefijo + origen, To: prefijo + numero, Body: mensaje }),
          signal: AbortSignal.timeout(5000),
          redirect: "error",
        });
        if (respuesta.ok) resultado.aceptados++;
        else resultado.fallidos++;
      } catch {
        resultado.fallidos++;
      }
    }
    return resultado;
  }
}
