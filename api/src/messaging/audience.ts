import { RISK_LEVELS, type RiskLevel } from "./risk-copy.js";
import type { AudienceCandidate } from "./message-store.js";
import type { MessageChannel } from "./templates/renderer.js";

/** Raw household row the store reads; consent is decided here so the rule is testable without a database. */
export interface HouseholdRow {
  householdId: string;
  propertyId: string;
  acceptsNotifications: boolean | null;
  preferredChannel: string | null;
  maskedPhone: string | null;
  email: string | null;
  /** Explicit consent per channel (family_consent rows that are not deleted). */
  consents: Partial<Record<MessageChannel, boolean>>;
  /** True if the household ever recorded any consent row, even a deleted one. */
  hasConsentHistory: boolean;
  riskLevel: string | null;
  hazardLevel: string | null;
}

const LEVEL_ALIASES: Record<string, RiskLevel> = {
  ...Object.fromEntries(RISK_LEVELS.map((l) => [l, l])),
  bajo: "low", baja: "low", medio: "medium", media: "medium", alto: "high", alta: "high",
  critico: "critical", "crítico": "critical", critica: "critical", "crítica": "critical",
};

export function toRiskLevel(riskLevel: string | null, hazardLevel: string | null): RiskLevel {
  for (const value of [riskLevel, hazardLevel]) {
    const level = value ? LEVEL_ALIASES[value.trim().toLowerCase()] : undefined;
    if (level) return level;
  }
  return "medium";
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return "***";
  return `${user.slice(0, 1)}***@${domain}`;
}

/**
 * Ley 1581 rule, the same one notifications use for SMS/WhatsApp:
 * - the household must accept notifications (`accepts_notifications = true`);
 * - an explicit consent row for the channel wins; with no consent history, the preferred contact channel counts
 *   as the initial authorization collected in the field;
 * - email always needs an explicit `accepted = true` (it is a new channel nobody authorized in the census).
 */
export function evaluateConsent(row: HouseholdRow, channel: MessageChannel): AudienceCandidate {
  const base = { householdId: row.householdId, propertyId: row.propertyId, channel,
    riskLevel: toRiskLevel(row.riskLevel, row.hazardLevel) };
  if (channel === "email") {
    const eligible = row.acceptsNotifications === true && row.consents.email === true && !!row.email;
    return { ...base, eligible, recipientMasked: row.email ? maskEmail(row.email) : null };
  }
  const explicit = row.consents[channel];
  const preferred = row.preferredChannel?.trim().toLowerCase() === channel;
  const consent = explicit ?? (!row.hasConsentHistory && preferred);
  const eligible = row.acceptsNotifications === true && consent && !!row.maskedPhone;
  return { ...base, eligible, recipientMasked: row.maskedPhone };
}
