/** Column-major 4x4 matrix helpers in double precision (GL layout, `m[col * 4 + row]`). */
export type Mat4 = ArrayLike<number>;

export function multiply(a: Mat4, b: Mat4): Float64Array {
  const out = new Float64Array(16);
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += (a[k * 4 + row] ?? 0) * (b[col * 4 + k] ?? 0);
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

/** Local metres (x east, y north, z up) to Web Mercator units around `origin`. */
export function localToMercator(origin: { x: number; y: number }, metersToUnits: number): Float64Array {
  const s = metersToUnits;
  // prettier-ignore
  return Float64Array.from([
    s, 0, 0, 0,
    0, -s, 0, 0,
    0, 0, s, 0,
    origin.x, origin.y, 0, 1,
  ]);
}

/** Projects a local-space point with a clip matrix; returns CSS pixels and clip depth, or null if behind the camera. */
export function projectToScreen(
  clip: Mat4,
  point: readonly [number, number, number],
  width: number,
  height: number,
): { x: number; y: number; depth: number } | null {
  const [x, y, z] = point;
  const cx = (clip[0] ?? 0) * x + (clip[4] ?? 0) * y + (clip[8] ?? 0) * z + (clip[12] ?? 0);
  const cy = (clip[1] ?? 0) * x + (clip[5] ?? 0) * y + (clip[9] ?? 0) * z + (clip[13] ?? 0);
  const cw = (clip[3] ?? 0) * x + (clip[7] ?? 0) * y + (clip[11] ?? 0) * z + (clip[15] ?? 0);
  const cz = (clip[2] ?? 0) * x + (clip[6] ?? 0) * y + (clip[10] ?? 0) * z + (clip[14] ?? 0);
  if (cw <= 0) return null;
  return { x: ((cx / cw + 1) / 2) * width, y: ((1 - cy / cw) / 2) * height, depth: cz / cw };
}
