import { createAccessControl } from "better-auth/plugins/access";

/**
 * RBAC de Territorio Previene (docs/sdd/27-roles-vistas-rbac.md, D-029).
 * `publico` no es un rol de usuario: es el visitante anónimo (@AllowAnonymous).
 * Nadie recibe el permiso `user:delete`: solo existe desactivación (soft delete, D-030).
 */
export const statement = {
  ingesta: ["crear", "ver", "publicar", "rechazar"],
  user: ["create", "list", "get", "update", "set-role", "ban", "set-password"],
  riesgo: ["ver", "ver_resultados_csv"],
  plan: ["ver", "editar", "simular"],
  zonaCampo: ["asignar", "ver"],
  visita: ["ver", "registrar"],
  invitacionFamilia: ["crear", "ver", "revocar"],
  notificacion: ["crear", "aprobar", "ver"],
  kpiAdmin: ["ver"],
  auditoria: ["ver"],
  fichaFamilia: ["ver"],
} as const;

export const ac = createAccessControl(statement);

export const roles = {
  admin: ac.newRole({
    ingesta: ["crear", "ver", "publicar", "rechazar"],
    user: ["create", "list", "get", "update", "set-role", "ban", "set-password"],
    riesgo: ["ver", "ver_resultados_csv"],
    plan: ["ver"],
    zonaCampo: ["ver"],
    visita: ["ver"],
    invitacionFamilia: ["ver", "revocar"],
    notificacion: ["ver"],
    kpiAdmin: ["ver"],
    auditoria: ["ver"],
  }),
  planificador: ac.newRole({
    riesgo: ["ver", "ver_resultados_csv"],
    plan: ["ver", "editar", "simular"],
    zonaCampo: ["asignar", "ver"],
    visita: ["ver"],
    invitacionFamilia: ["crear", "ver", "revocar"],
    notificacion: ["crear", "aprobar", "ver"],
  }),
  campo: ac.newRole({
    riesgo: ["ver"],
    plan: ["ver"],
    zonaCampo: ["ver"],
    visita: ["ver", "registrar"],
  }),
  familia: ac.newRole({
    fichaFamilia: ["ver"],
  }),
};

export type Rol = keyof typeof roles;
export const ROLES: Rol[] = ["admin", "planificador", "campo", "familia"];
