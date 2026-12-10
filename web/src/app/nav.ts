import type { Role } from '@/lib/api/types';

export interface NavItem {
  to: string;
  label: string;
  hint: string;
  roles: readonly Role[];
}

/** Navigation per role (D-029). The backend enforces the same matrix (`x-roles`). */
export const NAV: NavItem[] = [
  { to: '/admin', label: 'Datos y calidad', hint: 'Calidad y edición vigente', roles: ['admin'] },
  {
    to: '/admin/ingestions',
    label: 'Carga de datos',
    hint: 'Subir, validar, previsualizar y publicar',
    roles: ['admin'],
  },
  {
    to: '/planner/territory',
    label: 'Territorio',
    hint: 'Mapa y ranking de inmuebles',
    roles: ['planner', 'admin'],
  },
  { to: '/planner/plan', label: 'Plan de prevención', hint: 'Medidas por zona', roles: ['planner', 'admin'] },
  {
    to: '/planner/simulation',
    label: 'Simulación',
    hint: 'Escenarios what-if del plan',
    roles: ['planner', 'admin'],
  },
  { to: '/planner/indicators', label: 'Indicadores', hint: 'Meta de reducción', roles: ['planner', 'admin'] },
  {
    to: '/planner/communications',
    label: 'Alertas y avisos',
    hint: 'Lluvia y notificaciones',
    roles: ['planner', 'admin'],
  },
  { to: '/admin/audit', label: 'Auditoría', hint: 'Bitácora de operaciones', roles: ['admin'] },
  { to: '/planner/reports', label: 'Reportes', hint: 'Reportes PDF por zona', roles: ['planner', 'admin'] },
  {
    to: '/planner/invitations',
    label: 'Códigos QR',
    hint: 'Invitaciones familiares y etiquetas',
    roles: ['planner', 'admin'],
  },
  {
    to: '/planner/field-team',
    label: 'Equipo de campo',
    hint: 'Asignación de zonas',
    roles: ['planner', 'admin'],
  },
  { to: '/field', label: 'Visitas', hint: 'Inmuebles por visitar', roles: ['field'] },
  { to: '/field/scan', label: 'Escanear QR', hint: 'Abrir la visita de un inmueble', roles: ['field'] },
  { to: '/field/map', label: 'Mapa de campo', hint: 'Riesgo por inmueble', roles: ['field'] },
  { to: '/family', label: 'Mi ficha', hint: 'Nivel y qué hacer', roles: ['family'] },
  { to: '/admin/messages', label: 'Mensajes', hint: 'Cola de correo, SMS y WhatsApp', roles: ['admin'] },
  {
    to: '/admin/sessions',
    label: 'Sesiones activas',
    hint: 'Dispositivos de todos los usuarios',
    roles: ['admin'],
  },
  {
    to: '/account/sessions',
    label: 'Mis sesiones',
    hint: 'Dispositivos con su cuenta',
    roles: ['admin', 'planner', 'field', 'family'],
  },
  {
    to: '/public',
    label: 'Consulta pública',
    hint: 'Riesgo agregado por zona',
    roles: ['admin', 'planner', 'field', 'family', 'public'],
  },
];

export const navFor = (role: Role) => NAV.filter((n) => n.roles.includes(role));
