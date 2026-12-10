import { describe, expect, it } from 'vitest';
import { civic, riskText, threatColors } from '@/theme/tokens';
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
  it('risk labels, action and focus tokens reach their applicable contrast thresholds', () => {
    for (const color of Object.values(riskText)) {
      expect(contrastRatio(color, civic.surface)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(civic.action, civic.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(civic.focus, civic.background)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(civic.controlBorder, civic.surface)).toBeGreaterThanOrEqual(3);
    for (const color of Object.values(threatColors)) {
      expect(contrastRatio(color, civic.surface)).toBeGreaterThanOrEqual(3);
    }
  });
});
