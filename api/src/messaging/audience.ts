import { RISK_LEVELS, type RiskLevel } from "./risk-copy.js";
import type { AudienceCandidate } from "./message-store.js";
import type { MessageChannel } from "./templates/renderer.js";

/** Household contact data and risk the store reads. Consent itself is decided by ConsentService (Ley 1581 ledger). */
export interface HouseholdRow {
  householdId: string;
  propertyId: string;
  maskedPhone: string | null;
  /** Masked form of the number the family verified with a code (null when none). */
  verifiedPhoneMasked?: string | null;
  email: string | null;
  riskLevel: string | null;
  hazardLevel: string | null;
  /** Browser devices the household registered for push (needs at least one to be reachable). */
  pushDevices?: number;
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
 * One household x channel candidate. `allowed` is the ConsentService decision (consent_record ledger: explicit,
 * imported from the census for SMS/WhatsApp, revocation always wins). A channel also needs a contact to reach:
 * a masked phone for SMS/WhatsApp, a linked family account email for email.
 */
export function toCandidate(row: HouseholdRow, channel: MessageChannel, allowed: boolean,
  /** Real delivery on this channel: only a number the family verified can receive it (the census phone is masked). */
  requireVerified = false): AudienceCandidate {
  if (channel === "push") {
    const devices = row.pushDevices ?? 0;
    const recipientMasked = devices > 0 ? `${devices} ${devices === 1 ? "celular" : "celulares"}` : null;
    return { householdId: row.householdId, propertyId: row.propertyId, channel,
      riskLevel: toRiskLevel(row.riskLevel, row.hazardLevel), eligible: allowed && devices > 0, recipientMasked };
  }
  const phone = requireVerified ? row.verifiedPhoneMasked ?? null : row.verifiedPhoneMasked ?? row.maskedPhone;
  const recipientMasked = channel === "email" ? (row.email ? maskEmail(row.email) : null) : phone;
  return {
    householdId: row.householdId, propertyId: row.propertyId, channel,
    riskLevel: toRiskLevel(row.riskLevel, row.hazardLevel), eligible: allowed && !!recipientMasked, recipientMasked,
  };
}
