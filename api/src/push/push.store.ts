import type { PushSubscriptionInput } from "./subscription.js";

export const PUSH_STORE = Symbol("PUSH_STORE");
export const MAX_DEVICES_PER_HOUSEHOLD = 5;

export interface PushDevice {
  id: string;
  householdId: string;
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
  deviceLabel: string;
  simulated: boolean;
}

export interface FamilyHousehold {
  ingestionId: string;
  householdId: string;
}

export interface PushStore {
  /** Household linked to a family account in the published edition. */
  householdOf(userId: string): Promise<FamilyHousehold | null>;
  /** Active devices of a household (endpoints included: only the server-side sender reads them). */
  devices(householdId: string): Promise<PushDevice[]>;
  /** Registers (or re-registers) a device and records the household's push consent in the same transaction. */
  subscribe(household: FamilyHousehold, userId: string, input: PushSubscriptionInput, label: string): Promise<{ devices: number }>;
  /** Removes one device (by endpoint) or all of them; withdraws push consent when none are left. */
  unsubscribe(household: FamilyHousehold, endpoint: string | null): Promise<{ devices: number }>;
  markDelivered(id: string): Promise<void>;
  /** 404/410 from the push service: the device is gone. Withdraws consent when it was the last one. */
  expire(id: string, reason: string): Promise<void>;
  markError(id: string, code: string): Promise<void>;
  consented(household: FamilyHousehold): Promise<boolean>;
}
