import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { mapUnavailableText } from './mapUnavailable';

describe('mapUnavailableText', () => {
  it('explains that nothing is published yet', () => {
    expect(mapUnavailableText(new ApiError(409, 'x', 'NO_PUBLISHED_EDITION'))).toMatch(
      /Aún no hay datos publicados/,
    );
  });
  it('keeps the generic text for other failures', () => {
    expect(mapUnavailableText(new ApiError(500, 'x'))).toMatch(/no está disponible/);
    expect(mapUnavailableText(undefined)).toMatch(/no está disponible/);
  });
});
