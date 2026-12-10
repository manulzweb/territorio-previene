import { BRAND, LEVEL_COPY, type RiskLevel } from "../risk-copy.js";
import type { EmailPlaceholder } from "./email-layout.js";
import { EMAIL_HTML } from "./email.generated.js";

export type MessageChannel = "email" | "sms" | "whatsapp" | "push";

export interface TemplateVars {
  zoneName: string;
  /** Absolute https link to the family profile. Never carries a token or personal data. */
  link: string;
  sentAt: Date;
  messageId: string;
  simulated: boolean;
}

export interface RenderedMessage {
  channel: MessageChannel;
  level: RiskLevel;
  templateId: string;
  subject: string | null;
  text: string;
  html: string | null;
  /** SMS only: GSM-7 segments the text uses. */
  segments: number | null;
}

/** Bump when the copy or layout changes so the outbox records which version each person received. */
export const TEMPLATE_VERSION = "2026-12-09.1";

const escapeHtml = (value: string) => value
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function formatBogota(date: Date): string {
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  }).format(date);
}

export function safeLink(link: string): string {
  const url = new URL(link);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
    throw new Error("Message links must use https");
  }
  return url.toString();
}

export function renderEmail(level: RiskLevel, vars: TemplateVars): RenderedMessage {
  const copy = LEVEL_COPY[level];
  const values: Record<EmailPlaceholder, string> = {
    zoneName: vars.zoneName,
    link: safeLink(vars.link),
    sentAt: formatBogota(vars.sentAt),
    messageId: vars.messageId.slice(0, 8),
  };
  let html = EMAIL_HTML[level];
  if (!vars.simulated) html = html.replace(/<!--simulation-notice-->[\s\S]*?<!--\/simulation-notice-->/, "");
  html = html.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    key in values ? escapeHtml(values[key as EmailPlaceholder]) : match);
  const prefix = vars.simulated ? "[PRUEBA] " : "";
  const text = [
    vars.simulated ? "PRUEBA · Mensaje simulado. No se envió a ninguna persona real.\n" : "",
    `${BRAND.name} · Nivel de riesgo: ${copy.label}`,
    copy.headline,
    `Zona: ${vars.zoneName}`,
    "",
    copy.intro,
    "",
    "Qué hacer ahora:",
    ...copy.actions.map((action, i) => `${i + 1}. ${action}`),
    "",
    `Ver recomendaciones para mi vivienda: ${values.link}`,
    "En una emergencia llama a la línea 123.",
    "",
    "Recibes este mensaje porque autorizaste avisos preventivos (Ley 1581 de 2012). Puedes retirar tu autorización desde tu perfil familiar.",
  ].filter((line, i) => i > 0 || line).join("\n");
  return {
    channel: "email", level, templateId: `email.${level}`, subject: prefix + copy.subject, text, html, segments: null,
  };
}

/** GSM 03.38 basic alphabet (plus the extension table counted as two characters). */
const GSM7_BASIC = new Set(
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà");
const GSM7_EXTENDED = new Set("^{}\\[~]|€");

/** Keeps SMS in GSM-7 (160 chars per segment instead of 70): strips accents the alphabet lacks, keeps ñ and é. */
export function toGsm7(text: string): string {
  return [...text].map((char) => {
    if (GSM7_BASIC.has(char) || GSM7_EXTENDED.has(char)) return char;
    const plain = char.normalize("NFD").replace(/\p{Diacritic}/gu, "");
    return [...plain].every((c) => GSM7_BASIC.has(c)) ? plain : "?";
  }).join("");
}

export function smsSegments(text: string): number {
  const length = [...text].reduce((n, c) => n + (GSM7_EXTENDED.has(c) ? 2 : 1), 0);
  return length <= 160 ? 1 : Math.ceil(length / 153);
}

export function renderSms(level: RiskLevel, vars: TemplateVars, channel: "sms" | "whatsapp" = "sms"): RenderedMessage {
  const copy = LEVEL_COPY[level];
  const link = safeLink(vars.link);
  const prefix = vars.simulated ? "PRUEBA " : "";
  const zone = vars.zoneName.length > 28 ? `${vars.zoneName.slice(0, 27)}.` : vars.zoneName;
  const raw = `${prefix}${BRAND.name}: riesgo ${copy.label.toUpperCase()} en ${zone}. ${copy.smsAction}. ${link}`;
  const text = channel === "sms" ? toGsm7(raw) : raw;
  return {
    channel, level, templateId: `${channel}.${level}`, subject: null, text, html: null,
    segments: channel === "sms" ? smsSegments(text) : null,
  };
}

/**
 * Browser push: the title goes in `subject` and the body in `text`. Short on purpose (lock screens cut around 40 and
 * 120 characters); the details live on the family page the notification opens.
 */
export function renderPush(level: RiskLevel, vars: TemplateVars): RenderedMessage {
  const copy = LEVEL_COPY[level];
  const zone = vars.zoneName.length > 40 ? `${vars.zoneName.slice(0, 39)}…` : vars.zoneName;
  const prefix = vars.simulated ? "[PRUEBA] " : "";
  return {
    channel: "push", level, templateId: `push.${level}`, segments: null, html: null,
    subject: `${prefix}${BRAND.name} · Riesgo ${copy.label.toLowerCase()}`,
    text: `${copy.headline} · ${zone}. Toca para ver qué hacer.`,
  };
}

export function renderMessage(channel: MessageChannel, level: RiskLevel, vars: TemplateVars): RenderedMessage {
  if (channel === "push") return renderPush(level, vars);
  return channel === "email" ? renderEmail(level, vars) : renderSms(level, vars, channel);
}
