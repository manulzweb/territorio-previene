import type { Role } from '@/lib/api/types';

export const HOME_BY_ROLE: Record<Role, string> = {
  admin: '/planner/summary',
  planner: '/planner/summary',
  field: '/field',
  family: '/family',
  public: '/public',
};

/** Route prefix → allowed roles. Visual complement only: the backend enforces authorization. */
export const ROUTE_ROLES = {
  admin: ['admin'],
  planner: ['planner', 'admin'],
  field: ['field', 'planner', 'admin'],
  family: ['family'],
} as const satisfies Record<string, readonly Role[]>;
