import * as T from '../../vendor/three/three.js';
import { TAU } from '../core/math.js';
import { radiusAt } from '../core/shape.js';
import { DAMAGE_RES } from '../core/damage.js';
import { FILLING3D } from '../config/bodies3d.js';
import { shade } from '../render/color.js';
import { drawExpression } from '../render/expression.js';
import { solidFor } from './solid.js';
import { bodyPieces, fillingPieces } from './pieces.js';
import { paintDecal } from './decals.js';
import * as glsl from './shaders.js';

/**
 * The realistic squishy: a real 3D solid under soft studio light, rendered to an offscreen WebGL
 * canvas that the stage, the picker thumbnails and the character cards all copy from.
 */
export const REST_TILT = 0.2;      // seen slightly from above
const DISTANCE = 9;                // camera distance in R; far enough to keep shapes honest
const FACE_HALF = 0.62;            // half of the face texture's reach, times the face size
const OUTLINE_RES = 256;
const DECAL_RES = 2048, FACE_RES = 640;

/** Screen point (units of R from the body's center, y up) of a resting surface point. */
export function project([x, y, z], tilt, turn, distance = DISTANCE) {
  const cy = Math.cos(turn), sy = Math.sin(turn), cx = Math.cos(tilt), sx = Math.sin(tilt);
  const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
  const y1 = y * cx - z1 * sx, z2 = y * sx + z1 * cx, k = distance / (distance - z2);
  return [x1 * k, y1 * k];
}

/** The inverse, for fingers: which resting (x, y) is under a screen point. */
export function unproject(solid, sx, sy, tilt, turn) {
  let x = sx, y = sy;
  for (let i = 0; i < 12; i++) {
    const [px, py] = project([x, y, solid.height(x, y)], tilt, turn);
    x += (sx - px) * 0.8; y += (sy - py) * 0.8;
  }
  return [x, y];
}

export class Studio {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.gl = new T.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.gl.setClearColor(0x000000, 0);
    this.gl.toneMapping = T.NeutralToneMapping;
    this.gl.toneMappingExposure = 1;
    this.anisotropy = Math.min(8, this.gl.capabilities.getMaxAnisotropy());
    this.lost = false;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    this.canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.scene.environment = this.#light(); });
    this.detail = matchMedia('(pointer: coarse)').matches ? 180 : 260;

    this.scene = new T.Scene();
    this.scene.environment = this.#light();
    const key = new T.DirectionalLight(0xfff6ea, 1.7);
    key.position.set(-3.2, 5, 5.5);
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
      uCount: { value: 0 }, uSoft: { value: 1 }, uCrush: { value: 0 }, uDepth: { value: 1 }, uHole: { value: 0 },
      uScale: { value: new T.Color(1, 1, 1) }, uFloor: { value: 0 }, uTime: { value: 0 },
      uDecal: { value: null }, uFace: { value: null }, uFaceBox: { value: new T.Vector4() },
      uLook: { value: new T.Vector4() }, uFill: { value: new T.Vector4() }, uDecalRough: { value: 0.6 },
    };
    this.noDamage = new Uint8Array(DAMAGE_RES * DAMAGE_RES);
    this.damageTexture = this.#data(this.noDamage, DAMAGE_RES, DAMAGE_RES, T.UnsignedByteType, T.RedFormat);
    this.uniforms.uDamage.value = this.damageTexture;
    this.damageSeen = -1;

    this.decal = this.#painted(DECAL_RES, true);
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
  render({ key, type, fillingKey, filling, color, expr = null, state = null, half, size, tilt = REST_TILT, turn = 0, time = 0, depth = 0 }) {
    const u = this.uniforms, body = this.#body(key, type), look = body.solid.look, fill = FILLING3D[fillingKey];
    this.#assemble(key, type, fillingKey, fill, body);

    // finish
    const gloss = Math.min(1, filling.gloss * (type.finish ?? 1)), mat = this.skin.material;
    mat.color.set(type.deco === 'donut' ? '#dfa464' : color);
    mat.roughness = Math.min(0.95, fill.rough + (1 - Math.min(1.1, type.finish ?? 1)) * 0.14);
    mat.clearcoat = Math.min(1, fill.coat + gloss * 0.15);
    mat.clearcoatRoughness = fill.gel || fill.jelly ? 0.04 : 0.22;
    mat.sheen = look.sheen * (fill.gel || fill.jelly ? 0.2 : 1);
    mat.sheenRoughness = 0.45;
    mat.sheenColor.set(shade(color, 18));
    u.uLook.value.set(look.sheen, look.grain, look.pores, look.glow);
    u.uFill.value.set(fill.plates ?? 0, fill.gel ?? 0, fill.jelly ?? 0, fill.bits === 'crystals' ? 1 : 0);
    u.uDecalRough.value = { paw: 0.34, donut: 0.16, butter: 0.72, cube: 0.3, bun: 0.5 }[type.deco] ?? mat.roughness;
    u.uDepth.value = look.depth;
    u.uHole.value = body.solid.hole;
    u.uCrush.value = filling.crush ?? 0;
    u.uSoft.value = filling.soft * (type.soft ?? 1);
    u.uTime.value = time;

    const paintKey = `${type.deco}|${color}`;
    if (this.decal.key !== paintKey) { this.decal.key = paintKey; paintDecal(this.decal.canvas, type.deco, color); this.decal.texture.needsUpdate = true; }
    this.#paintFace(type, color, expr, depth);

    // deformation
    let sx = 1, sy = 1, floor = 0, count = 0;
    if (state) {
      const breath = state.still ? 1 : 1 + 0.006 * Math.sin(time * 1.7), sq = state.squash;
      sx = (1 + 0.12 * sq) * breath; sy = (1 - 0.075 * sq) * breath;
      floor = body.solid.extent.y * (1 - sy / breath) * 0.9;
      // the deepest contacts win when there are more than the shader takes
      const contacts = [...state.contacts.values()].filter((c) => c.depth > 0.01).sort((a, b) => b.depth - a.depth).slice(0, glsl.MAX_CONTACTS);
      for (const c of contacts) u.uContact.value[count++].set(c.x / state.R, -c.y / state.R, Math.min(1, c.depth), c.seed ?? 0);
    }
    u.uCount.value = count;
    u.uScale.value.setRGB(sx, sy, 1 + (sx - 1) * 0.5);
    u.uFloor.value = floor;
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

    this.rig.rotation.set(tilt, turn, 0);
    this.rig.position.set(state ? state.center.x / state.R : 0, state ? -state.center.y / state.R : 0, 0);
    const px = Math.max(16, Math.round(size));
    if (this.canvas.width !== px) this.gl.setSize(px, px, false);
    this.camera.fov = (2 * Math.atan(half / DISTANCE) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
    this.gl.render(this.scene, this.camera);
    return this.canvas;
  }

  solid(key, type) { return this.#body(key, type).solid; }

  /** Resting surface point under a screen point, and back (both in units of R, y up). */
  pick(key, type, x, y, tilt, turn) { return unproject(this.solid(key, type), x, y, tilt, turn); }
  place(key, type, x, y, tilt, turn) { return project([x, y, this.solid(key, type).height(x, y)], tilt, turn); }

  /** Draws a resting squishy into a small canvas: picker cards, the collection, share cards. */
  portrait(canvas, type, filling, { size, dpr, color, expr }) {
    const reach = this.solid(type.key, type).extent, half = Math.max(reach.x, reach.y + (type.crown ?? 0) * 0.6) * 1.14, px = Math.round(size * dpr);
    // small pictures are drawn at double size, then shrunk, so fine texture stays clean
    const image = this.render({ key: type.key, type, fillingKey: filling.key, filling, color, expr, half, size: px * (px < 700 ? 2 : 1), turn: 0.14 });
    canvas.width = canvas.height = px;
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(image, 0, 0, px, px);
  }

  /** Prints labels again (fonts arrived late). */
  repaint() { this.decal.key = null; }

  // ---- building ----

  #body(key, type) {
    if (!this.bodies.has(key)) {
      const solid = solidFor(key, type), m = solid.mesh(this.detail), g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(m.position, 3));
      g.setAttribute('normal', new T.BufferAttribute(m.normal, 3));
      g.setIndex(new T.BufferAttribute(m.index, 1));
      this.bodies.set(key, { solid, geometry: g, own: this.#pieces(bodyPieces(solid, type)), byFilling: new Map() });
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
    this.skin.geometry = body.geometry;
    this.skin.material = this.#skin(type.deco ?? 'plain');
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
      put('aTint', 3, (p) => { if (!p.tint) return [-1, p.tone, 0]; c.set(p.tint); return [c.r, c.g, c.b]; });
      const mesh = new T.Mesh(g, this.pieceMaterials[kind]);
      mesh.frustumCulled = false;
      return mesh;
    });
  }

  #pieceShapes() {
    const lie = (g) => g.rotateZ(Math.PI / 2);
    return {
      bead: new T.SphereGeometry(1, 14, 10), seed: new T.SphereGeometry(1, 12, 8), sesame: teardrop(),
      sprinkle: lie(new T.CapsuleGeometry(0.0185, 0.062, 5, 10)).translate(0, 0, 0.012),
      crystal: new T.BoxGeometry(1.6, 1.6, 1.6).rotateX(0.5).rotateY(0.6),
      leaf: leaf(), stem: new T.CylinderGeometry(0.026, 0.036, 0.24, 12, 4).rotateX(Math.PI / 2).translate(0, 0, 0.1),
    };
  }

  #pieceMaterials() {
    const make = (o) => this.#splice(new T.MeshPhysicalMaterial(o), true);
    const seed = make({ roughness: 0.35, clearcoat: 0.4 });
    return {
      bead: make({ roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.3 }), seed, sesame: make({ roughness: 0.5 }),
      sprinkle: make({ roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
      crystal: make({ roughness: 0.12, transparent: true, opacity: 0.78, clearcoat: 1, clearcoatRoughness: 0.05 }),
      leaf: make({ roughness: 0.5, side: T.DoubleSide }), stem: make({ roughness: 0.55 }),
    };
  }

  #skin(deco) {
    if (!this.skins.has(deco)) {
      // sheen and clearcoat start above zero so the material compiles once with both
      const m = new T.MeshPhysicalMaterial({ clearcoat: 0.5, sheen: 0.5 });
      m.defines[`DECO_${deco.toUpperCase()}`] = 1;
      this.skins.set(deco, this.#splice(m, false));
    }
    return this.skins.get(deco);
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
      f = put(f, 'common', `#include <common>\n${piece ? 'varying vec3 vTint; varying float vPress;' : ''}`);
      if (piece) {
        f = put(f, 'color_fragment', 'diffuseColor.rgb = vTint.r < 0. ? clamp(diffuseColor.rgb * (.86 + .34 * vTint.g) + .16 * step(.7, vTint.g), 0., 1.) : vTint;\ndiffuseColor.rgb *= 1. - .3 * smoothstep(.1, 1., vPress);');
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

  /** A photo studio: big softbox above left, a strip light on the right, a warm bounce from below. */
  #light() {
    const s = new T.Scene(), box = new T.BoxGeometry(1, 1, 1);
    const add = (color, power, pos, scale) => {
      const m = new T.Mesh(box, new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) }));
      m.position.set(...pos); m.scale.set(...scale); m.lookAt(0, 0, 0); s.add(m);
    };
    s.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.MeshBasicMaterial({ color: new T.Color('#e9ecef').multiplyScalar(0.40), side: T.BackSide })));
    add('#fffaf2', 19, [-5, 7, 7], [3.6, 2.8, 0.1]);
    add('#ffffff', 8, [8, 2.5, 3.5], [1.2, 7, 0.1]);
    add('#ffffff', 2.2, [0, 10, -2], [9, 5, 0.1]);
    add('#ffffff', 0.7, [0, 0, -14], [40, 40, 0.1]); // bright paper behind, so glossy edges don't turn grey
    add('#ffe3d2', 0.8, [0, -8, 3], [14, 8, 0.1]);
    const pmrem = new T.PMREMGenerator(this.gl), map = pmrem.fromScene(s, 0.025).texture;
    pmrem.dispose();
    return map;
  }
}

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

function teardrop() {
  const g = new T.SphereGeometry(1, 14, 10), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - 0.38 * p.getX(i)));
  g.computeVertexNormals();
  return g;
}
