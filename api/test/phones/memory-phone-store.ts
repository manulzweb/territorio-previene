import type { HouseholdRef, NewVerification, PhoneRecord, PhoneStore, VerificationRecord } from "../../src/phones/phone.store.js";

export class MemoryPhoneStore implements PhoneStore {
  household: HouseholdRef | null = { ingestionId: "11111111-1111-1111-1111-111111111111", householdId: "H1" };
  phone: (PhoneRecord & { ciphertext: string; hash: string }) | null = null;
  verifications: Array<NewVerification & { attempts: number; consumedAt: Date | null; createdAt: Date }> = [];
  constructor(private readonly now: () => Date = () => new Date()) {}

  async householdOf() { return this.household; }
  async getPhone() { return this.phone ? { masked: this.phone.masked, verifiedAt: this.phone.verifiedAt } : null; }
  async countRequests(h: HouseholdRef, phoneHash: string, since: Date) {
    const mine = this.verifications.filter((v) => v.createdAt >= since && v.household.householdId === h.householdId);
    const sameNumber = this.verifications.filter((v) => v.createdAt >= since && v.phoneHash === phoneHash);
    const last = mine.map((v) => v.createdAt).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    return { household: mine.length, phone: sameNumber.length, lastAt: last };
  }
  async createVerification(v: NewVerification) {
    this.verifications.push({ ...v, attempts: 0, consumedAt: null, createdAt: this.now() });
  }
  async openVerification(): Promise<VerificationRecord | null> {
    const v = [...this.verifications].reverse().find((x) => !x.consumedAt && x.expiresAt > this.now());
    return v ? { id: v.id, phoneCiphertext: v.phoneCiphertext, phoneMasked: v.phoneMasked, codeHash: v.codeHash,
      provider: v.provider, attempts: v.attempts, expiresAt: v.expiresAt } : null;
  }
  async addAttempt(id: string) { const v = this.verifications.find((x) => x.id === id)!; return ++v.attempts; }
  async consume(id: string) { this.verifications.find((x) => x.id === id)!.consumedAt = this.now(); }
  async savePhone(_h: HouseholdRef, ciphertext: string, hash: string, masked: string) {
    this.phone = { ciphertext, hash, masked, verifiedAt: this.now() };
  }
  async removePhone() {
    this.phone = null;
    for (const v of this.verifications) v.consumedAt ??= this.now();
  }
}
