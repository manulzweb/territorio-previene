import { describe, expect, it } from 'vitest';
import { localToMercator, multiply, projectToScreen } from './mercator';

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

describe('mercator helpers', () => {
  it('multiplies with the identity without changing the matrix', () => {
    const m = localToMercator({ x: 0.3, y: 0.47 }, 2e-8);
    expect(Array.from(multiply(identity, m))).toEqual(Array.from(m));
  });

  it('maps local metres to mercator units, flipping north to decreasing y', () => {
    const m = localToMercator({ x: 0.5, y: 0.5 }, 1e-7);
    const origin = multiply(m, [0, 0, 0, 1]);
    const north = multiply(m, [0, 100, 0, 1]);
    expect(origin[0]).toBeCloseTo(0.5);
    expect(north[1]).toBeLessThan(0.5);
  });

  it('projects to CSS pixels and rejects points behind the camera', () => {
    // Orthographic-like matrix: ndc = local / 100.
    const clip = [0.01, 0, 0, 0, 0, 0.01, 0, 0, 0, 0, 0.01, 0, 0, 0, 0, 1];
    expect(projectToScreen(clip, [0, 0, 0], 800, 600)).toMatchObject({ x: 400, y: 300 });
    expect(projectToScreen(clip, [100, 100, 0], 800, 600)).toMatchObject({ x: 800, y: 0 });
    const behind = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1];
    expect(projectToScreen(behind, [1, 1, 1], 800, 600)).toBeNull();
  });
});
