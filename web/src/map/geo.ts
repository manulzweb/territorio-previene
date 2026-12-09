export type Bounds = [number, number, number, number];

type Position = number[];
type Coordinates = Position | Coordinates[];

function walk(c: unknown, acc: Bounds) {
  if (!Array.isArray(c)) return;
  if (typeof c[0] === 'number' && typeof c[1] === 'number') {
    const [x, y] = c as [number, number];
    acc[0] = Math.min(acc[0], x);
    acc[1] = Math.min(acc[1], y);
    acc[2] = Math.max(acc[2], x);
    acc[3] = Math.max(acc[3], y);
    return;
  }
  for (const child of c as Coordinates[]) walk(child, acc);
}

/** Bounding box of any set of GeoJSON geometries; `null` if empty. */
export function boundsOf(geometries: ({ coordinates: unknown } | null | undefined)[]): Bounds | null {
  const acc: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const g of geometries) if (g) walk(g.coordinates, acc);
  return Number.isFinite(acc[0]) ? acc : null;
}
