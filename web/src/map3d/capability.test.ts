import { describe, expect, it } from 'vitest';
import { initialView } from './capability';

describe('initialView', () => {
  it('uses the flat map when WebGL2 is missing, whatever was stored', () => {
    expect(initialView({ available: false, constrained: false })).toBe('2d');
  });

  it('starts in 3D on capable devices and 2D on constrained ones', () => {
    window.localStorage.clear();
    expect(initialView({ available: true, constrained: false })).toBe('3d');
    expect(initialView({ available: true, constrained: true })).toBe('2d');
  });

  it('respects the last choice made by the person', () => {
    window.localStorage.setItem('prevenia.map.view', '3d');
    expect(initialView({ available: true, constrained: true })).toBe('3d');
    window.localStorage.clear();
  });
});
