import * as T from '../../vendor/three/three.js';
import { TAU } from '../core/math.js';
import { radiusAt } from '../core/shape.js';
import { DAMAGE_RES } from '../core/damage.js';
import { FILLING3D, TUB } from '../config/bodies3d.js';
import { shade } from '../render/color.js';
import { drawExpression } from '../render/expression.js';
import { solidFor } from './solid.js';
import { bodyPieces, cover, fillingPieces } from './pieces.js';
import { paintDecal } from './decals.js';
import * as glsl from './shaders.js';
import { Bench } from './bench.js';
import { Loose } from './loose.js';
import { paintDetail, DETAIL_SIZE } from './detail.js';
import { Coat } from '../core/coat.js';
import { CAMERA } from '../config/stage3d.js';

/**
 * The realistic squishy: a real 3D solid, rendered to an offscreen WebGL canvas that is then copied.
 * `stage()` draws it on the lab bench (render3d/bench.js) for the main view and recorded clips.
 * `render()` draws it alone on nothing, for picker thumbnails and character cards.
 */
const PORTRAIT_TILT = 0.2;         // portraits are seen slightly from above
const DISTANCE = 9;                // camera distance in R; far enough to keep shapes honest
const DENT = 0.5;                  // how far a full press goes in, in R (see `deform` in shaders.js)
const WIDEN = 0.12, FLATTEN = 0.07; // how much the whole body spreads and sinks when squashed
// how often a crunch sends a piece flying: wax sheds a lot, sugar and beads only a few per press
const SHED = { flake: 0.42, crystals: 0.075, beads: 0.034 };
const WHITE = new T.Color(1, 1, 1);
const FACE_HALF = 0.62;            // half of the face texture's reach, times the face size
const OUTLINE_RES = 256;
const DECAL_RES = 2048, FACE_RES = 640;
const PRINTED = new Set(['paw', 'cube', 'butter', 'bun', 'donut', 'berry']); // bodies with something printed on them; see decals.js

export class Studio {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.gl = new T.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.gl.setClearColor(0x000000, 0);
    this.gl.toneMapping = T.NeutralToneMapping;
    this.gl.toneMappingExposure = 1;
    this.anisotropy = Math.min(8, this.gl.capabilities.getMaxAnisotropy());
    const info = this.gl.getContext().getExtension('WEBGL_debug_renderer_info');
    this.software = /swiftshader|llvmpipe|software|basic render/i.test(info ? this.gl.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
    this.lost = false; this.losses = 0;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.losses++; });
    this.canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.scene.environment = this.#light(); });
    this.small = matchMedia('(pointer: coarse)').matches; // phones and tablets: the picture is small, so fewer points do
    this.detail = this.small ? 132 : 190;

    this.scene = new T.Scene();
    this.scene.environment = this.#light();
    const key = new T.DirectionalLight(0xfff4e6, 2.1);
    key.position.set(-3.8, 5.2, 3.2); // from the window, up on the left
    this.scene.add(key);
    this.camera = new T.PerspectiveCamera(20, 1, 1, 30);
    this.camera.position.z = DISTANCE;
    this.rig = new T.Group();
    this.scene.add(this.rig);

    this.outline = new Float32Array(OUTLINE_RES * 4);
    this.uniforms = {
      uOutline: { value: this.#data(this.outline, OUTLINE_RES, 1, T.FloatType) },
      uDamage: { value: null },
      uContact: { value: Array.from({ length: glsl.MAX_CONTACTS }, () => new T.Vector4()) },
      uInward: { value: Array.from({ length: glsl.MAX_CONTACTS }, () => new T.Vector3()) },
      uCount: { value: 0 }, uSoft: { value: 1 }, uCrush: { value: 0 }, uHole: { value: 0 },
      uScale: { value: new T.Color(1, 1, 1) }, uGround: { value: new T.Vector4(0, 1, 0, 1) }, uSettle: { value: new T.Vector2() }, uStretch: { value: new T.Vector4(1, 0, 0, 0) }, uBounce: { value: new T.Color('#ffe9ea').multiplyScalar(0.34) }, uTime: { value: 0 },
      uDecal: { value: null }, uFace: { value: null }, uFaceBox: { value: new T.Vector4() },
      uLook: { value: new T.Vector4() }, uFill: { value: new T.Vector4() }, uDecalRough: { value: 0.6 }, uStuff: { value: new T.Vector4() }, uSecond: { value: new T.Color() }, uMix: { value: new T.Vector3() },
    };
    this.noDamage = new Uint8Array(DAMAGE_RES ** 3);
    const field = this.damageTexture = new T.Data3DTexture(this.noDamage, DAMAGE_RES, DAMAGE_RES, DAMAGE_RES);
    Object.assign(field, { format: T.RedFormat, type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true });
    this.uniforms.uDamage.value = this.damageTexture;
    this.peel = new T.Data3DTexture(this.noDamage, DAMAGE_RES, DAMAGE_RES, DAMAGE_RES);
    Object.assign(this.peel, { format: T.RedFormat, type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true });
    Object.assign(this.uniforms, { uPeel: { value: this.peel }, uWorn: { value: 0 } });
    const detail = this.#data(paintDetail(), DETAIL_SIZE, DETAIL_SIZE, T.UnsignedByteType);
    Object.assign(detail, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: this.anisotropy });
    this.uniforms.uDetail = { value: detail };
    this.loose = new Loose();
    this.damageSeen = -1;
    this.tint = new T.Color();

    this.decal = this.#painted(this.small ? DECAL_RES / 2 : DECAL_RES, true);
    this.blank = this.#painted(4);
    this.face = this.#painted(FACE_RES, true);
    this.uniforms.uDecal.value = this.decal.texture;
    this.uniforms.uFace.value = this.face.texture;

    this.bodies = new Map();   // type key → { solid, geometry, pieces }
    this.skins = new Map();    // deco → material
    this.shapes = this.#pieceShapes();
    this.pieceMaterials = this.#pieceMaterials();
    this.skin = new T.Mesh(new T.BufferGeometry(), this.#skin('plain'));
    this.skin.frustumCulled = false;
    this.rig.add(this.skin);
    this.attached = [];
    this.built = '';
    this.bench = new Bench(this.scene, this.uniforms);
    this.lens = null;           // where things were in the last stage picture, for fingers
  }

  /** How much detail to draw; see STEPS in render/renderer.js. */
  setDetail({ shadow, plain, loose }) {
    this.bench.setDetail(...shadow);
    this.bench.setPlain(plain);
    this.loose.limitTo(loose);
    this.light = plain; this.built = '';   // a body with fewer points

  }

  // ---- one frame ----

  /**
   * @param o.key, o.type      squishy (config key and entry)
   * @param o.filling, o.fillingKey
   * @param o.color, o.expr    body color; face expression or null
   * @param o.state            live core/squishy.js instance, or null for a resting portrait
   * @param o.half             half the view, in units of R
   * @param o.size             canvas size in device pixels
   * @returns the canvas holding the image (copy it before the next call)
   */
  render({ half, size, tilt = PORTRAIT_TILT, turn = 0, ...look }) {
    this.#dress(look);
    this.uniforms.uGround.value.set(0, 1, 0, 1);
    this.uniforms.uSettle.value.set(0, 0);
    this.rig.rotation.set(tilt, turn, 0);
    this.rig.position.set(0, 0, 0);
    this.rig.scale.setScalar(1);
    const px = Math.max(16, Math.round(size));
    this.#size(px, px);
    this.camera.position.set(0, 0, DISTANCE);
    this.camera.rotation.set(0, 0, 0);
    this.camera.fov = (2 * Math.atan(half / DISTANCE) * 180) / Math.PI;
    this.camera.aspect = 1;
    this.camera.updateProjectionMatrix();
    this.bench.group.visible = false;
    this.gl.render(this.scene, this.camera);
    return this.canvas;
  }

  /**
   * The squishy on its bench, filling the whole stage.
   * @param view { width, height, center: [x, y], unit } in CSS pixels: the tray's middle goes to `center`,
   *             and one stage unit there is `unit` pixels
   * @param device pixels per CSS pixel
   */
  stage({ view, density, ...look }) {
    const { state } = look, u = this.uniforms, body = this.#dress(look), ground = body.ground, k = state.R / view.unit, sq = state.squash;
    u.uGround.value.set(...ground);
    const { lean = 0, turn = 0, base = 0, back = 0, lift = 0 } = body.solid.look;
    u.uSettle.value.set(0.085 + base + 0.05 * Math.max(0, sq), 1);
    this.rig.rotation.set(-lean, turn, 0, 'YXZ');
    this.rig.scale.setScalar(k);
    this.rig.position.set(state.center.x / view.unit, (ground[3] + lift) * k, (state.center.y / view.unit) * 0.4 - back);
    this.rig.updateMatrixWorld(true);

    const { distance: D, aim } = CAMERA, { pitch } = CAMERA, { width: w, height: h, center: [cx, cy], unit, zoom = 1 } = view, cam = this.camera;
    cam.position.set(0, aim + Math.sin(pitch) * D, Math.cos(pitch) * D);
    cam.up.set(0, 1, 0);
    cam.lookAt(0, aim, 0);
    // a lens shifted so the tray sits in the free space between the title and the label
    cam.fov = (2 * Math.atan(h / 2 / (unit * zoom) / D) * 180) / Math.PI; cam.aspect = w / h;
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = 1 - (2 * cx) / w;
    cam.projectionMatrix.elements[9] = (2 * cy) / h - 1;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld(true);
    this.lens = {
      w, h, squash: look.filling.spread, soft: u.uSoft.value, solid: body.solid, ground, scale: u.uScale.value.clone(), sink: u.uSettle.value.x,
      unit: view.unit, turned: new T.Matrix4().extractRotation(this.rig.matrixWorld),
      rig: this.rig.matrixWorld.clone(), back: this.rig.matrixWorld.clone().invert(), eye: cam.position.clone(), toScreen: cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse),
    };
    this.lens.fromScreen = this.lens.toScreen.clone().invert();

    this.#size(Math.max(16, Math.round(w * density)), Math.max(16, Math.round(h * density)));
    this.bench.group.visible = true;
    this.bench.uniforms.uEye.value.copy(cam.position);
    this.bench.uniforms.uThrough.value = FILLING3D[look.fillingKey].jelly ?? 0;
    this.bench.setProp(look.key);
    this.tub = look.type.jar ? k : 0;
    this.bench.setTub(look.type.jar, k, look.color, this.rig.position);
    this.#keepLoose(look);
    this.bench.setLoose(this.loose);
    this.bench.castShadow(this.gl, body.shadow, this.rig, this.tint.set(look.color));
    this.gl.render(this.scene, cam);
    return this.canvas;
  }

  /** The body's surface under a stage point (CSS pixels): { at, n: the way out } in units of R, null for a miss, undefined before the first picture. */
  pick(px, py) {
    const l = this.lens;
    if (!l) return undefined;
    const ray = (x, y, own) => {
      const far = new T.Vector3((x / l.w) * 2 - 1, 1 - (y / l.h) * 2, 0.9).applyMatrix4(l.fromScreen);
      const [a, b] = [l.eye.clone(), far].map((p) => own(p.applyMatrix4(l.back)));
      const way = b.map((v, i) => v - a[i]), length = Math.hypot(...way), hit = l.solid.trace(a, way);
      if (!hit) return null;
      // a finger pushes partly straight in and partly the way it points, so the dent stays under it
      const out = hit.n.map((v, i) => v * 0.4 - (way[i] / length) * 0.6), size = Math.hypot(...out);
      return { at: hit.at, n: out.map((v) => v / size), facing: -hit.n.reduce((sum, v, i) => sum + (v * way[i]) / length, 0) };
    };
    const hit = ray(px, py, (p) => this.#relax(p, l));
    if (!hit) return null;
    // a pressed body sinks and moves on screen, so look for the spot that ends up under the finger once pressed
    let best = hit, miss = Infinity, x = px, y = py, dx = 0, dy = 0;
    for (let i = 0; i < 12; i++) {
      const spot = ray(x, y, (p) => p.toArray());
      if (!spot || spot.facing < 0.42) { dx /= 2; dy /= 2; x -= dx; y -= dy; continue; } // over the edge, or nearly: step halfway back
      const [sx, sy] = this.place(this.#pressed(spot, l)), off = Math.hypot(px - sx, py - sy);
      if (off < miss) { best = spot; miss = off; }
      if (off < 1) break;
      dx = (px - sx) * 0.6; dy = (py - sy) * 0.6;
      x += dx; y += dy;
    }
    return best;
  }

  /** About where a surface spot ends up under a full press: the short version of `deform` in the shader. */
  #pressed({ at, n }, { ground: [gx, gy, gz, low], squash, soft }) {
    const q = at.map((v, i) => v - n[i] * DENT * soft);
    const up = q[0] * gx + q[1] * gy + q[2] * gz, wide = 1 + WIDEN * squash, high = (up + low) * (1 - FLATTEN * squash) - low;
    return [gx, gy, gz].map((g, i) => (q[i] - up * g) * wide + g * high);
  }

  /** Lets the shapes inside the jelly drift, and slip away from a finger. */
  #float(mesh, state, color, time) {
    const { list } = mesh.userData, at = mesh.geometry.getAttribute('aAt'), tint = mesh.geometry.getAttribute('aTint'), turn = mesh.geometry.getAttribute('aTurn');
    const own = new T.Color(color), dt = Math.min(0.05, Math.max(0, time - (this.floatTime ?? time)));
    this.floatTime = time;
    this.drift = (this.drift ?? 0) + dt; // only moves on while something is being drawn
    list.forEach((p, i) => {
      const t = state && !state.still ? this.drift * 0.35 + p.phase : p.phase, away = [0, 0, 0];
      for (const c of state?.contacts.values() ?? []) {
        if (!c.spot || c.depth < 0.02) continue;
        const d = p.home.map((v, k) => v - c.spot.at[k] * 0.75), l = Math.hypot(...d) || 1, push = 0.34 * c.depth * Math.exp((-l * l) / 0.22);
        for (let k = 0; k < 3; k++) away[k] += (d[k] / l) * push * (k === 2 ? 0.5 : 1);
      }
      p.off ??= [0, 0, 0];
      const k = state ? 1 - Math.exp(-dt * 3.2) : 1;
      p.off = p.off.map((v, n) => v + (away[n] - v) * k);
      at.setXYZ(i, p.home[0] + 0.035 * Math.sin(t) + p.off[0], p.home[1] + 0.045 * Math.sin(t * 0.8 + 2) + p.off[1], p.home[2] + 0.03 * Math.cos(t * 0.9) + p.off[2]);
      turn.setX(i, p.turn + 0.3 * Math.sin(t * 0.5));
      // further in means more jelly in front of it, so it takes on more of its color
      const c = this.tint.copy(own), deep = Math.max(0, Math.min(1, 0.5 - p.home[2]));
      if (p.pale > 0) c.lerp(WHITE, p.pale); else c.multiplyScalar(1 + p.pale);
      c.lerp(own, deep * 0.55);
      tint.setXYZ(i, c.r, c.g, c.b);
    });
    at.needsUpdate = tint.needsUpdate = turn.needsUpdate = true;
  }

  // ---- pieces that break off ----

  /** Moves the loose pieces along, and starts over with a clean tray for another squishy or filling. */
  #keepLoose({ key, fillingKey, state, time }) {
    const id = `${key}|${fillingKey}`, dt = Math.min(0.05, Math.max(0, time - (this.looseTime ?? time)));
    this.looseTime = time;
    if (this.looseFor !== id) { this.looseFor = id; this.loose.clear(); this.coat = null; }
    this.loose.still = !!state.still;
    this.loose.step(dt, this.#out, state.anyHeld);
  }

  /** The way out for a stage point that's inside the body, or null when it's clear of it. */
  #out = (at) => {
    const l = this.lens;
    if (!l) return null;
    if (this.tub) { // pieces roll off the tub instead of through it
      const x = at[0] - this.rig.position.x, z = at[2] - this.rig.position.z, away = Math.hypot(x, z);
      if (at[1] < TUB.high * this.tub && away < (TUB.rim + 0.05) * this.tub) return [x / (away || 1), 0, z / (away || 1)];
    }
    const p = new T.Vector3(...at).applyMatrix4(l.back), wide = l.scale.r * 1.02, [x, y, z] = [p.x / wide, p.y / wide, p.z / wide];
    if (Math.abs(x) > 1.7 || Math.abs(y) > 1.4 || Math.abs(z) > 1 || l.solid.field(x, y, z) >= 0) return null;
    const o = new T.Vector3(...l.solid.outward(x, y, z)).applyMatrix4(l.turned);
    return [o.x, o.y, o.z];
  };

  /** The wax shell of the squishy on the bench, made the first time it's needed. */
  #coatFor(body) {
    this.coat ??= new Coat(cover(body.solid, 420, 0.075, 77, { keep: (at, up) => up[2] * 0.8 + up[1] * 0.6 > -0.1 }).points);
    return this.coat;
  }

  /** One crunch under the finger: more and bigger pieces the harder it was. */
  shed(state, intensity) {
    const c = state.active, l = this.lens, body = this.bodies.get(state.type.key), look = FILLING3D[state.filling.key];
    if (!l || !c?.spot || !body) return;
    const rate = SHED[look.plates ? 'flake' : look.bits] ?? 0;
    if (Math.random() > rate * (0.4 + intensity)) return;
    const k = state.R / l.unit, tint = new T.Color(state.look3d?.color ?? '#fff');
    const drop = (kind, shape, { at, up }, size, color, home) => {
      const p = new T.Vector3(...at.map((v, i) => v + up[i] * 0.04)).applyMatrix4(l.rig), out = new T.Vector3(...up).applyMatrix4(l.turned);
      this.loose.add({ kind, shape, at: [p.x, Math.max(0.05, p.y), p.z], out: [out.x, out.y, out.z], speed: 0.7 + intensity * 0.8, size: size.map((v) => v * k), tint: color, home }, this.#out);
    };
    if (look.plates) {
      const chip = state.shell?.chip(c.spot.at);
      if (!chip) return;
      const pale = tint.clone().lerp(new T.Color(1, 1, 1), 0.42), color = [pale.r, pale.g, pale.b];
      // one real flake, and a crumb or two
      for (let i = 0, n = 1 + Math.round(Math.random() * 0.8 + intensity * 0.6); i < n; i++) {
        const s = i ? 0.028 + Math.random() * 0.03 : 0.08 + Math.random() * 0.06;
        drop('flake', Math.floor(Math.random() * 3), chip, [s, s * (0.75 + Math.random() * 0.4), 0.011], color);
      }
      return;
    }
    // a bead or crystal that sat near the finger leaves its place, and returns to it once it's recycled
    const mesh = body.byFilling.get(state.filling.key)?.[0];
    if (!mesh) return;
    const { list } = mesh.userData, sizes = mesh.geometry.getAttribute('aSize');
    let best = -1, bestAt = 0.42;
    for (let tries = 0; tries < 90; tries++) {
      const i = Math.floor(Math.random() * list.length), p = list[i];
      if (!sizes.array[i * 3]) continue;
      const d = Math.hypot(p.at[0] - c.spot.at[0], p.at[1] - c.spot.at[1], p.at[2] - c.spot.at[2]);
      if (d < bestAt) { best = i; bestAt = d; }
    }
    if (best < 0) return;
    const p = list[best], put = (size) => { sizes.array.set(size, best * 3); sizes.needsUpdate = true; };
    put([0, 0, 0]);
    if (look.bits === 'beads') { const v = 0.86 + p.tone * 0.3; drop('bead', 4, p, p.size, [tint.r * v, tint.g * v, tint.b * v].map((x) => Math.min(1, x + (p.tone > 0.7 ? 0.16 : 0))), () => put(p.size)); }
    else { const s = 0.016 + Math.random() * 0.014; drop('crystal', 3, p, [s, s, s], [1, 0.985, 0.97], () => put(p.size)); }
  }

  /** Undoes the overall squash, so a finger on a flattened body finds the right resting spot. */
  #relax(p, { ground: [gx, gy, gz, low], scale, sink }) {
    const up = p.x * gx + p.y * gy + p.z * gz, high = (up + low + sink) / scale.g - low;
    return [[p.x, gx], [p.y, gy], [p.z, gz]].map(([v, g]) => (v - up * g) / scale.r + g * high);
  }

  /** The surface point in front of (x, y) in units of R, y up: for hands and the keyboard, which have no ray. */
  front(key, type, x, y) {
    const { solid } = this.#body(key, type), at = [x, y, solid.height(x, y)];
    return { at, n: solid.outward(...at) };
  }

  /** Where a resting surface point is on the stage, in CSS pixels. */
  place([x, y, z]) {
    const l = this.lens, p = new T.Vector3(x, y, z).applyMatrix4(l.rig).applyMatrix4(l.toScreen);
    return [((p.x + 1) / 2) * l.w, ((1 - p.y) / 2) * l.h];
  }

  #size(w, h) {
    if (this.canvas.width !== w || this.canvas.height !== h) this.gl.setSize(w, h, false);
  }

  /** Puts on the right body, finish, face and dents. */
  #dress({ key, type, fillingKey, filling, color, expr = null, state = null, time = 0, depth = 0 }) {
    const u = this.uniforms, body = this.#body(key, type), look = body.solid.look, fill = FILLING3D[fillingKey];
    this.#assemble(key, type, fillingKey, fill, body);

    // finish
    const gloss = Math.min(1, filling.gloss * (type.finish ?? 1)), mat = this.skin.material;
    mat.color.set(type.deco === 'donut' ? '#dfa464' : color);
    mat.roughness = Math.min(0.95, fill.rough + (1 - Math.min(1.1, type.finish ?? 1)) * 0.14);
    mat.clearcoat = Math.min(1, Math.max(fill.bits || fill.plates ? 0 : look.shine ?? 0, fill.coat) + gloss * 0.15);
    mat.clearcoatRoughness = fill.gel || fill.jelly ? 0.04 : 0.22;
    mat.sheen = look.sheen * (fill.gel || fill.jelly ? 0.2 : 1);
    mat.sheenRoughness = 0.45;
    mat.sheenColor.set(shade(color, 18));
    u.uLook.value.set(look.sheen, look.grain, look.pores, look.glow);
    u.uStuff.value.set(...(look.stuff ?? [0.55, 0.35, 0.25, 0.7]));
    const second = type.second, how = (name) => (second?.how === name ? 1 : 0);
    u.uSecond.value.set(second?.color ?? '#ffffff'); u.uMix.value.set(how('layer'), how('swirl'), how('cap'));
    u.uFill.value.set(fill.plates ?? 0, fill.gel ?? 0, fill.jelly ?? 0, fill.bits === 'crystals' ? 1 : 0);
    u.uDecalRough.value = { paw: 0.34, donut: 0.16, butter: 0.72, cube: 0.3, bun: 0.5 }[type.deco] ?? mat.roughness;
    u.uHole.value = body.solid.hole;
    u.uCrush.value = (state?.crush ?? filling.crush ?? 0) * (state?.crispness ?? 1);
    // the wax shell: only the squishy on the bench can lose it
    const shell = state && fill.plates ? this.#coatFor(body) : null;
    if (state) { state.shell = shell; state.look3d = { color }; }
    u.uWorn.value = shell && shell.left < 1 ? 1 : 0;
    if (u.uWorn.value && this.peelSeen !== shell.version) { this.peelSeen = shell.version; this.peel.image.data = shell.bytes; this.peel.needsUpdate = true; }
    // bare, the body is softer than its shell
    u.uSoft.value = filling.soft * (type.soft ?? 1) * (shell ? 1.25 - 0.25 * shell.left : 1);
    u.uTime.value = time;

    const paintKey = `${type.deco}|${color}`;
    u.uDecal.value = (PRINTED.has(type.deco) ? this.decal : this.blank).texture;
    if (PRINTED.has(type.deco) && this.decal.key !== paintKey) { this.decal.key = paintKey; paintDecal(this.decal.canvas, type.deco, color); this.decal.texture.needsUpdate = true; }
    this.#paintFace(type, color, expr, depth);

    if (fill.jelly) this.#float(body.byFilling.get(fillingKey)[0], state, color, time);

    // deformation
    const pull = state?.stretch;
    const { turn = 0 } = body.solid.look; // a body turned to the side is still pulled across the screen
    u.uStretch.value.set(pull ? Math.cos(pull.angle) * Math.cos(turn) : 1, pull ? -Math.sin(pull.angle) : 0, pull ? Math.cos(pull.angle) * Math.sin(turn) : 0, pull?.amount ?? 0);
    if (pull) { const v = u.uStretch.value, l = Math.hypot(v.x, v.y, v.z) || 1; v.x /= l; v.y /= l; v.z /= l; }
    let sx = 1, sy = 1, count = 0;
    if (state) {
      const sq = state.squash;
      sx = 1 + WIDEN * sq; sy = 1 - FLATTEN * sq;
      // the deepest contacts win when there are more than the shader takes
      const contacts = [...state.contacts.values()].filter((c) => c.depth > 0.01).sort((a, b) => b.depth - a.depth).slice(0, glsl.MAX_CONTACTS);
      for (const c of contacts) {
        const { at, n } = c.spot ??= this.front(key, type, c.x / state.R, -c.y / state.R);
        u.uInward.value[count].set(-n[0], -n[1], -n[2]);
        u.uContact.value[count++].set(...at, Math.min(1, c.depth) * (1 - 1.5 * Math.abs(pull.amount))); // fingers that pull hold on, they don't dig in
      }
    }
    u.uCount.value = count;
    u.uScale.value.setRGB(sx, sy, 1);
    for (let i = 0; i < OUTLINE_RES; i++) {
      const a = (i / OUTLINE_RES) * TAU;
      this.outline[i * 4] = radiusAt(body.solid.outline, a);
      this.outline[i * 4 + 1] = state ? radiusAt(state.offsets, a) / state.R : 0;
    }
    u.uOutline.value.needsUpdate = true;
    const damage = state?.damage ?? null, version = damage?.any ? damage.version : 0;
    if (version !== this.damageSeen || damage !== this.damageOf) {
      this.damageTexture.image.data = damage?.any ? damage.bytes : this.noDamage;
      this.damageTexture.needsUpdate = true;
      this.damageSeen = version; this.damageOf = damage;
    }

    return body;
  }

  solid(key, type) { return this.#body(key, type).solid; }

  /** Draws a resting squishy into a small canvas: picker cards, the collection, share cards. */
  portrait(canvas, type, filling, { size, dpr, color, expr }) {
    const reach = this.solid(type.key, type).extent, half = Math.max(reach.x, reach.y + (type.peak ?? type.crown ?? 0) * 0.6) * 1.14, px = Math.round(size * dpr);
    // small pictures are drawn at double size, then shrunk, so fine texture stays clean
    const image = this.render({ key: type.key, type, fillingKey: filling.key, filling, color, expr, half, size: px * (px < 700 ? 2 : 1), turn: 0.14 });
    canvas.width = canvas.height = px;
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(image, 0, 0, px, px);
  }

  /** Gets the first picture ready without freezing the page: the graphics chip compiles on the side. */
  async prepare(look) {
    this.#dress({ ...look, expr: null, state: null });
    this.bench.group.visible = true;
    this.bench.setProp(look.key);
    this.bench.setTub(look.type.jar, 1, look.color, this.rig.position);
    await this.gl.compileAsync(this.scene, this.camera);
    await this.bench.prepare(this.gl);
  }

  /** Compiles one squishy's skin on the side, before it's picked. */
  ready(type, clear) {
    const deco = type.deco ?? 'plain';
    if (this.lost || this.skins.has(deco + clear)) return;
    this.gl.compileAsync(new T.Mesh(this.skin.geometry, this.#skin(deco, clear)), this.camera, this.scene);
  }

  /** Prints labels again (fonts arrived late). */
  repaint() { this.decal.key = null; this.bench.labels.clear(); this.bench.tubKey = null; }

  // ---- building ----

  #body(key, type) {
    if (!this.bodies.has(key)) {
      const solid = solidFor(key, type);
      const build = (detail) => {
        const m = solid.mesh(detail), g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(m.position, 3));
        g.setAttribute('normal', new T.BufferAttribute(m.normal, 3));
        g.setIndex(new T.BufferAttribute(m.index, 1));
        return g;
      };
      const shadow = build(84), lean = solid.look.lean ?? 0, up = [0, Math.cos(lean), Math.sin(lean)], p = shadow.getAttribute('position').array;
      let low = 0; // how far below its center the leaning body touches the tray
      for (let i = 0; i < p.length; i += 3) low = Math.max(low, -(p[i + 1] * up[1] + p[i + 2] * up[2]));
      this.bodies.set(key, { solid, build, geometry: null, light: null, shadow, ground: [...up, low], own: this.#pieces(bodyPieces(solid, type)), byFilling: new Map() });
    }
    return this.bodies.get(key);
  }

  #assemble(key, type, fillingKey, fill, body) {
    const id = `${key}|${fillingKey}`;
    if (this.built === id) return;
    this.built = id;
    if (!body.byFilling.has(fillingKey)) body.byFilling.set(fillingKey, this.#pieces(fillingPieces(body.solid, type, fill)));
    this.rig.remove(...this.attached);
    this.attached = [...body.own, ...body.byFilling.get(fillingKey)];
    if (this.attached.length) this.rig.add(...this.attached);
    this.skin.geometry = this.light ? (body.light ??= body.build(100)) : (body.geometry ??= body.build(this.detail));
    this.skin.material = this.#skin(type.deco ?? 'plain', !!fill.jelly);
  }

  #pieces(groups) {
    return groups.filter((g) => g.list.length).map(({ kind, list }) => {
      const base = this.shapes[kind], g = new T.InstancedBufferGeometry();
      g.setAttribute('position', base.getAttribute('position'));
      g.setAttribute('normal', base.getAttribute('normal'));
      if (base.index) g.setIndex(base.index);
      g.instanceCount = list.length;
      const put = (name, n, get) => { const a = new Float32Array(list.length * n); list.forEach((p, i) => a.set(get(p), i * n)); g.setAttribute(name, new T.InstancedBufferAttribute(a, n)); };
      const c = new T.Color();
      put('aAt', 3, (p) => p.at); put('aUp', 3, (p) => p.up); put('aSize', 3, (p) => p.size); put('aTurn', 1, (p) => [p.turn]);
      // a negative tint asks the shader for the body's own color, varied by `tone`
      put('aTint', 3, (p) => { if (p.home) return [1, 1, 1]; if (!p.tint) return [-1, p.tone, 0]; c.set(p.tint); return [c.r, c.g, c.b]; });
      const mesh = new T.Mesh(g, this.pieceMaterials[kind]);
      mesh.frustumCulled = false;
      mesh.userData.list = list;
      return mesh;
    });
  }

  #pieceShapes() {
    const lie = (g) => g.rotateZ(Math.PI / 2);
    return {
      bead: this.small ? new T.SphereGeometry(1, 9, 6) : new T.SphereGeometry(1, 14, 10), seed: new T.SphereGeometry(1, 12, 8), sesame: teardrop(),
      sprinkle: lie(new T.CapsuleGeometry(0.0185, 0.062, 5, 10)).translate(0, 0, 0.012),
      gummy: new T.SphereGeometry(1, 18, 14), block: softCube(), love: heartShape(),
      crystal: new T.BoxGeometry(1.6, 1.6, 1.6).rotateX(0.5).rotateY(0.6),
      chunk: softCube(), pearl: new T.SphereGeometry(1, 22, 16), foam: new T.SphereGeometry(1, 10, 7), crumb: new T.SphereGeometry(1, 5, 4).toNonIndexed(),
      slice: disc(0.35), peel: disc(0.1), biscuit: biscuit(), pips: pips(),
      star: star(), moon: moon(), half: half(), seeds: seeds(), segments: segments(), ring: ring(), icing: ring(true), jimmies: jimmies(), raspberry: raspberry(), crownlet: crownlet(),
      leaf: leaf(), stem: new T.CylinderGeometry(0.026, 0.036, 0.24, 12, 4).rotateX(Math.PI / 2).translate(0, 0, 0.1),
    };
  }

  #pieceMaterials() {
    // `kind` picks the surface in PIECE_COLOR (shaders.js)
    const make = ({ kind, ...o }) => { const m = new T.MeshPhysicalMaterial(o); if (kind) m.defines[`KIND_${kind}`] = 1; return this.#splice(m, true); };
    const seed = make({ roughness: 0.35, clearcoat: 0.4 });
    const gummy = make({ roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2 });
    return {
      gummy, block: gummy, love: gummy,
      bead: make({ roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.3 }), seed, sesame: make({ roughness: 0.5 }),
      sprinkle: make({ roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
      crystal: make({ roughness: 0.12, transparent: true, opacity: 0.78, clearcoat: 1, clearcoatRoughness: 0.05 }),
      chunk: make({ kind: 'CANDY', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06, transparent: true, opacity: 0.93 }), pearl: make({ roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05 }),
      foam: make({ kind: 'FOAM', roughness: 0.6, clearcoat: 0.12 }), crumb: make({ kind: 'CRUMB', roughness: 0.78 }), slice: make({ kind: 'FRUIT', roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12 }),
      peel: make({ kind: 'CRUMB', roughness: 0.85 }), biscuit: make({ kind: 'CRUMB', roughness: 0.78 }), pips: make({ roughness: 0.3 }),
      star: gummy, moon: gummy, half: make({ kind: 'FRUIT', roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.15 }), seeds: seed, segments: make({ roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }),
      ring: make({ kind: 'CRUMB', roughness: 0.8 }), icing: make({ roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05 }), jimmies: seed, raspberry: make({ roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.1 }), crownlet: seed,
      leaf: make({ roughness: 0.5, side: T.DoubleSide }), stem: make({ roughness: 0.55 }),
    };
  }

  #skin(deco, clear = false) {
    const id = deco + clear;
    if (!this.skins.has(id)) {
      // sheen and clearcoat start above zero so the material compiles once with both
      const m = new T.MeshPhysicalMaterial({ clearcoat: 0.5, sheen: 0.5, transparent: clear });
      m.defines[`DECO_${deco.toUpperCase()}`] = 1;
      this.skins.set(id, this.#splice(m, false));
    }
    return this.skins.get(id);
  }

  /** Splices the squish into a physical material. `piece` = instanced bits instead of the skin. */
  #splice(material, piece) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      const put = (src, chunk, code) => {
        const tag = `#include <${chunk}>`;
        if (!src.includes(tag)) throw new Error(`three changed: ${chunk} is gone`);
        return src.replace(tag, code);
      };
      let v = shader.vertexShader, f = shader.fragmentShader;
      v = put(v, 'common', `#include <common>\n${glsl.VERTEX_PARS}${piece ? glsl.PIECE_PARS : ''}`);
      v = put(v, 'beginnormal_vertex', piece ? glsl.PIECE_NORMAL : glsl.SKIN_NORMAL);
      v = put(v, 'begin_vertex', piece ? glsl.PIECE_POSITION : glsl.SKIN_POSITION);
      f = put(f, 'common', `#include <common>\n${piece ? glsl.PIECE_FRAGMENT_PARS : ''}`);
      if (piece) {
        f = put(f, 'color_fragment', 'diffuseColor.rgb = vTint.r < 0. ? clamp(diffuseColor.rgb * (.86 + .34 * vTint.g) + .16 * step(.7, vTint.g), 0., 1.) : vTint;\ndiffuseColor.rgb *= 1. - .3 * smoothstep(.1, 1., vPress);');
        f = f.replace("diffuseColor.rgb *= 1. - .3 *", `${glsl.PIECE_COLOR}\ndiffuseColor.rgb *= 1. - .3 *`);
        f = put(f, 'normal_fragment_maps', 'normal = roughen(normal, gBump);\nnonPerturbedNormal = normalize(mix(nonPerturbedNormal, normal, .6));');
        f = put(f, 'normal_pars_fragment', `#include <normal_pars_fragment>\n${glsl.PIECE_BUMP}`);
        f = put(f, 'emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * .10;');
      } else {
        f = put(f, 'normal_pars_fragment', `#include <normal_pars_fragment>\n${glsl.FRAGMENT_PARS}`);
        f = put(f, 'color_fragment', glsl.SKIN_COLOR);
        f = put(f, 'roughnessmap_fragment', `#include <roughnessmap_fragment>\n${glsl.SKIN_ROUGH}`);
        f = put(f, 'normal_fragment_maps', 'normal = normalize(bump(normal, gHeight) + vec3(gLean, 0.));\nnonPerturbedNormal = normalize(mix(nonPerturbedNormal, normal, .75));');
        f = put(f, 'emissivemap_fragment', glsl.SKIN_GLOW);
        // a real coat mirrors the room at its edges; ease it, or every rim turns into a halo
        f = put(f, 'lights_physical_fragment', '#include <lights_physical_fragment>\nmaterial.clearcoat *= mix(.15, 1., smoothstep(.0, .6, nvw));\nmaterial.specularF90 *= mix(.4, 1., smoothstep(0., .5, nvw));');
        f = put(f, 'aomap_fragment', glsl.SKIN_OCC);
      }
      shader.vertexShader = v; shader.fragmentShader = f;
    };
    material.customProgramCacheKey = () => `${piece ? 'piece' : 'skin'}|${Object.keys(material.defines).join()}`;
    return material;
  }

  #paintFace(type, color, expr, depth) {
    const box = this.uniforms.uFaceBox.value;
    if (!expr || !type.face) { box.w = 0; return; }
    box.set(0, -type.face.y, type.face.s * FACE_HALF, 1);
    const n = (v) => Math.round((v ?? 0) * 60);
    const id = [color, expr.eyes, expr.mouth, n(expr.lid), n(expr.tilt), n(expr.look?.[0]), n(expr.look?.[1]), n(expr.blush ?? 1), n(depth * 0.4)].join('|');
    for (const [kind, list] of [['bead', this.attached]]) for (const m of list) if (m.material === this.pieceMaterials[kind]) m.material.color.set(color);
    if (this.face.key === id) return;
    this.face.key = id;
    const g = this.face.canvas.getContext('2d'), s = FACE_RES;
    g.clearRect(0, 0, s, s);
    drawExpression(g, { x: s / 2, y: s / 2, u: s / (2 * FACE_HALF), ink: type.deco === 'donut' || type.deco === 'bun' ? '#3a1d10' : shade(color, -62, 1, -6), toon: false, depth, expr });
    this.face.texture.needsUpdate = true;
  }

  #painted(size) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const texture = new T.CanvasTexture(canvas);
    texture.premultiplyAlpha = true; // so painted edges filter cleanly; the shader undoes it
    texture.generateMipmaps = true;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.anisotropy = this.anisotropy;
    return { canvas, texture, key: null };
  }

  #data(array, w, h, type, format) {
    const t = new T.DataTexture(array, w, h, format, type);
    // float textures can't be filtered everywhere, and the outline is sampled finely enough without it
    if (type === T.UnsignedByteType) { t.minFilter = t.magFilter = T.LinearFilter; }
    t.needsUpdate = true;
    return t;
  }

  /** The room the squishy reflects: one big paned window up on the left, a warm wall, a cloth and wood below. */
  #light() {
    const s = new T.Scene(), box = new T.BoxGeometry(1, 1, 1);
    const add = (color, power, pos, scale, look = [0, 0, 0]) => {
      const m = new T.Mesh(box, new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) }));
      m.position.set(...pos); m.scale.set(...scale); m.lookAt(...look); s.add(m);
    };
    s.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.MeshBasicMaterial({ color: new T.Color('#f3e8da').multiplyScalar(0.36), side: T.BackSide })));
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add('#fffaf0', 15, [-7 + x * 1.0, 6.6 + y * 1.25, 4.6 + x * 1.2], [2.9, 2.35, 0.1], [x * 0.7, y * 0.9, x * 0.8]);
    add('#fff6f2', 1.6, [8, 3, 4], [2.6, 7, 0.1]);        // the far wall giving some light back
    add('#ffffff', 2.0, [0, 10, 0], [9, 7, 0.1]);         // ceiling
    add('#ffffff', 0.75, [0, 0, -14], [40, 40, 0.1]);
    add('#efcfae', 0.90, [0, -8, 3], [18, 14, 0.1]);      // the table
    const pmrem = new T.PMREMGenerator(this.gl), map = pmrem.fromScene(s, 0.025).texture;
    pmrem.dispose();
    return map;
  }
}

/** A flat round slice with soft edges, one unit across the radius and facing up. */
function disc(soft) {
  const g = new T.SphereGeometry(1, 36, 14).rotateX(Math.PI / 2), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, y) || 1e-6, a = Math.acos(Math.min(1, Math.abs(z))), k = Math.min(1, Math.sin(a) / Math.cos(Math.PI / 4)) ** 1 * (a < Math.PI / 4 ? 1 - soft * 0.12 : 1);
    p.setXYZ(i, (x / r) * k, (y / r) * k, a < Math.PI / 4 ? Math.sign(z) : z * Math.SQRT2);
  }
  g.computeVertexNormals();
  return g;
}

/** A cookie half: a disc with a notched edge and a stamped ring. */
function biscuit() {
  const g = disc(0), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), t = Math.atan2(y, x), edge = r > 0.95 ? 1 + 0.035 * Math.cos(t * 18) : 1;
    p.setXYZ(i, x * edge, y * edge, p.getZ(i) * (Math.abs(r - 0.62) < 0.12 ? 0.55 : 1));
  }
  g.computeVertexNormals();
  return g;
}

/** Several small shapes as one. */
function together(parts) {
  const position = [], normal = [], index = [];
  for (const s of parts) {
    const base = position.length / 3;
    position.push(...s.getAttribute('position').array); normal.push(...s.getAttribute('normal').array);
    for (const i of s.index.array) index.push(i + base);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new T.BufferAttribute(new Float32Array(normal), 3));
  g.setIndex(index);
  return g;
}

const many = (n, make) => together(Array.from({ length: n }, (_, i) => make(i)));

/** Kiwi seeds: a ring of small dark ovals. */
const pips = () => many(15, (n) => new T.SphereGeometry(1, 8, 6).scale(0.075, 0.035, 0.5).translate(0.50 + 0.05 * (n % 2), 0, 0.72).rotateZ((n / 15) * TAU));

/** A puffy candy star. */
function star() {
  const g = new T.SphereGeometry(1, 40, 20).rotateX(Math.PI / 2), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), k = 0.56 + 0.50 * (0.5 + 0.5 * Math.cos(5 * (Math.atan2(y, x) - Math.PI / 2))) ** 1.4;
    p.setXYZ(i, x * k, y * k, p.getZ(i) * 0.42);
  }
  g.computeVertexNormals();
  return g;
}

/** A puffy crescent moon: a ball drawn out and bent around. */
function moon() {
  const g = new T.SphereGeometry(1, 28, 40).rotateZ(Math.PI / 2), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) * 1.9 + Math.PI, r = 0.66 + p.getY(i) * 0.34;
    p.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r, p.getZ(i) * 0.36);
  }
  g.computeVertexNormals();
  return g;
}

/** Half a round slice, its straight edge along x. */
function half() {
  const g = disc(0.35), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, 0);
  g.computeVertexNormals();
  return g;
}
const seeds = () => many(9, (n) => { const a = n < 6 ? 0.30 + n * 0.51 : 0.62 + (n - 6) * 0.95, r = n < 6 ? 0.70 : 0.38; return new T.SphereGeometry(1, 8, 6).scale(0.055, 0.032, 1).translate(r, 0, 0).rotateZ(a); });

/** The juicy parts of a slice of lemon. */
const segments = () => many(9, (n) => {
  const g = new T.SphereGeometry(1, 14, 10), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setXYZ(i, 0.50 + x * 0.36, p.getY(i) * 0.255 * (0.62 + 0.50 * x), p.getZ(i)); }
  g.computeVertexNormals();
  return g.rotateZ((n / 9) * TAU);
});

/** A donut lying flat, or the icing over its top half with a wavy edge. */
const DOUGH = { big: 0.64, thin: 0.36 };
function ring(icing = false) {
  const { big, thin } = DOUGH, U = 72, V = icing ? 20 : 24, pos = [], idx = [];
  for (let u = 0; u <= U; u++) for (let v = 0; v <= V; v++) {
    const a = (u / U) * TAU, low = icing ? 0.10 + 0.16 * Math.sin(a * 6) + 0.10 * Math.sin(a * 11 + 1) : 0;
    const b = icing ? -low + (v / V) * (Math.PI + 2 * low) : (v / V) * TAU, edge = icing ? Math.sin((v / V) * Math.PI) ** 0.35 : 0, r = thin * (icing ? 0.97 + 0.11 * edge : 1);
    pos.push(Math.cos(a) * (big + r * Math.cos(b)), Math.sin(a) * (big + r * Math.cos(b)), r * Math.sin(b) * 0.92);
    if (u < U && v < V) { const i = u * (V + 1) + v, j = i + V + 1; idx.push(i, j, i + 1, j, j + 1, i + 1); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
  // the first and last ring are the same place: give them the same normal, so no seam shows
  const n = g.getAttribute('normal'), join = (i, j) => { const s = [n.getX(i) + n.getX(j), n.getY(i) + n.getY(j), n.getZ(i) + n.getZ(j)], l = Math.hypot(...s) || 1; for (const k of [i, j]) n.setXYZ(k, s[0] / l, s[1] / l, s[2] / l); };
  for (let v = 0; v <= V; v++) join(v, U * (V + 1) + v);
  if (!icing) for (let u = 0; u <= U; u++) join(u * (V + 1), u * (V + 1) + V);
  return g;
}

/** Sprinkles spread over a donut's icing. */
const jimmies = () => many(20, (n) => {
  const b = 0.45 + ((n * 0.618) % 1) * 2.2, r = DOUGH.thin * 1.10;
  return new T.CapsuleGeometry(0.020, 0.075, 4, 8).rotateZ(n * 1.9).translate(0, 0, r).rotateY(Math.PI / 2 - b).translate(DOUGH.big, 0, 0).rotateZ((n / 20) * TAU + 0.12 * Math.sin(n * 5));
});

/** A raspberry: small round drupelets around a cone. */
const raspberry = () => many(34, (n) => { const h = n / 33, a = n * 2.4, r = 0.74 * Math.sqrt(1 - h ** 2.2); return new T.SphereGeometry(0.27, 9, 7).translate(Math.cos(a) * r, Math.sin(a) * r, h * 1.05 - 0.1); });

/** The little crown on a blueberry. */
const crownlet = () => many(6, (n) => new T.SphereGeometry(1, 8, 6).scale(0.13, 0.09, 0.09).translate(0.24, 0, 0.99).rotateZ((n / 6) * TAU));

/** A strawberry leaf lying along +x: broad, pointed, folded along its rib and drooping at the tip. */
function leaf() {
  const g = new T.PlaneGeometry(1, 1, 14, 6), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) + 0.5, side = p.getY(i) * 2, w = 0.135 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.12)) ** 0.7 * (1 - t ** 4) ** 0.8;
    p.setXYZ(i, t * 0.52, side * w, 0.035 + 0.10 * Math.sin(t * 2.4) - 0.24 * t * t + 0.035 * Math.abs(side) * (1 - t));
  }
  g.computeVertexNormals();
  return g;
}

/** A ball pushed out into a cube with soft corners. */
function softCube() {
  const g = new T.SphereGeometry(1, 28, 20), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], k = 0.86 / v.reduce((s, x) => s + Math.abs(x) ** 6, 0) ** (1 / 6); p.setXYZ(i, ...v.map((x) => x * k)); }
  g.computeVertexNormals();
  return g;
}

/** A small puffy heart. */
function heartShape() {
  const g = new T.SphereGeometry(1, 32, 22), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x * 1.15, y * 1.05 + 0.62 * Math.sqrt(Math.abs(x)) - 0.42, p.getZ(i) * 0.62); }
  g.computeVertexNormals();
  return g;
}

function teardrop() {
  const g = new T.SphereGeometry(1, 14, 10), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - 0.38 * p.getX(i)));
  g.computeVertexNormals();
  return g;
}
