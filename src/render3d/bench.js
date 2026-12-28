import * as T from '../../vendor/three/three.js';
import { COLORS, TRAY, WALL_Z, WINDOW } from '../config/stage3d.js';
import { propFor } from './props.js';
import { MAX_LOOSE } from './loose.js';
import * as glsl from './shaders.js';

/**
 * The lab bench the squishy sits on: tiles, tray, props and the blurred wall, plus the shadow that
 * the squished body really casts.
 *
 * The shadow works in three small steps. The body is flattened onto the tray along the window light and
 * straight down (two small pictures that remember how high each part was), then those are blurred, more
 * the higher they were. That gives a crisp dark line where it touches and a soft edge far away, at a cost
 * that doesn't depend on the size of the screen.
 */
const MAP = [0.28, 0.12, 2.5, 2.4]; // the lit area: center x, z, half its size, tallest height kept
const BELOW = 1.5; // the wall goes on behind the bench, so its edge can fade
const linear = (hex) => new T.Color(hex);

export class Bench {
  constructor(scene, shared) {
    this.group = new T.Group();
    scene.add(this.group);
    const [wx, wy, wz] = WINDOW, l = Math.hypot(wx, wy, wz);
    this.uniforms = {
      uLight: { value: null }, uMap: { value: new T.Vector4(...MAP) },
      uWindow: { value: new T.Vector3(wx / l, wy / l, wz / l) }, uEye: { value: new T.Vector3() },
      uBody: { value: new T.Color() }, uShade: { value: linear(COLORS.shade) }, uThrough: { value: 0 },
    };
    const lit = (o) => new T.ShaderMaterial({ ...o, uniforms: { ...o.uniforms, ...this.uniforms } });

    this.wall = new T.Mesh(new T.PlaneGeometry(26, 8), new T.ShaderMaterial({ vertexShader: glsl.BACKDROP_VERTEX, fragmentShader: glsl.BACKDROP, uniforms: { uPicture: { value: wallPicture() } } }));
    this.wall.position.set(0, 4 - BELOW - TRAY.thick, WALL_Z);
    const top = new T.PlaneGeometry(26, 14).rotateX(-Math.PI / 2);
    this.top = new T.Mesh(top, lit({
      vertexShader: glsl.BENCH_VERTEX, fragmentShader: glsl.BENCH, transparent: true,
      uniforms: {
        uTile: { value: linear(COLORS.tile) }, uTile2: { value: linear(COLORS.tile2) }, uGrout: { value: linear(COLORS.grout) }, uWall: { value: linear(COLORS.wall) },
        uTray: { value: new T.Vector4(TRAY.x, TRAY.z, TRAY.corner, TRAY.thick) }, uBack: { value: WALL_Z },
      },
    }));
    this.top.position.set(0, -TRAY.thick, WALL_Z + 7);
    this.solid = lit({ vertexShader: glsl.PROP_VERTEX, fragmentShader: glsl.PROP, side: T.DoubleSide, uniforms: { uOwn: { value: 0 } } });
    this.propLook = lit({ vertexShader: glsl.PROP_VERTEX, fragmentShader: glsl.PROP, side: T.DoubleSide, uniforms: { uOwn: { value: 1 } } });
    this.tray = new T.Mesh(tray(), this.solid);
    this.group.add(this.wall, this.top, this.tray);
    this.group.traverse((m) => { m.frustumCulled = false; });

    // ---- shadow ----
    this.slant = { value: new T.Vector2() };
    this.along = new T.Vector2(-wx / wy, -wz / wy);
    this.straight = new T.Vector2(0, 0);
    const caster = (vertexShader) => new T.ShaderMaterial({ vertexShader, fragmentShader: glsl.CAST_FRAGMENT, side: T.DoubleSide, blending: T.NoBlending, uniforms: { ...shared, uSlant: this.slant, uMap: this.uniforms.uMap } });
    this.casters = new T.Scene();
    this.shape = new T.Mesh(new T.BufferGeometry(), caster(glsl.CAST_SKIN));
    this.shape.frustumCulled = false;
    this.plainCaster = caster(glsl.CAST_PLAIN);
    this.looseCaster = caster(glsl.CAST_LOOSE);
    this.looseLook = lit({ vertexShader: glsl.LOOSE_VERTEX, fragmentShader: glsl.PROP, side: T.DoubleSide, uniforms: { uOwn: { value: 1 } } });
    this.casters.add(this.shape);
    this.eye = new T.Camera();
    this.screen = new T.Scene();
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.screen.add(this.quad);
    this.setDetail(320, 32);
  }

  /** @param size pixels across the shadow map; taps = blur samples per pixel (up to 40) */
  setDetail(size, taps) {
    if (this.size === size && this.taps === taps) return;
    this.targets?.forEach((t) => t.dispose());
    const target = () => new T.WebGLRenderTarget(size, size, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false });
    Object.assign(this, { size, taps, targets: [0, 1, 2, 3].map(target) });
    const [along, down, rough, light] = this.targets;
    const pass = (fragmentShader, uniforms) => new T.ShaderMaterial({ vertexShader: glsl.SCREEN, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: T.NoBlending });
    this.soften = pass(glsl.SOFTEN, { uAlong: { value: along.texture }, uDown: { value: down.texture }, uMap: this.uniforms.uMap, uTaps: { value: taps } });
    this.smooth = pass(glsl.SMOOTH, { uFrom: { value: rough.texture }, uStep: { value: new T.Vector2(1.3 / size, 1.3 / size) } });
    this.uniforms.uLight.value = light.texture;
  }

  /** Copies the loose pieces (render3d/loose.js) into the picture, shadows included. */
  setLoose(loose) {
    if (this.looseSeen === loose.version) return;
    this.looseSeen = loose.version;
    this.scraps ??= looseShapes().map((base) => {
      const g = new T.InstancedBufferGeometry();
      for (const name of ['position', 'normal', 'aShine']) g.setAttribute(name, base.getAttribute(name));
      if (base.index) g.setIndex(base.index);
      const parts = {};
      for (const [name, n] of [['aAt', 3], ['aUp', 3], ['aSize', 3], ['aTint', 3], ['aTurn', 1]]) { parts[name] = new T.InstancedBufferAttribute(new Float32Array(MAX_LOOSE * n), n); g.setAttribute(name, parts[name]); }
      const meshes = [new T.Mesh(g, this.looseLook), new T.Mesh(g, this.looseCaster)];
      for (const m of meshes) m.frustumCulled = false;
      this.group.add(meshes[0]); this.casters.add(meshes[1]);
      return { g, parts, meshes };
    });
    const count = this.scraps.map(() => 0);
    for (const p of loose.pieces) {
      const { parts } = this.scraps[p.shape], i = count[p.shape]++;
      parts.aAt.array.set(p.at, i * 3); parts.aUp.array.set(p.up, i * 3); parts.aSize.array.set(p.size, i * 3); parts.aTint.array.set(p.tint, i * 3); parts.aTurn.array[i] = p.turn;
    }
    this.scraps.forEach(({ g, parts, meshes }, s) => {
      g.instanceCount = count[s];
      for (const m of meshes) m.visible = count[s] > 0;
      for (const name in parts) parts[name].needsUpdate = true;
    });
  }

  /** Puts out the one small thing that belongs with a squishy (and what it leans on). */
  setProp(key) {
    if (this.propKey === key) return;
    this.propKey = key;
    this.props ??= new Map();
    if (!this.props.has(key)) this.props.set(key, propFor(key));
    const g = this.props.get(key);
    if (!this.prop) {
      this.prop = new T.Mesh(g ?? undefined, this.propLook); this.propShadow = new T.Mesh(g ?? undefined, this.plainCaster);
      this.prop.frustumCulled = this.propShadow.frustumCulled = false;
      this.group.add(this.prop); this.casters.add(this.propShadow);
    }
    this.prop.visible = this.propShadow.visible = !!g && !this.plain;
    if (g) this.prop.geometry = this.propShadow.geometry = g;
  }

  /** A simpler bench for slow devices: flat tiles without the fine texture, and no small prop. */
  setPlain(plain) {
    if (!!this.top.material.defines.PLAIN === plain) return;
    if (plain) this.top.material.defines.PLAIN = 1; else delete this.top.material.defines.PLAIN;
    this.top.material.needsUpdate = true;
    this.plain = plain; this.propKey = null;
  }

  /** Draws the shadow of the body as it is right now. `rig` holds its place on the tray. */
  castShadow(gl, geometry, rig, color) {
    const [along, down, rough, light] = this.targets, was = gl.getClearAlpha();
    this.uniforms.uBody.value.copy(color);
    this.shape.geometry = geometry;
    this.shape.matrixAutoUpdate = false;
    this.shape.matrix.copy(rig.matrixWorld);
    gl.setClearAlpha(0);
    for (const [target, slant] of [[along, this.along], [down, this.straight]]) {
      this.slant.value.copy(slant);
      gl.setRenderTarget(target); gl.clear(); gl.render(this.casters, this.eye);
    }
    for (const [target, material] of [[rough, this.soften], [light, this.smooth]]) {
      this.quad.material = material;
      gl.setRenderTarget(target); gl.render(this.screen, this.eye);
    }
    gl.setRenderTarget(null);
    gl.setClearAlpha(was);
  }
}

/** A closed shape swept around a rounded rectangle: `profile` lists [inset from the edge, height]. */
function tray() {
  const { x, z, corner, lip, wall, thick } = TRAY, per = 14, pos = [], idx = [];
  // from the middle of the floor, up over the rounded lip, and down the outside
  const profile = [[wall + 0.16, 0], [wall + 0.10, 0.004], [wall + 0.05, 0.02], [wall + 0.02, 0.048]];
  for (let i = 0; i <= 8; i++) { const a = Math.PI * (1 - i / 8); profile.push([wall / 2 - Math.cos(a) * -wall / 2, lip + Math.sin(a) * wall * 0.5]); }
  profile.push([0.004, 0], [0.03, -thick]);
  const ring = [];
  for (const [sx, sz, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= per; i++) {
    const a = (from + i / per) * Math.PI / 2;
    ring.push([sx * (x - corner), sz * (z - corner), Math.cos(a), Math.sin(a)]);
  }
  const n = ring.length, m = profile.length;
  pos.push(0, 0, 0);
  for (const [inset, y] of profile) for (const [cx, cz, c, s] of ring) pos.push(cx + c * (corner - inset), y, cz + s * (corner - inset));
  for (let i = 0; i < n; i++) idx.push(0, 1 + (i + 1) % n, 1 + i);
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) {
    const a = 1 + j * n + i, b = 1 + j * n + (i + 1) % n;
    idx.push(a, b, a + n, b, b + n, a + n);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return painted(g, COLORS.tray, 0.10);
}

/** Shapes for loose pieces, one unit across: three wax flakes (0–2), a sugar crystal (3) and a bead (4). */
function looseShapes() {
  const flake = (corners) => {
    // an uneven, slightly curved chip with real thickness
    const pos = [], n = corners.length, dome = (x, y) => 0.16 * (1 - x * x - y * y);
    const at = (i, side) => { const a = ((i % n) / n) * Math.PI * 2, r = corners[i % n], x = Math.cos(a) * r, y = Math.sin(a) * r; return [x, y, dome(x, y) / 0.16 * 1.6 + side]; };
    for (let i = 0; i < n; i++) {
      pos.push(0, 0, 2.1, ...at(i, 0.5), ...at(i + 1, 0.5), 0, 0, 1.1, ...at(i + 1, -0.5), ...at(i, -0.5));
      pos.push(...at(i, 0.5), ...at(i, -0.5), ...at(i + 1, 0.5), ...at(i + 1, 0.5), ...at(i, -0.5), ...at(i + 1, -0.5));
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
    g.computeVertexNormals();
    return painted(g, '#ffffff', 0.22);
  };
  return [
    flake([1, 0.72, 0.95, 0.66, 1.05, 0.8, 0.9]), flake([0.8, 1.1, 0.6, 0.9, 0.75, 1.0]), flake([1.15, 0.7, 0.62, 1.0, 0.7]),
    painted(new T.BoxGeometry(1.5, 1.3, 1.5), '#ffffff', 0.5), painted(new T.SphereGeometry(1, 14, 10), '#ffffff', 0.12),
  ];
}

/** Gives a shape one flat color and a little shine, for the shared bench material. */
export function painted(g, color, shine = 0) {
  const n = g.getAttribute('position').count, c = linear(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('aColor', new T.BufferAttribute(a, 3));
  g.setAttribute('aShine', new T.BufferAttribute(new Float32Array(n).fill(shine), 1));
  return g;
}

/**
 * The wall, a shelf and three glass jars, out of focus. Painted once, then shrunk and grown again,
 * which blurs it the same way in every browser.
 */
function wallPicture() {
  const W = 2048, H = 630, unit = W / 26, y = (h) => H - (h + BELOW) * unit; // 26 × 8 stage units
  let c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const wall = g.createLinearGradient(0, 0, W, 0);
  wall.addColorStop(0.30, '#fdf4ef'); wall.addColorStop(0.5, COLORS.wall); wall.addColorStop(0.72, '#f0dcd8');
  g.fillStyle = wall; g.fillRect(0, 0, W, H);
  const low = g.createLinearGradient(0, y(0.9), 0, y(0));
  low.addColorStop(0, 'rgba(226,190,190,0)'); low.addColorStop(1, 'rgba(226,190,190,.6)');
  g.fillStyle = low; g.fillRect(0, y(0.9), W, H);
  // the last of the bench, out of focus
  const far = g.createLinearGradient(0, y(0.12), 0, y(-0.12));
  far.addColorStop(0, 'rgba(241,217,214,0)'); far.addColorStop(1, 'rgba(241,217,214,1)');
  g.fillStyle = far; g.fillRect(0, y(0.12), W, H);
  const shelf = 0.98, x = (u) => W / 2 + u * unit;
  const shade = g.createLinearGradient(0, y(shelf - 0.1), 0, y(shelf - 0.6));
  shade.addColorStop(0, 'rgba(190,140,146,.38)'); shade.addColorStop(1, 'rgba(190,140,146,0)');
  g.fillStyle = shade; g.fillRect(x(-3.9), y(shelf - 0.1), 7.8 * unit, 0.5 * unit);
  g.fillStyle = COLORS.shelf; g.fillRect(x(-4), y(shelf), 8 * unit, 0.12 * unit);
  g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(x(-4), y(shelf), 8 * unit, 0.03 * unit);
  for (const [i, [at, w, h, fill]] of [[-1.15, 0.52, 0.72, 0.6], [0.62, 0.44, 0.92, 0.42], [1.36, 0.56, 0.60, 0.7]].entries()) {
    const left = x(at - w / 2), top = y(shelf + h), wide = w * unit, tall = h * unit, r = 0.09 * unit;
    const body = () => { g.beginPath(); g.moveTo(left + r, top); g.lineTo(left + wide - r, top); g.quadraticCurveTo(left + wide, top, left + wide, top + r); g.lineTo(left + wide, y(shelf)); g.lineTo(left, y(shelf)); g.lineTo(left, top + r); g.quadraticCurveTo(left, top, left + r, top); };
    g.fillStyle = 'rgba(255,255,255,.55)'; body(); g.fill();
    g.save(); body(); g.clip();
    g.fillStyle = COLORS.jars[i]; g.fillRect(left, y(shelf + h * fill), wide, tall);
    g.fillStyle = 'rgba(180,140,145,.20)'; g.fillRect(left + wide * 0.82, top, wide * 0.18, tall);
    g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(left + wide * 0.14, top + tall * 0.1, wide * 0.13, tall * 0.75);
    g.restore();
    g.fillStyle = '#ecd2ca'; g.fillRect(left + wide * 0.08, top - 0.10 * unit, wide * 0.84, 0.13 * unit);
  }
  const copy = (w, h, from) => { const n = document.createElement('canvas'); n.width = w; n.height = h; const k = n.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(from, 0, 0, w, h); return n; };
  const sizes = [2, 4, 8, 4, 2];
  for (const d of sizes) c = copy(W / d, H / d, c);
  const t = new T.CanvasTexture(c);
  t.generateMipmaps = false; t.minFilter = T.LinearFilter;
  return t;
}
