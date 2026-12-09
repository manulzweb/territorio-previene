import { render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { RISK_LEVELS, risk } from '@/theme/tokens';
import { RiskBadge } from './RiskBadge';

describe('RiskBadge', () => {
  it.each(RISK_LEVELS)('el nivel %s se comunica con texto e icono, no solo con color', (l) => {
    const { container } = render(<RiskBadge level={l} score={55.5} />);
    expect(screen.getByText(new RegExp(risk[l].label))).toBeInTheDocument();
    expect(container.querySelector('svg, .anticon')).not.toBeNull();
  });
  it('no tiene violaciones axe', async () => {
    const { container } = render(
      <ul>
        {RISK_LEVELS.map((l) => (
          <li key={l}>
            <RiskBadge level={l} />
          </li>
        ))}
      </ul>,
    );
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } }); // contraste: ver contrast.test.ts (jsdom no calcula estilos)
    expect(r.violations).toEqual([]);
  });
});
