import { z } from 'zod';

const nivel = z.enum(['bajo', 'medio', 'alto', 'critico']);
const amenaza = z.enum(['inundacion', 'deslizamiento', 'incendio_forestal']);

/** Filtros y selección viven en la URL (compartibles); se validan con zod. */
export const territorioSearchSchema = z.object({
  localidad: z.string().optional().catch(undefined),
  barrio: z.string().optional().catch(undefined),
  zona: z.string().optional().catch(undefined),
  amenaza: amenaza.optional().catch(undefined),
  nivel: nivel.optional().catch(undefined),
  sel: z.string().optional().catch(undefined),
});
export type TerritorioSearch = z.infer<typeof territorioSearchSchema>;
