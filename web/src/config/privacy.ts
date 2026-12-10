import { env } from './env';

/**
 * Los conteos de personas y de grupos vulnerables (menores de 5, adultos mayores, discapacidad) no se muestran en la
 * interfaz. El motor sigue usándolos para calcular el riesgo; solo se oculta su visualización.
 * Para volver a mostrarlos: VITE_SHOW_PEOPLE=true al construir la imagen web.
 */
export const SHOW_PEOPLE = env.VITE_SHOW_PEOPLE === 'true';
