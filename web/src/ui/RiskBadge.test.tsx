import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RiskBadge } from './RiskBadge';

describe('RiskBadge', () => {
  it('shows the level as text, not only colour', () => {
    render(<RiskBadge level="critical" />);
    expect(screen.getByText('Crítico')).toBeInTheDocument();
  });
});
