import type { Role } from '@/lib/api/types';

export type NavGroup = 'data' | 'decide' | 'act' | 'field' | 'home' | 'control' | 'account';

export interface NavItem {
  to: string;
  label: string;
  hint: string;
  group: NavGroup;
  roles: readonly Role[];
}

/** Group titles, in display order: the menu follows the task, not the code structure. */
export const NAV_GROUP_LABEL: Record<NavGroup, string> = {
  data: 'Datos',
  decide: 'Decidir',
  act: 'Actuar',
  field: 'Trabajo en campo',
  home: 'Mi hogar',
  control: 'Control',
  account: 'Cuenta y consulta',
};

/** Navigation per role (D-029), in task order. The backend enforces the same matrix (`x-roles`). */
export const NAV: NavItem[] = [
  {
    to: '/admin',
    label: 'Datos y calidad',
    hint: 'Calidad y edición vigente',
    group: 'data',
    roles: ['admin'],
  },
  {
    to: '/admin/ingestions',
    label: 'Carga de datos',
    hint: 'Subir, validar, previsualizar y publicar',
    group: 'data',
    roles: ['admin'],
  },
  {
    to: '/planner/territory',
    label: 'Dónde está el riesgo',
    hint: 'Mapa y ranking de inmuebles',
    group: 'decide',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/plan',
    label: 'Plan por zona',
    hint: 'Medida y orden de intervención',
    group: 'decide',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/simulation',
    label: 'Antes y después',
    hint: 'Simulación del plan',
    group: 'decide',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/indicators',
    label: 'Indicadores',
    hint: 'Meta de reducción',
    group: 'decide',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/communications',
    label: 'Alertas por lluvia',
    hint: 'Lluvia y avisos a hogares',
    group: 'act',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/field-team',
    label: 'Equipo de campo',
    hint: 'Asignación de zonas',
    group: 'act',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/reports',
    label: 'Reportes',
    hint: 'Reportes PDF por zona',
    group: 'act',
    roles: ['planner', 'admin'],
  },
  { to: '/field', label: 'Visitas', hint: 'Inmuebles por visitar', group: 'field', roles: ['field'] },
  { to: '/field/map', label: 'Mapa de campo', hint: 'Riesgo por inmueble', group: 'field', roles: ['field'] },
  { to: '/family', label: 'Mi ficha', hint: 'Nivel y qué hacer', group: 'home', roles: ['family'] },
  {
    to: '/admin/messages',
    label: 'Mensajes',
    hint: 'Cola de correo, SMS y WhatsApp',
    group: 'control',
    roles: ['admin'],
  },
  {
    to: '/admin/audit',
    label: 'Auditoría',
    hint: 'Bitácora de operaciones',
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
    label: 'Sesiones activas',
    hint: 'Dispositivos de todos los usuarios',
    group: 'control',
    roles: ['admin'],
  },
  {
    to: '/account/sessions',
    label: 'Mis sesiones',
    hint: 'Dispositivos con su cuenta',
    group: 'account',
    roles: ['admin', 'planner', 'field', 'family'],
  },
  {
    to: '/public',
    label: 'Consulta pública',
    hint: 'Riesgo agregado por zona',
    group: 'account',
    roles: ['admin', 'planner', 'field', 'family', 'public'],
  },
];

export const navFor = (role: Role) => NAV.filter((n) => n.roles.includes(role));
