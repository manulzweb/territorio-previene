import { createAccessControl } from "better-auth/plugins/access";

/**
 * Territorio Previene RBAC (docs/sdd/27-roles-vistas-rbac.md, D-029; names in docs/coordination/NAMING.md §2).
 * `public` is not a user role: it is the anonymous visitor (@AllowAnonymous).
 * Nobody gets `user:delete`: only deactivation exists (soft delete, D-030).
 */
export const statement = {
  ingestion: ["create", "read", "publish", "reject", "restore"],
  user: ["create", "list", "get", "update", "set-role", "ban", "set-password"],
  risk: ["read", "export"],
  plan: ["read", "edit", "simulate"],
  fieldZone: ["assign", "read"],
  visit: ["read", "create"],
  familyInvitation: ["create", "read", "revoke"],
  notification: ["create", "approve", "read"],
  adminKpi: ["read"],
  audit: ["read"],
  familyProfile: ["read"],
} as const;

export const ac = createAccessControl(statement);

export const roles = {
  admin: ac.newRole({
    ingestion: ["create", "read", "publish", "reject", "restore"],
    user: ["create", "list", "get", "update", "set-role", "ban", "set-password"],
    risk: ["read", "export"],
    plan: ["read"],
    fieldZone: ["read"],
    visit: ["read"],
    familyInvitation: ["read", "revoke"],
    notification: ["read"],
    adminKpi: ["read"],
    audit: ["read"],
  }),
  planner: ac.newRole({
    risk: ["read", "export"],
    plan: ["read", "edit", "simulate"],
    fieldZone: ["assign", "read"],
    visit: ["read"],
    familyInvitation: ["create", "read", "revoke"],
    notification: ["create", "approve", "read"],
  }),
  field: ac.newRole({
    risk: ["read"],
    plan: ["read"],
    fieldZone: ["read"],
    visit: ["read", "create"],
  }),
  family: ac.newRole({
    familyProfile: ["read"],
  }),
};

export type Role = keyof typeof roles;
export const ROLES: Role[] = ["admin", "planner", "field", "family"];

/** Legacy (Spanish) role values still stored in old databases → current value. Used by sql/004_roles_english.sql. */
export const LEGACY_ROLES: Readonly<Record<string, Role>> = {
  planificador: "planner",
  campo: "field",
  familia: "family",
};
