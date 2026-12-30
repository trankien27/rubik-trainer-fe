import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CfopCategoryKey } from '../data/cfopHandbook';

export interface ParsedMove {
  token: string;
  axis: 'x' | 'y' | 'z';
  layerTest: (x: number, y: number, z: number) => boolean;
  /** Signed quarter-turns: +1 = +90deg, -1 = -90deg, +2 = +180deg, -2 = -180deg */
  quarterTurns: number;
}

const MOVE_DEFS: Record<
  string,
  { axis: 'x' | 'y' | 'z'; dir: 1 | -1; layerTest: (x: number, y: number, z: number) => boolean }
> = {
  R: { axis: 'x', dir: -1, layerTest: (x) => x === 1 },
  r: { axis: 'x', dir: -1, layerTest: (x) => x >= 0 },
  x: { axis: 'x', dir: -1, layerTest: () => true },
  L: { axis: 'x', dir: 1, layerTest: (x) => x === -1 },
  l: { axis: 'x', dir: 1, layerTest: (x) => x <= 0 },
  M: { axis: 'x', dir: 1, layerTest: (x) => x === 0 },

  U: { axis: 'y', dir: -1, layerTest: (_, y) => y === 1 },
  u: { axis: 'y', dir: -1, layerTest: (_, y) => y >= 0 },
  y: { axis: 'y', dir: -1, layerTest: () => true },
  D: { axis: 'y', dir: 1, layerTest: (_, y) => y === -1 },
  d: { axis: 'y', dir: 1, layerTest: (_, y) => y <= 0 },
  E: { axis: 'y', dir: 1, layerTest: (_, y) => y === 0 },

  F: { axis: 'z', dir: -1, layerTest: (_, __, z) => z === 1 },
  f: { axis: 'z', dir: -1, layerTest: (_, __, z) => z >= 0 },
  z: { axis: 'z', dir: -1, layerTest: () => true },
  S: { axis: 'z', dir: -1, layerTest: (_, __, z) => z === 0 },
  B: { axis: 'z', dir: 1, layerTest: (_, __, z) => z === -1 },
  b: { axis: 'z', dir: 1, layerTest: (_, __, z) => z <= 0 },
};

export function parseAlgorithm(raw: string): ParsedMove[] {
  const tokens = raw
    .replace(/[()]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const moves: ParsedMove[] = [];
  for (const rawToken of tokens) {
    // Normalize wide moves Rw/Lw/Uw/Dw/Fw/Bw -> r/l/u/d/f/b and uppercase cube rotations X/Y/Z -> x/y/z
    let token = rawToken;
    if (/^[RLUDFB]w/.test(token)) {
      token = token[0].toLowerCase() + token.slice(2);
    } else if (/^[XYZ]/.test(token)) {
      token = token[0].toLowerCase() + token.slice(1);
    }
    const match = token.match(/^([RLUDFBrludfbMESxyz])(2'?|'|2)?$/);
    if (!match) continue;

    const base = match[1];
    const mod = match[2] ?? '';
    const def = MOVE_DEFS[base];
    if (!def) continue;

    let mult = 1;
    if (mod === "'") mult = -1;
    else if (mod === '2') mult = 2;
    else if (mod === "2'") mult = -2;

    moves.push({
      token: rawToken,
      axis: def.axis,
      layerTest: def.layerTest,
      quarterTurns: def.dir * mult,
    });
  }
  return moves;
}

// Matte Frosted Speedcube Palette (Moyu Weilong / QiYi Tornado V3 inspired)
const MATTE_COLORS = {
  U: 0xf4cf2b, // Soft vivid Yellow
  D: 0xf3f4f6, // Clean Matte White
  F: 0x2563eb, // Frosted Royal Blue
  R: 0xdc2626, // Matte Crimson Red
  B: 0x16a34a, // Matte Emerald Green
  L: 0xea580c, // Matte Warm Orange
  MUTED: 0x4b5563, // Sleek dark matte slate for non-focus stickers
  BODY: 0x1b1d22, // Dark matte charcoal plastic body
};

function createRoundedStickerGeometry(size = 0.78, radius = 0.13): THREE.ShapeGeometry {
  const half = size / 2;
  const r = Math.min(radius, half * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);
  return new THREE.ShapeGeometry(shape, 8);
}

function getAxisVector(axis: 'x' | 'y' | 'z'): THREE.Vector3 {
  if (axis === 'x') return new THREE.Vector3(1, 0, 0);
  if (axis === 'y') return new THREE.Vector3(0, 1, 0);
  return new THREE.Vector3(0, 0, 1);
}

interface CubieTransform {
  x: number;
  y: number;
  z: number;
  quat: THREE.Quaternion;
}

function applyMoveToSnapshot(snapshot: CubieTransform[], move: ParsedMove): CubieTransform[] {
  const angle = move.quarterTurns * (Math.PI / 2);
  const axisVec = getAxisVector(move.axis);
  const rotQuat = new THREE.Quaternion().setFromAxisAngle(axisVec, angle);

  return snapshot.map((c) => {
    if (!move.layerTest(c.x, c.y, c.z)) {
      return { x: c.x, y: c.y, z: c.z, quat: c.quat.clone() };
    }
    const v = new THREE.Vector3(c.x, c.y, c.z).applyQuaternion(rotQuat);
    return {
      x: Math.round(v.x),
      y: Math.round(v.y),
      z: Math.round(v.z),
      quat: rotQuat.clone().multiply(c.quat),
    };
  });
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export interface MatteCubeCallbacks {
  onStateChange?: (state: {
    playing: boolean;
    progress: number;
    currentStep: number;
    totalSteps: number;
  }) => void;
}

export class MatteRubik3DController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private cubeRoot: THREE.Group;
  private cubieMeshes: THREE.Group[] = [];
  private moves: ParsedMove[];
  private snapshots: CubieTransform[][] = [];

  private rafId: number | null = null;
  private resizeObserver: ResizeObserver;
  private lastFrameTime = 0;
  private disposed = false;

  // Playback state: float in [0, moves.length]
  private position = 0;
  private playing = false;
  private targetStep: number | null = null;
  private tempoScale = 1;
  private callbacks: MatteCubeCallbacks;

  // Orbit camera spherical coordinates
  private theta = 0.62; // horizontal angle
  private phi = 1.08;   // vertical angle from +Y
  private defaultPhi = 1.08;
  private radius = 8.6;
  private targetTheta = 0.62;
  private targetPhi = 1.08;
  private dragging = false;
  private lastPtrX = 0;
  private lastPtrY = 0;

  // Bound event listeners
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: () => void;

  constructor(
    container: HTMLElement,
    options: {
      algorithm: string;
      category: CfopCategoryKey;
      fullColor: boolean;
      startSolved?: boolean;
      setupMoves?: string;
      tempoScale?: number;
      callbacks?: MatteCubeCallbacks;
    }
  ) {
    this.container = container;
    this.moves = parseAlgorithm(options.algorithm);
    this.tempoScale = options.tempoScale ?? 1;
    this.callbacks = options.callbacks ?? {};

    // Renderer with crisp antialiasing & soft ACES tone mapping
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.cursor = 'grab';
    this.container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    const w = container.clientWidth || 340;
    const h = container.clientHeight || 240;
    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 50);
    this.renderer.setSize(w, h, false);

    // Soft 3-point Matte Studio Lighting (zero harsh glare)
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xd4d4d8, 1.35);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
    keyLight.position.set(5, 8, 6);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.55);
    fillLight.position.set(-6, 3, 5);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.45);
    rimLight.position.set(-2, -6, -6);
    this.scene.add(rimLight);

    // Build 27 Matte Frosted Cubies
    this.cubeRoot = new THREE.Group();
    this.scene.add(this.cubeRoot);
    this.buildCubies(options.category, options.fullColor);

    // Higher top-down viewing angle for Last-Layer categories (ZBLL / PLL / OLL) so top stickers are crystal clear
    if (options.category === 'zbll' || options.category === 'pll' || options.category === 'oll') {
      this.defaultPhi = 0.86;
      this.phi = 0.86;
      this.targetPhi = 0.86;
    }

    // Precompute exact snapshots:
    // If setupMoves is provided: start solved -> apply setupMoves -> then animate algorithm moves.
    // Else for alg mode: start from inverse -> ends solved.
    // Else for scramble mode (startSolved): start solved -> ends scrambled.
    this.computeSnapshots(Boolean(options.startSolved), options.setupMoves);
    this.applyPosition(0);
    this.updateCamera(true);
    this.emitState();

    // Pointer orbit interaction
    this.onPointerDownBound = (e) => {
      this.dragging = true;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
      this.renderer.domElement.style.cursor = 'grabbing';
      this.renderer.domElement.setPointerCapture(e.pointerId);
    };
    this.onPointerMoveBound = (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPtrX;
      const dy = e.clientY - this.lastPtrY;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
      this.targetTheta -= dx * 0.01;
      this.targetPhi = Math.max(0.25, Math.min(Math.PI - 0.25, this.targetPhi - dy * 0.01));
    };
    this.onPointerUpBound = () => {
      this.dragging = false;
      this.renderer.domElement.style.cursor = 'grab';
    };

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerUpBound);

    this.resizeObserver = new ResizeObserver(() => {
      if (this.disposed) return;
      const nw = this.container.clientWidth;
      const nh = this.container.clientHeight;
      if (nw > 0 && nh > 0) {
        this.camera.aspect = nw / nh;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(nw, nh, false);
      }
    });
    this.resizeObserver.observe(this.container);

    // Start render loop
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private buildCubies(category: CfopCategoryKey, fullColor: boolean) {
    const bodyGeo = new RoundedBoxGeometry(0.955, 0.955, 0.955, 5, 0.115);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: MATTE_COLORS.BODY,
      roughness: 0.72,
      metalness: 0.04,
    });
    const stickerGeo = createRoundedStickerGeometry(0.77, 0.13);

    const makeStickerMat = (hex: number) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.56,
        metalness: 0.02,
      });

    const mats = {
      U: makeStickerMat(MATTE_COLORS.U),
      D: makeStickerMat(MATTE_COLORS.D),
      F: makeStickerMat(MATTE_COLORS.F),
      R: makeStickerMat(MATTE_COLORS.R),
      B: makeStickerMat(MATTE_COLORS.B),
      L: makeStickerMat(MATTE_COLORS.L),
      MUTED: makeStickerMat(MATTE_COLORS.MUTED),
    };

    const offset = 0.482;

    const pickColor = (
      face: 'U' | 'D' | 'F' | 'R' | 'B' | 'L',
      y: number
    ): THREE.MeshStandardMaterial => {
      if (fullColor || category === 'pll' || category === 'zbll') return mats[face];
      if (category === 'oll') {
        // Highlight Yellow U stickers + subtle solved bottom 2 layers; mute U-layer side stickers
        if (face === 'U') return mats.U;
        if (y === 1) return mats.MUTED;
        return mats[face];
      }
      // F2L: highlight bottom 2 layers (y <= 0), mute top layer (y === 1)
      if (y === 1) return mats.MUTED;
      return mats[face];
    };

    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          const group = new THREE.Group();
          const body = new THREE.Mesh(bodyGeo, bodyMat);
          group.add(body);

          if (y === 1) {
            const s = new THREE.Mesh(stickerGeo, pickColor('U', y));
            s.position.set(0, offset, 0);
            s.rotation.x = -Math.PI / 2;
            group.add(s);
          }
          if (y === -1) {
            const s = new THREE.Mesh(stickerGeo, pickColor('D', y));
            s.position.set(0, -offset, 0);
            s.rotation.x = Math.PI / 2;
            group.add(s);
          }
          if (z === 1) {
            const s = new THREE.Mesh(stickerGeo, pickColor('F', y));
            s.position.set(0, 0, offset);
            group.add(s);
          }
          if (z === -1) {
            const s = new THREE.Mesh(stickerGeo, pickColor('B', y));
            s.position.set(0, 0, -offset);
            s.rotation.y = Math.PI;
            group.add(s);
          }
          if (x === 1) {
            const s = new THREE.Mesh(stickerGeo, pickColor('R', y));
            s.position.set(offset, 0, 0);
            s.rotation.y = Math.PI / 2;
            group.add(s);
          }
          if (x === -1) {
            const s = new THREE.Mesh(stickerGeo, pickColor('L', y));
            s.position.set(-offset, 0, 0);
            s.rotation.y = -Math.PI / 2;
            group.add(s);
          }

          this.cubeRoot.add(group);
          this.cubieMeshes.push(group);
        }
      }
    }
  }

  private computeSnapshots(startSolved = false, setupMoves?: string) {
    // Base solved snapshot (matches buildCubies iteration order)
    let state: CubieTransform[] = [];
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          state.push({ x, y, z, quat: new THREE.Quaternion() });
        }
      }
    }

    if (setupMoves !== undefined) {
      const setupParsed = parseAlgorithm(setupMoves);
      for (const m of setupParsed) {
        state = applyMoveToSnapshot(state, m);
      }
    } else if (!startSolved) {
      // Apply inverse moves to get starting unsolved case
      for (let i = this.moves.length - 1; i >= 0; i--) {
        const m = this.moves[i];
        state = applyMoveToSnapshot(state, {
          ...m,
          quarterTurns: -m.quarterTurns,
        });
      }
    }

    this.snapshots = [state];
    for (const move of this.moves) {
      state = applyMoveToSnapshot(state, move);
      this.snapshots.push(state);
    }
  }

  private applyPosition(pos: number) {
    const total = this.moves.length;
    const clamped = Math.max(0, Math.min(total, pos));
    this.position = clamped;

    const baseIdx = Math.min(Math.floor(clamped), total);
    const frac = clamped - baseIdx;
    const snap = this.snapshots[baseIdx];
    const spacing = 1.015;

    if (frac <= 0.0001 || baseIdx >= total) {
      for (let i = 0; i < this.cubieMeshes.length; i++) {
        const c = snap[i];
        const mesh = this.cubieMeshes[i];
        mesh.position.set(c.x * spacing, c.y * spacing, c.z * spacing);
        mesh.quaternion.copy(c.quat);
      }
      return;
    }

    const move = this.moves[baseIdx];
    const eased = easeInOutCubic(frac);
    const angle = move.quarterTurns * (Math.PI / 2) * eased;
    const rotQuat = new THREE.Quaternion().setFromAxisAngle(getAxisVector(move.axis), angle);

    for (let i = 0; i < this.cubieMeshes.length; i++) {
      const c = snap[i];
      const mesh = this.cubieMeshes[i];
      if (move.layerTest(c.x, c.y, c.z)) {
        const v = new THREE.Vector3(c.x * spacing, c.y * spacing, c.z * spacing).applyQuaternion(rotQuat);
        mesh.position.copy(v);
        mesh.quaternion.copy(rotQuat).multiply(c.quat);
      } else {
        mesh.position.set(c.x * spacing, c.y * spacing, c.z * spacing);
        mesh.quaternion.copy(c.quat);
      }
    }
  }

  private updateCamera(instant = false) {
    if (instant) {
      this.theta = this.targetTheta;
      this.phi = this.targetPhi;
    } else {
      this.theta += (this.targetTheta - this.theta) * 0.18;
      this.phi += (this.targetPhi - this.phi) * 0.18;
    }
    const sinPhi = Math.sin(this.phi);
    this.camera.position.set(
      this.radius * sinPhi * Math.sin(this.theta),
      this.radius * Math.cos(this.phi),
      this.radius * sinPhi * Math.cos(this.theta)
    );
    this.camera.lookAt(0, 0, 0);
  }

  private emitState() {
    const total = this.moves.length;
    this.callbacks.onStateChange?.({
      playing: this.playing,
      progress: total > 0 ? this.position / total : 0,
      currentStep: Math.min(total, Math.floor(this.position + 0.0001)),
      totalSteps: total,
    });
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    // Base speed: ~2.1 moves/sec * tempoScale
    const movesPerSec = 2.1 * this.tempoScale;
    let moved = false;

    if (this.targetStep !== null) {
      const diff = this.targetStep - this.position;
      const stepDelta = Math.sign(diff) * Math.min(Math.abs(diff), movesPerSec * 1.25 * dt);
      this.applyPosition(this.position + stepDelta);
      moved = true;
      if (Math.abs(this.targetStep - this.position) < 0.001) {
        this.applyPosition(this.targetStep);
        this.targetStep = null;
      }
    } else if (this.playing) {
      const next = this.position + movesPerSec * dt;
      if (next >= this.moves.length) {
        this.applyPosition(this.moves.length);
        this.playing = false;
      } else {
        this.applyPosition(next);
      }
      moved = true;
    }

    if (moved) this.emitState();
    this.updateCamera(false);
    this.renderer.render(this.scene, this.camera);
  };

  setTempo(tempo: number) {
    this.tempoScale = tempo;
  }

  togglePlay() {
    this.targetStep = null;
    if (this.playing) {
      this.playing = false;
    } else {
      if (this.position >= this.moves.length - 0.001) {
        this.applyPosition(0);
      }
      this.playing = true;
    }
    this.emitState();
  }

  jumpToStart() {
    this.playing = false;
    this.targetStep = null;
    this.applyPosition(0);
    this.emitState();
  }

  jumpToEnd() {
    this.playing = false;
    this.targetStep = null;
    this.applyPosition(this.moves.length);
    this.emitState();
  }

  stepForward() {
    this.playing = false;
    const next = Math.min(this.moves.length, Math.floor(this.position + 0.001) + 1);
    this.targetStep = next;
    this.emitState();
  }

  stepBack() {
    this.playing = false;
    const prev = Math.max(0, Math.ceil(this.position - 0.001) - 1);
    this.targetStep = prev;
    this.emitState();
  }

  jumpToStep(step: number) {
    this.playing = false;
    this.targetStep = null;
    this.applyPosition(Math.max(0, Math.min(this.moves.length, step)));
    this.emitState();
  }

  scrubToRatio(ratio: number) {
    this.playing = false;
    this.targetStep = null;
    this.applyPosition(Math.max(0, Math.min(1, ratio)) * this.moves.length);
    this.emitState();
  }

  resetCamera() {
    this.targetTheta = 0.62;
    this.targetPhi = this.defaultPhi;
  }

  dispose() {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('pointercancel', this.onPointerUpBound);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
