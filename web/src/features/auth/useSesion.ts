import { useQuery } from '@tanstack/react-query';
import { sessionQuery } from './session';

export const useSesion = () => useQuery(sessionQuery).data ?? null;
