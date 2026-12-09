import type { Rol } from '@/shared/api/types';

/** Usuarios de demostración del modo mock (solo desarrollo y pruebas; no hay backend). */
export const MOCK_USERS: Record<string, { rol: Rol; idZona?: string }> = {
  'admin@demo.test': { rol: 'admin' },
  'planificador@demo.test': { rol: 'planificador' },
  'campo@demo.test': { rol: 'campo', idZona: 'ZD-01' },
  'familia@demo.test': { rol: 'familia' },
};
export const MOCK_PASSWORD = 'demo-password';

const KEY = 'pv-mock-session';
let memory: string | null = null;
const store = {
  get: () => (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(KEY) : memory),
  set: (v: string | null) => {
    if (typeof sessionStorage !== 'undefined') {
      if (v === null) sessionStorage.removeItem(KEY);
      else sessionStorage.setItem(KEY, v);
    } else memory = v;
  },
};

export const setMockUser = (email: string | null) => store.set(email);
export const getMockUser = () => {
  const email = store.get();
  const u = email ? MOCK_USERS[email] : undefined;
  return email && u ? { id: `mock-${u.rol}`, email, rol: u.rol, idZona: u.idZona ?? null } : null;
};
