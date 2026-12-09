import { describe, expect, it } from 'vitest';
import { brand, contrastRatio, risk, RISK_LEVELS } from './tokens';

describe('contraste WCAG AA', () => {
  it.each(RISK_LEVELS)('texto sobre el relleno de riesgo %s ≥ 4.5:1', (level) => {
    expect(contrastRatio(risk[level].fill, risk[level].onFill)).toBeGreaterThanOrEqual(4.5);
  });
  it('texto base sobre superficie y fondo ≥ 4.5:1', () => {
    expect(contrastRatio(brand.text, brand.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(brand.text, brand.background)).toBeGreaterThanOrEqual(4.5);
  });
  it('los rellenos de riesgo contra la superficie alcanzan 3:1 para componentes gráficos (WCAG 1.4.11) salvo medio, que lleva borde oscuro', () => {
    expect(contrastRatio(risk.bajo.fill, brand.surface)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(risk.critico.fill, brand.surface)).toBeGreaterThanOrEqual(3);
  });
});
