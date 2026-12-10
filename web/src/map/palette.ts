import type { Measure } from '@/lib/api/types';

export const MAP_INTERVENTION_COLOR: Record<Measure, string> = {
  relocate: '#8a4999',
  mitigate: '#245eaa',
  monitor_control: '#087f8c',
  communicate: '#526575',
};

export const DENSITY_COLORS = ['#83c5ee', '#3180bf', '#7947ad', '#42106d'] as const;
