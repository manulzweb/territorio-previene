import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Scene } from '@babylonjs/core/scene';
import { MercatorCoordinate } from 'maplibre-gl';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from 'maplibre-gl';
import type { RiskLevel } from '@/lib/api/types';
import { RISK_HEX } from '@/lib/tokens';
import { localToMercator, multiply, projectToScreen } from './mercator';

export interface ColumnInput {
  id: string;
  lng: number;
  lat: number;
  level: RiskLevel;
  score: number;
}

/** Representative score used to size a column whose level changes in a simulated scenario. */
const LEVEL_SCORE: Record<RiskLevel, number> = { low: 12, medium: 38, high: 62, critical: 88 };

/**
 * Columns are sized in screen-pixel units (multiplied by metres-per-pixel at draw time) so they stay legible
 * from the whole city (zoom 11) down to a single block (zoom 17), instead of vanishing when zoomed out.
 */
export const columnUnits = (score: number) => 2 + (Math.max(0, Math.min(100, score)) / 100) ** 1.3 * 13;
/** Constant column width: the number of people living in a property is never encoded in the map. */
const COLUMN_WIDTH_UNITS = 4.8;

/**
 * Metres per drawn pixel for columns and rings. Fixed-size markers (scale = metres per screen pixel) pile into blobs when
 * the map is zoomed out and look detached from the ground when it moves; true geographic size makes them vanish.
 * A square root of the zoom factor keeps them readable at every zoom without growing out of proportion.
 */
const SCALE_REFERENCE_M = 10;
export const dampedScale = (metersPerPixel: number): number =>
  SCALE_REFERENCE_M * Math.sqrt(metersPerPixel / SCALE_REFERENCE_M);
const METRES_PER_PIXEL_AT_ZOOM_0 = 78271.517 / 1; // equator, 512 px tiles

const rgb = (hex: string) => Color3.FromHexString(hex);

class MapCamera extends FreeCamera {
  readonly clip = new Matrix();
  private readonly identity = Matrix.Identity();
  override getViewMatrix(): Matrix {
    return this.identity;
  }
  override getProjectionMatrix(): Matrix {
    return this.clip;
  }
}

/** Writes `data` into a thin-instance buffer, reusing the GPU buffer when the size has not changed. */
function writeBuffer(
  mesh: Mesh,
  kind: 'matrix' | 'color',
  data: Float32Array,
  stride: number,
  cache: Map<string, Float32Array>,
) {
  const previous = cache.get(`${mesh.name}:${kind}`);
  if (previous && previous.length === data.length) {
    previous.set(data);
    mesh.thinInstanceBufferUpdated(kind);
    return;
  }
  cache.set(`${mesh.name}:${kind}`, data);
  mesh.thinInstanceSetBuffer(kind, data, stride, false);
}

export interface PickResult {
  id: string;
  x: number;
  y: number;
}

/**
 * MapLibre custom layer that draws one risk column per property with Babylon.js.
 * Babylon shares MapLibre's WebGL context and depth buffer, so columns are occluded correctly by
 * native fill-extrusion zones and respect map pitch, bearing and zoom. Columns are thin instances of a
 * single box mesh: 910 properties are one draw call.
 */
export class RiskColumnsLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;

  private map: MapLibreMap | null = null;
  private engine: Engine | null = null;
  private scene: Scene | null = null;
  private camera: MapCamera | null = null;
  private columns: Mesh | null = null;
  private rings: Mesh | null = null;
  private beacon: Mesh | null = null;
  private beaconMaterial: StandardMaterial | null = null;

  private items: ColumnInput[] = [];
  private index = new Map<string, number>();
  private origin = { x: 0, y: 0, lng: 0, lat: 0 };
  private metersToUnits = 1;
  private localPos: [number, number][] = [];
  private current = new Float32Array(0);
  private target = new Float32Array(0);
  private colors = new Float32Array(0);
  private levels: RiskLevel[] = [];
  private visible = true;
  private selected: string | null = null;
  private hovered: string | null = null;
  private after: Map<string, RiskLevel> | null = null;
  private lastClip: Float64Array | null = null;
  private pulse = false;
  private startedAt = 0;
  /** Metres per screen pixel at the origin; recomputed when the zoom changes. */
  private mpp = 20;
  private pulseTimer: number | null = null;
  private readonly buffers = new Map<string, Float32Array>();
  private dirtyColors = true;
  private dirtyMatrices = true;

  constructor(
    id: string,
    private readonly onError: (error: unknown) => void,
  ) {
    this.id = id;
  }

  // --- public API -----------------------------------------------------------------------------

  setData(items: ColumnInput[]) {
    this.items = items;
    this.index = new Map(items.map((item, i) => [item.id, i]));
    this.levels = items.map((i) => i.level);
    let lng = 0;
    let lat = 0;
    for (const item of items) {
      lng += item.lng;
      lat += item.lat;
    }
    const n = Math.max(items.length, 1);
    const merc = MercatorCoordinate.fromLngLat({ lng: lng / n, lat: lat / n });
    this.origin = { x: merc.x, y: merc.y, lng: lng / n, lat: lat / n };
    this.metersToUnits = merc.meterInMercatorCoordinateUnits();
    this.localPos = items.map((item) => {
      const m = MercatorCoordinate.fromLngLat({ lng: item.lng, lat: item.lat });
      return [(m.x - merc.x) / this.metersToUnits, -(m.y - merc.y) / this.metersToUnits];
    });
    const previous = this.current;
    this.current = new Float32Array(items.length);
    this.target = new Float32Array(items.length);
    items.forEach((_, i) => {
      this.target[i] = this.heightOf(i);
      // Re-use the previous height when the list is only filtered, so columns do not pop.
      this.current[i] = previous.length === 0 ? 0 : (this.target[i] ?? 0);
    });
    this.dirtyColors = true;
    this.dirtyMatrices = true;
    this.apply();
    this.map?.triggerRepaint();
  }

  /** `null` shows today's levels; a map shows the projected level after the intervention plan. */
  setScenario(after: Map<string, RiskLevel> | null) {
    this.after = after;
    this.levels = this.items.map((item) => after?.get(item.id) ?? item.level);
    this.items.forEach((_, i) => (this.target[i] = this.heightOf(i)));
    this.dirtyColors = true;
    this.map?.triggerRepaint();
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    this.map?.triggerRepaint();
  }

  setPulse(pulse: boolean) {
    this.pulse = pulse;
    this.map?.triggerRepaint();
  }

  setSelected(id: string | null) {
    this.selected = id;
    this.dirtyColors = true;
    this.map?.triggerRepaint();
  }

  setHovered(id: string | null) {
    if (id === this.hovered) return;
    this.hovered = id;
    this.dirtyColors = true;
    this.map?.triggerRepaint();
  }

  /** Nearest column to a pointer position (CSS pixels relative to the map canvas). */
  pickAt(px: number, py: number): PickResult | null {
    const map = this.map;
    const clip = this.lastClip;
    if (!map || !clip || !this.visible) return null;
    const { clientWidth: w, clientHeight: h } = map.getCanvas();
    let best: PickResult | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < this.items.length; i += 1) {
      const pos = this.localPos[i];
      if (!pos) continue;
      const height = (this.current[i] ?? 0) * this.mpp;
      const base = projectToScreen(clip, [pos[0], pos[1], 0], w, h);
      const top = projectToScreen(clip, [pos[0], pos[1], height], w, h);
      if (!base || !top) continue;
      // Distance from the pointer to the vertical segment base-top.
      const dx = top.x - base.x;
      const dy = top.y - base.y;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - base.x) * dx + (py - base.y) * dy) / len2));
      const cx = base.x + t * dx;
      const cy = base.y + t * dy;
      const dist = Math.hypot(px - cx, py - cy);
      const item = this.items[i];
      if (dist > 8 || !item) continue;
      // Prefer the column closest to the camera when several overlap.
      const score = dist + top.depth * 8;
      if (score < bestScore) {
        bestScore = score;
        best = { id: item.id, x: top.x, y: top.y };
      }
    }
    return best;
  }

  /** Screen position (CSS pixels) of the top of a column, for labels. */
  screenPositionOf(id: string): { x: number; y: number } | null {
    const i = this.index.get(id);
    const map = this.map;
    const clip = this.lastClip;
    const pos = i === undefined ? undefined : this.localPos[i];
    if (i === undefined || !map || !clip || !pos) return null;
    const { clientWidth: w, clientHeight: h } = map.getCanvas();
    return projectToScreen(clip, [pos[0], pos[1], (this.current[i] ?? 0) * this.mpp], w, h);
  }

  // --- MapLibre custom layer interface -----------------------------------------------------------

  onAdd(map: MapLibreMap, gl: WebGL2RenderingContext) {
    this.map = map;
    try {
      const engine = new Engine(gl, false, { stencil: false, antialias: false }, false);
      // MapLibre binds its own uniform buffers; Babylon falls back to plain uniforms so they never clash.
      engine.disableUniformBuffers = true;
      // MapLibre owns the canvas size; Babylon must never resize it.
      engine.resize = () => undefined;
      engine.setSize = () => false;
      const scene = new Scene(engine);
      scene.autoClear = false;
      scene.autoClearDepthAndStencil = false;
      scene.useRightHandedSystem = true;
      scene.clearColor = new Color4(0, 0, 0, 0);
      scene.skipFrustumClipping = true;
      const camera = new MapCamera('map-camera', Vector3.Zero(), scene);
      scene.activeCamera = camera;

      const sky = new HemisphericLight('sky', new Vector3(0.1, 0.2, 1), scene);
      sky.intensity = 0.85;
      sky.groundColor = new Color3(0.25, 0.28, 0.35);
      sky.specular = Color3.Black();
      const sun = new DirectionalLight('sun', new Vector3(-0.5, 0.35, -0.8), scene);
      sun.intensity = 0.65;
      sun.specular = Color3.Black();

      const material = new StandardMaterial('columns', scene);
      material.backFaceCulling = false;
      material.specularColor = Color3.Black();
      material.diffuseColor = Color3.White();
      const columns = CreateBox('columns', { size: 1 }, scene);
      columns.material = material;
      columns.alwaysSelectAsActiveMesh = true;
      columns.isPickable = false;

      const ringMaterial = new StandardMaterial('rings', scene);
      ringMaterial.backFaceCulling = false;
      ringMaterial.disableLighting = true;
      ringMaterial.emissiveColor = Color3.White();
      ringMaterial.specularColor = Color3.Black();
      const rings = CreateDisc('rings', { radius: 1, tessellation: 40 }, scene);
      rings.material = ringMaterial;
      rings.hasVertexAlpha = true;
      rings.alwaysSelectAsActiveMesh = true;
      rings.isPickable = false;

      const beaconMaterial = new StandardMaterial('beacon', scene);
      beaconMaterial.backFaceCulling = false;
      beaconMaterial.disableLighting = true;
      beaconMaterial.emissiveColor = Color3.White();
      beaconMaterial.alpha = 0.32;
      const beacon = CreateBox('beacon', { size: 1 }, scene);
      beacon.material = beaconMaterial;
      beacon.alwaysSelectAsActiveMesh = true;
      beacon.isPickable = false;
      beacon.setEnabled(false);

      this.engine = engine;
      this.scene = scene;
      this.camera = camera;
      this.columns = columns;
      this.rings = rings;
      this.beacon = beacon;
      this.beaconMaterial = beaconMaterial;
      this.startedAt = performance.now();
      this.dirtyColors = true;
      this.dirtyMatrices = true;
      this.apply();
    } catch (error) {
      this.onError(error);
    }
  }

  onRemove() {
    if (this.pulseTimer !== null) window.clearTimeout(this.pulseTimer);
    this.pulseTimer = null;
    this.scene?.dispose();
    this.engine?.dispose();
    this.engine = null;
    this.scene = null;
    this.camera = null;
    this.columns = null;
    this.rings = null;
    this.beacon = null;
    this.map = null;
    this.lastClip = null;
    this.buffers.clear();
  }

  render(gl: WebGL2RenderingContext, options: CustomRenderMethodInput) {
    const { engine, scene, camera } = this;
    if (!engine || !scene || !camera || !this.map) return;
    const clip = multiply(
      options.defaultProjectionData.mainMatrix,
      localToMercator(this.origin, this.metersToUnits),
    );
    this.lastClip = clip;
    if (!this.visible || this.items.length === 0) return;
    try {
      this.syncScale();
      const animating = this.step();
      if (this.dirtyColors || this.dirtyMatrices) this.apply();
      Matrix.FromArrayToRef(Array.from(clip), 0, camera.clip);
      this.updateRings();
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.SCISSOR_TEST);
      engine.wipeCaches(true);
      scene.render(false);
      // Hand the GL state back to MapLibre.
      gl.bindVertexArray(null);
      engine.wipeCaches(true);
      if (animating) this.map.triggerRepaint();
      else if (this.pulse && this.hasCritical()) this.schedulePulse();
    } catch (error) {
      this.onError(error);
    }
  }

  // --- internals ---------------------------------------------------------------------------------

  private heightOf(i: number): number {
    const item = this.items[i];
    if (!item) return 0;
    const after = this.after?.get(item.id);
    return columnUnits(after ? Math.min(item.score, LEVEL_SCORE[after]) : item.score);
  }

  /** The pulse only needs ~15 fps: repainting the whole map every frame would drain batteries and software GL. */
  private schedulePulse() {
    if (this.pulseTimer !== null) return;
    this.pulseTimer = window.setTimeout(() => {
      this.pulseTimer = null;
      this.map?.triggerRepaint();
    }, 66);
  }

  /** Keeps column size proportional to the screen when the zoom changes. */
  private syncScale() {
    const map = this.map;
    if (!map) return;
    const raw =
      (METRES_PER_PIXEL_AT_ZOOM_0 * Math.cos((this.origin.lat * Math.PI) / 180)) / 2 ** map.getZoom();
    const mpp = dampedScale(raw);
    if (Math.abs(mpp - this.mpp) / this.mpp > 0.01) {
      this.mpp = mpp;
      this.dirtyMatrices = true;
    }
  }

  private hasCritical(): boolean {
    return this.levels.includes('critical');
  }

  /** Eases current heights toward the targets; returns whether anything is still moving. */
  private step(): boolean {
    let moving = false;
    for (let i = 0; i < this.current.length; i += 1) {
      const to = this.target[i] ?? 0;
      const from = this.current[i] ?? 0;
      const diff = to - from;
      if (Math.abs(diff) > 0.4) {
        this.current[i] = from + diff * 0.12;
        moving = true;
      } else if (diff !== 0) {
        this.current[i] = to;
      }
    }
    if (moving) this.dirtyMatrices = true;
    return moving;
  }

  private apply() {
    const columns = this.columns;
    if (!columns || !this.scene) return;
    const n = this.items.length;
    if (this.dirtyMatrices || this.colors.length !== n * 4) {
      const matrices = new Float32Array(n * 16);
      const scratch = new Matrix();
      const scale = new Vector3();
      const position = new Vector3();
      for (let i = 0; i < n; i += 1) {
        const item = this.items[i];
        const pos = this.localPos[i];
        if (!item || !pos) continue;
        const h = Math.max((this.current[i] ?? 0) * this.mpp, 1);
        const w = Math.max(COLUMN_WIDTH_UNITS * this.mpp, 6);
        scale.set(w, w, h);
        position.set(pos[0], pos[1], h / 2);
        Matrix.ComposeToRef(scale, Quaternion.Identity(), position, scratch);
        scratch.copyToArray(matrices, i * 16);
      }
      writeBuffer(columns, 'matrix', matrices, 16, this.buffers);
      this.dirtyMatrices = false;
    }
    if (this.dirtyColors || this.colors.length !== n * 4) {
      const colors = new Float32Array(n * 4);
      const lift = new Color3();
      for (let i = 0; i < n; i += 1) {
        const item = this.items[i];
        if (!item) continue;
        const level = this.levels[i] ?? item.level;
        const base = rgb(RISK_HEX[level]);
        const emphasised = item.id === this.selected || item.id === this.hovered;
        lift.copyFrom(base);
        if (emphasised)
          lift.set(
            Math.min(1, base.r * 0.5 + 0.55),
            Math.min(1, base.g * 0.5 + 0.55),
            Math.min(1, base.b * 0.5 + 0.55),
          );
        // Deprioritise unchanged columns slightly when a scenario is on, so the changes stand out.
        const dim = this.after && !this.after.has(item.id) && !emphasised ? 0.82 : 1;
        colors[i * 4] = lift.r * dim;
        colors[i * 4 + 1] = lift.g * dim;
        colors[i * 4 + 2] = lift.b * dim;
        colors[i * 4 + 3] = 1;
      }
      this.colors = colors;
      writeBuffer(columns, 'color', colors, 4, this.buffers);
      this.dirtyColors = false;
    }
    this.updateBeacon();
  }

  private updateBeacon() {
    const beacon = this.beacon;
    if (!beacon) return;
    const i = this.selected ? this.index.get(this.selected) : undefined;
    const pos = i === undefined ? undefined : this.localPos[i];
    if (i === undefined || !pos) {
      beacon.setEnabled(false);
      return;
    }
    const level = this.levels[i] ?? 'low';
    this.beaconMaterial?.emissiveColor.copyFrom(rgb(RISK_HEX[level]));
    const height = 0.8 * this.mpp;
    beacon.scaling.set(9 * this.mpp, 9 * this.mpp, height);
    beacon.position.set(pos[0], pos[1], height / 2);
    beacon.setEnabled(true);
  }

  /** Pulsing ground rings under critical properties (static ring when reduced motion is on). */
  private updateRings() {
    const rings = this.rings;
    if (!rings) return;
    const critical: number[] = [];
    for (let i = 0; i < this.items.length; i += 1) if (this.levels[i] === 'critical') critical.push(i);
    const matrices = new Float32Array(critical.length * 16);
    const colors = new Float32Array(critical.length * 4);
    const t = ((performance.now() - this.startedAt) % 2600) / 2600;
    const scratch = new Matrix();
    const scale = new Vector3();
    const position = new Vector3();
    const color = rgb(RISK_HEX.critical);
    critical.forEach((i, k) => {
      const pos = this.localPos[i];
      if (!pos) return;
      const phase = this.pulse ? (t + (i % 7) / 7) % 1 : 0.35;
      const radius = (5 + phase * 13) * this.mpp;
      scale.set(radius, radius, 1);
      position.set(pos[0], pos[1], 1.5 + this.mpp * 0.2);
      Matrix.ComposeToRef(scale, Quaternion.Identity(), position, scratch);
      scratch.copyToArray(matrices, k * 16);
      colors[k * 4] = color.r;
      colors[k * 4 + 1] = color.g;
      colors[k * 4 + 2] = color.b;
      colors[k * 4 + 3] = this.pulse ? 0.35 * (1 - phase) : 0.16;
    });
    writeBuffer(rings, 'matrix', matrices, 16, this.buffers);
    writeBuffer(rings, 'color', colors, 4, this.buffers);
    rings.setEnabled(critical.length > 0);
  }
}
