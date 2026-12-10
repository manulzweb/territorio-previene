export const PHONE_STORE = Symbol("PHONE_STORE");

export interface HouseholdRef { ingestionId: string; householdId: string }

export interface PhoneRecord { masked: string; verifiedAt: Date }

export interface VerificationRecord {
  id: string;
  phoneCiphertext: string;
  phoneMasked: string;
  codeHash: string | null;
  provider: "local" | "twilio_verify";
  attempts: number;
  expiresAt: Date;
}

export interface NewVerification {
  id: string;
  household: HouseholdRef;
  phoneCiphertext: string;
  phoneHash: string;
  phoneMasked: string;
  codeHash: string | null;
  provider: "local" | "twilio_verify";
  expiresAt: Date;
}

export interface PhoneStore {
  /** Household linked to the family account in the published edition. */
  householdOf(userId: string): Promise<HouseholdRef | null>;
  getPhone(household: HouseholdRef): Promise<PhoneRecord | null>;
  /** Codes requested since `since` by this household and for this number (rate limiting). */
  countRequests(household: HouseholdRef, phoneHash: string, since: Date): Promise<{ household: number; phone: number; lastAt: Date | null }>;
  createVerification(v: NewVerification): Promise<void>;
  openVerification(household: HouseholdRef): Promise<VerificationRecord | null>;
  addAttempt(id: string): Promise<number>;
  consume(id: string): Promise<void>;
  savePhone(household: HouseholdRef, ciphertext: string, hash: string, masked: string): Promise<void>;
  removePhone(household: HouseholdRef): Promise<void>;
}
