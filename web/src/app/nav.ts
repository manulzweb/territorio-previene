import type { Role } from '@/lib/api/types';

export type NavGroup = 'overview' | 'data' | 'decide' | 'act' | 'field' | 'home' | 'control' | 'more';

export interface NavItem {
  to: string;
  label: string;
  hint: string;
  group: NavGroup;
  roles: readonly Role[];
}

/** Group titles, in display order: the menu follows the task, not the code structure. */
export const NAV_GROUP_LABEL: Record<NavGroup, string> = {
  overview: 'Inicio',
  data: 'Datos',
  decide: 'Decidir',
  act: 'Actuar',
  field: 'Mi trabajo',
  home: 'Mi hogar',
  control: 'Control',
  more: 'Más',
};

/**
 * Navigation per role (D-029), in task order and kept short on purpose: indicators live inside "Antes y después",
 * and "Mis sesiones" is reached from the account link in the header. The backend enforces the same matrix
 * (`x-roles`); routes left out of the menu still work.
 */
export const NAV: NavItem[] = [
  {
    to: '/planner/summary',
    label: 'Resumen',
    hint: 'Impacto del plan y zonas prioritarias',
    group: 'overview',
    roles: ['planner', 'admin'],
  },
  {
    to: '/admin',
    label: 'Estado de los datos',
    hint: 'Qué datos usa hoy el equipo',
    group: 'data',
    roles: ['admin'],
  },
  {
    to: '/admin/ingestions',
    label: 'Cargar datos nuevos',
    hint: 'Subir, revisar y publicar',
    group: 'data',
    roles: ['admin'],
  },
  {
    to: '/planner/territory',
    label: 'Dónde está el riesgo',
    hint: 'Mapa y viviendas a atender primero',
    group: 'decide',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/plan',
    label: 'Plan por zona',
    hint: 'Qué hacer en cada zona y en qué orden',
    group: 'decide',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/simulation',
    label: 'Antes y después',
    hint: 'Cuánto baja el riesgo con el plan',
    group: 'decide',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/communications',
    label: 'Alertas por lluvia',
    hint: 'Avisar a los hogares',
    group: 'act',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/invitations',
    label: 'Códigos QR',
    hint: 'Invitar familias y marcar viviendas',
    group: 'act',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/field-team',
    label: 'Equipo de campo',
    hint: 'Quién visita cada zona',
    group: 'act',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/reports',
    label: 'Reportes',
    hint: 'Para imprimir o enviar',
    group: 'act',
    roles: ['planner', 'admin'],
  },
  { to: '/field', label: 'Mis visitas', hint: 'Viviendas por visitar', group: 'field', roles: ['field'] },
  {
    to: '/field/scan',
    label: 'Escanear vivienda',
    hint: 'Abrir la visita con el código QR',
    group: 'field',
    roles: ['field'],
  },
  {
    to: '/field/map',
    label: 'Mapa de mi zona',
    hint: 'Dónde queda cada vivienda',
    group: 'field',
    roles: ['field'],
  },
  { to: '/family', label: 'Mi vivienda', hint: 'Nivel y qué hacer', group: 'home', roles: ['family'] },
  {
    to: '/admin/messages',
    label: 'Mensajes a hogares',
    hint: 'Avisos enviados por correo, SMS y WhatsApp',
    group: 'control',
    roles: ['admin'],
  },
  {
    to: '/admin/audit',
    label: 'Registro de actividad',
    hint: 'Quién hizo qué y cuándo',
    group: 'control',
    roles: ['admin'],
  },
  {
    to: '/admin/users',
    label: 'Usuarios',
    hint: 'Crear, desactivar y restaurar cuentas',
    group: 'control',
    roles: ['admin'],
  },
  {
    to: '/admin/sessions',
    label: 'Quién está conectado',
    hint: 'Sesiones abiertas',
    group: 'control',
    roles: ['admin'],
  },
  {
    to: '/public',
    label: 'Consulta pública',
    hint: 'Lo que ve cualquier persona',
    group: 'more',
    roles: ['admin', 'planner', 'public'],
  },
];

export const navFor = (role: Role) => NAV.filter((n) => n.roles.includes(role));
