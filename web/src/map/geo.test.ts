import { describe, expect, it } from 'vitest';
import { boundsOf } from './geo';

describe('boundsOf', () => {
  it('covers points and polygons', () => {
    expect(
      boundsOf([
        { coordinates: [-74.8, 10.9] },
        {
          coordinates: [
            [
              [-74.9, 10.8],
              [-74.7, 11.0],
              [-74.8, 10.95],
            ],
          ],
        },
      ]),
    ).toEqual([-74.9, 10.8, -74.7, 11.0]);
  });
  it('returns null without geometries', () => {
    expect(boundsOf([null])).toBeNull();
  });
});
