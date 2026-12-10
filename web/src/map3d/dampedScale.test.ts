import { describe, expect, it } from 'vitest';
import { dampedScale } from './RiskColumnsLayer';

describe('dampedScale', () => {
  it('es identidad en la escala de referencia', () => {
    expect(dampedScale(10)).toBeCloseTo(10);
  });
  it('crece más despacio que la escala real al alejar el mapa', () => {
    expect(dampedScale(40)).toBeCloseTo(20);
    expect(dampedScale(40)).toBeLessThan(40);
  });
  it('es monótona', () => {
    expect(dampedScale(2)).toBeLessThan(dampedScale(5));
  });
});
