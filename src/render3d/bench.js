import * as T from '../../vendor/three/three.js';
import { COLORS, EVENING_LIGHT, TRAY, WALL_Z, WINDOW } from '../config/stage3d.js';
import { ROOM, isEvening, paintRoom } from './room.js';
import { TUB } from '../config/bodies3d.js';
import { hoop, propFor } from './props.js';
import { MAX_LOOSE } from './loose.js';
import * as glsl from './shaders.js';

/**
 * The table the squishy sits on: cloth, tray, props and the room behind it, plus the shadow that
 * the squished body really casts.
 *
 * The shadow works in three small steps. The body is flattened onto the tray along the window light and
 * straight down (two small pictures that remember how high each part was), then those are blurred, more
 * the higher they were. That gives a crisp dark line where it touches and a soft edge far away, at a cost
 * that doesn't depend on the size of the screen.
 */
const MAP = [0.28, 0.12, 2.5, 2.4]; // the lit area: center x, z, half its size, tallest height kept
const linear = (hex) => new T.Color(hex);

export class Bench {
  constructor(scene, shared) {
    this.group = new T.Group();
    scene.add(this.group);
    const [wx, wy, wz] = WINDOW, l = Math.hypot(wx, wy, wz);
    this.uniforms = {
      uLight: { value: null }, uMap: { value: new T.Vector4(...MAP) },
      uWindow: { value: new T.Vector3(wx / l, wy / l, wz / l) }, uEye: { value: new T.Vector3() },
      uBody: { value: new T.Color() }, uShade: { value: linear(COLORS.shade) }, uThrough: { value: 0 }, uMood: { value: linear('#ffffff') },
    };
    const lit = (o) => new T.ShaderMaterial({ ...o, uniforms: { ...o.uniforms, ...this.uniforms } });

    this.wall = new T.Mesh(new T.PlaneGeometry(ROOM.width, ROOM.height), new T.ShaderMaterial({ vertexShader: glsl.BACKDROP_VERTEX, fragmentShader: glsl.BACKDROP, uniforms: { uPicture: { value: null } } }));
    this.wall.position.set(0, ROOM.height / 2 - ROOM.below - TRAY.thick, WALL_Z);
    const deep = 13, top = new T.PlaneGeometry(26, deep).rotateX(-Math.PI / 2);
    this.top = new T.Mesh(top, lit({
      vertexShader: glsl.BENCH_VERTEX, fragmentShader: glsl.BENCH,
      uniforms: {
        uCloth: { value: linear(COLORS.cloth) }, uCheck: { value: linear(COLORS.check) },
        uTray: { value: new T.Vector4(TRAY.x, TRAY.z, TRAY.corner, TRAY.thick) }, uBack: { value: WALL_Z },
      },
    }));
    this.top.position.set(0, -TRAY.thick, WALL_Z + deep / 2);
    this.solid = lit({ vertexShader: glsl.PROP_VERTEX, fragmentShader: glsl.PROP, side: T.DoubleSide, defines: { WOOD: 1 }, uniforms: { uOwn: { value: 0 } } });
    this.propLook = lit({ vertexShader: glsl.PROP_VERTEX, fragmentShader: glsl.PROP, side: T.DoubleSide, uniforms: { uOwn: { value: 1 } } });
    this.tray = new T.Mesh(tray(), this.solid);
    this.group.add(this.wall, this.top, this.tray);
    this.labels = new Map(); // label text → texture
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
    const asked = new URLSearchParams(globalThis.location?.search).get('time'); // ?time=day or ?time=evening, for screenshots
    this.setEvening(asked ? asked === 'evening' : isEvening(new Date().getHours()));
  }

  /** Daylight, or lamps on. */
  setEvening(evening) {
    if (this.evening === evening) return;
    this.evening = evening;
    const u = this.wall.material.uniforms.uPicture, picture = new T.CanvasTexture(paintRoom(evening));
    picture.generateMipmaps = false; picture.minFilter = T.LinearFilter;
    u.value?.dispose(); u.value = picture;
    this.uniforms.uMood.value.set(evening ? EVENING_LIGHT : '#ffffff');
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

  /** The clear tub a slime sits in: the slime inside it, the plastic, its sticker and its shadow. `k` = its size in stage units. */
  setTub(jar, k, color, at) {
    if (this.tubFill) { const u = this.tubFill.uniforms; u.uUnder.value.set(jar?.under ?? color); u.uSplit.value.set(k * TUB.high * 0.42, k * TUB.high * Math.max(0.01, jar?.soft ?? 0.05)); }
    if (!this.tub && !jar) return;
    if (!this.tub) {
      const { rim, foot, high } = TUB, shell = (a, b, y0, y1, open, arc = [0, Math.PI * 2]) => new T.CylinderGeometry(a, b, y1 - y0, 72, 1, open, ...arc).translate(0, (y0 + y1) / 2, 0);
      const at2 = (y) => foot + (rim - foot) * (y / high), own = this.uniforms;
      const inside = new T.Mesh(painted(shell(at2(high * 0.78) - 0.03, foot - 0.03, 0.03, high * 0.78, false), '#ffffff', 0.12), this.tubFill = lit(this, { uOwn: { value: 1 }, uUnder: { value: linear(jar.under ?? color) }, uSplit: { value: new T.Vector2(k * high * 0.42, k * high * Math.max(0.01, jar.soft ?? 0.05)) } }, '#ffffff'));
      const plastic = new T.Mesh(shell(rim, foot, 0, high, true), new T.ShaderMaterial({ vertexShader: glsl.TUB_VERTEX, fragmentShader: glsl.TUB_FRAGMENT, transparent: true, depthWrite: false, uniforms: { uEye: own.uEye, uMood: own.uMood } }));
      const half = 0.78, sticker = new T.Mesh(shell(at2(high * 0.70) + 0.012, at2(high * 0.10) + 0.012, high * 0.10, high * 0.70, true, [-half, half * 2]), new T.ShaderMaterial({ vertexShader: glsl.TUB_VERTEX, fragmentShader: glsl.LABEL_FRAGMENT, uniforms: { uPrint: { value: null }, uWindow: own.uWindow, uMood: own.uMood } }));
      const caster = new T.Mesh(shell(rim, foot, 0, high, false), this.plainCaster);
      this.tub = new T.Group(); this.tub.add(inside, plastic, sticker); // no rim: the heap always covers it
      this.tubShadow = caster; this.sticker = sticker; plastic.renderOrder = 2; sticker.renderOrder = 3;
      this.tub.traverse((m) => { m.frustumCulled = false; }); caster.frustumCulled = false;
      this.group.add(this.tub); this.casters.add(caster);
    }
    this.tub.visible = this.tubShadow.visible = !!jar;
    if (!jar) return;
    for (const m of [this.tub, this.tubShadow]) { m.scale.setScalar(k); m.position.set(at.x, 0, at.z); }
    this.tubFill.uniforms.uTint.value.set(color);
    const id = jar.label + color;
    if (this.tubKey === id) return;
    this.tubKey = id;
    if (!this.labels.has(id)) this.labels.set(id, print(jar, color));
    this.sticker.material.uniforms.uPrint.value = this.labels.get(id);
  }

  /** A simpler table for slow devices: cloth without the weave, and no small prop. */
  setPlain(plain) {
    if (!!this.top.material.defines.PLAIN === plain) return;
    if (plain) this.top.material.defines.PLAIN = 1; else delete this.top.material.defines.PLAIN;
    this.top.material.needsUpdate = true;
    this.plain = plain; this.propKey = null;
  }

  /** Compiles what the shadow needs ahead of time. */
  async prepare(gl) {
    const passes = [this.soften, this.smooth].map((m) => new T.Mesh(this.quad.geometry, m)), set = new T.Scene().add(...passes);
    for (const scene of [this.casters, set]) {
      gl.setRenderTarget(this.targets[0]);
      const ready = gl.compileAsync(scene, this.eye);
      gl.setRenderTarget(null);
      await ready;
    }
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

/** The bench material with a color that can change. */
function lit(bench, uniforms, color) {
  return new T.ShaderMaterial({ vertexShader: glsl.PROP_VERTEX, fragmentShader: glsl.PROP, side: T.DoubleSide, defines: { TINTED: 1 }, uniforms: { ...bench.uniforms, ...uniforms, uTint: { value: linear(color) } } });
}

/** Prints a sticker: the slime's name over a little face, on cream paper with a scalloped border in its color. */
function print({ label, ink }, color) {
  const c = document.createElement('canvas'), W = c.width = 1024, H = c.height = 384, g = c.getContext('2d');
  const edge = (inset, r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(inset, inset, W - inset * 2, H - inset * 2, r); g.fill(); };
  edge(10, 84, '#fffaf0'); edge(30, 68, color); edge(46, 56, '#fffaf0');
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 124;
  const font = () => { g.font = `400 ${size}px "Mochiy Pop One", "Arial Rounded MT Bold", system-ui, sans-serif`; };
  for (font(); g.measureText(label).width > W - 190; font()) size -= 4;
  g.fillText(label, W / 2, 150);
  // the face
  const y = 268;
  for (const x of [-74, 74]) { g.beginPath(); g.ellipse(W / 2 + x, y, 15, 19, 0, 0, 7); g.fill(); }
  g.strokeStyle = ink; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(W / 2 - 15, y + 4, 15, 0.1, Math.PI - 0.1); g.stroke(); g.beginPath(); g.arc(W / 2 + 15, y + 4, 15, 0.1, Math.PI - 0.1); g.stroke();
  g.fillStyle = '#fff'; for (const x of [-79, 69]) { g.beginPath(); g.arc(W / 2 + x, y - 7, 5.5, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(240,120,140,.45)'; for (const x of [-124, 124]) { g.beginPath(); g.ellipse(W / 2 + x, y + 22, 27, 15, 0, 0, 7); g.fill(); }
  const t = new T.CanvasTexture(c);
  t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 8;
  return t;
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
  return painted(g, COLORS.tray, 0.07);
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
