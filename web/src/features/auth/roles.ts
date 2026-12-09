import type { Rol } from '@/shared/api/types';

export const HOME_BY_ROLE: Record<Rol, string> = {
  admin: '/admin',
  planificador: '/planificador/territorio',
  campo: '/campo',
  familia: '/familia',
  publico: '/publico',
};

export const ROLE_LABEL: Record<Rol, string> = {
  admin: 'Administrador',
  planificador: 'Funcionario de prevención',
  campo: 'Funcionario de campo',
  familia: 'Familia',
  publico: 'Consulta pública',
};

/** Prefijo de ruta → roles permitidos. Complemento visual: la autorización real es del backend. */
export const ROUTE_ROLES = {
  admin: ['admin'],
  planificador: ['planificador', 'admin'],
  campo: ['campo', 'planificador', 'admin'],
  familia: ['familia'],
} as const satisfies Record<string, readonly Rol[]>;
