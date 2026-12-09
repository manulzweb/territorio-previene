import { describe, expect, it } from 'vitest';
import { RISK_HEX, SURFACE_HEX, contrastRatio } from './tokens';

describe('design tokens', () => {
  it('risk colours reach 3:1 against the panel surface (WCAG non-text contrast)', () => {
    for (const hex of Object.values(RISK_HEX))
      expect(contrastRatio(hex, SURFACE_HEX.panel)).toBeGreaterThanOrEqual(3);
  });
  it('body and secondary text reach AA (4.5:1) on the page and panel surfaces', () => {
    for (const bg of [SURFACE_HEX.page, SURFACE_HEX.panel]) {
      expect(contrastRatio(SURFACE_HEX.text, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(SURFACE_HEX.muted, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
