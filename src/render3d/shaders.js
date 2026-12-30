/**
 * The shader code that turns a resting solid into a squished one, and gives each filling its surface.
 * It is spliced into three's physical material, so lighting, gloss and reflections stay physically based.
 *
 * `deform` is the single source of truth for how the body moves: the skin, the beads, the seeds and
 * the leaves all go through it, so nothing ever slides off the surface.
 */
export const MAX_CONTACTS = 24;

const NOISE = /* glsl */`
float h13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
/* sharp valleys, like creased paper */
float ridge(vec3 p) { return abs(2. * noise3(p) - 1.) * .65 + abs(2. * noise3(p * 2.1 + 7.) - 1.) * .35; }
`;

const SHARED = /* glsl */`
uniform highp sampler3D uDamage;
uniform vec4 uContact[${MAX_CONTACTS}];   // where on the resting body (y up), and how deep
uniform vec3 uInward[${MAX_CONTACTS}];    // the way it pushes
uniform int uCount;
uniform float uSoft, uCrush;
uniform float uHole;
float damageAt(vec3 p) { return texture(uDamage, p / 3. + .5).r; }
/* how hard each point is pressed, 0 far from any finger */
float pressAt(vec3 p) {
  float sum = 0.;
  for (int i = 0; i < ${MAX_CONTACTS}; i++) { if (i >= uCount) break; vec3 d = p - uContact[i].xyz; float r2 = dot(d, d); if (r2 < .5) sum += uContact[i].w * exp(-r2 / .085); }
  return sum;
}
`;

export const VERTEX_PARS = /* glsl */`
uniform sampler2D uOutline;                 // r: rest radius, g: springy offset, per angle
uniform vec3 uScale;
uniform vec4 uGround;                       // the tray, seen from the body: its up direction, and how far below the center
uniform vec2 uSettle;                       // how much the base flattens on it, on/off
varying vec3 vRest;
varying vec3 vRestN;
varying float vPress, vHigh;
${NOISE}${SHARED}
vec2 outlineAt(vec2 p) {
  if (abs(p.y) < 1e-5) p.y = 1e-5;   // some drivers send atan(-0, x) the wrong way round
  float a = atan(-p.y, p.x) / 6.2831853 * 256. + 256., i = floor(a);
  return mix(texelFetch(uOutline, ivec2(int(i) & 255, 0), 0).rg, texelFetch(uOutline, ivec2((int(i) + 1) & 255, 0), 0).rg, a - i);
}
uniform vec4 uStretch;                      // the way two fingers pull it (in the body's own directions), and how much
/* longer one way, thinner the others, so it keeps its volume; most of the change is in the middle */
vec3 pulled(vec3 q) {
  float s = uStretch.w, t = dot(q, uStretch.xyz), m = 1. - smoothstep(0., 1.1, abs(t));
  if (abs(s) < .001) return q;
  float along = exp(s), across = exp(-s * (.5 + .34 * (m - .45)));
  vec3 a = uStretch.xyz * t, b = q - a;
  float c = dot(uStretch.xyz, uGround.xyz), tall = sqrt(c * c * along * along + (1. - c * c) * exp(-s));
  // it keeps standing on the tray while it gets taller or lower
  return a * along + b * across + uGround.xyz * uGround.w * (tall - 1.);
}
vec3 deform(vec3 p, vec3 n) {
  vec2 o = outlineAt(p.xy);
  // the edge gives only a touch near a finger; the dent itself does the rest
  o.g = max(o.g, o.g * .12);
  float rr = length(p.xy) / o.r;
  vec3 q = p;
  q.xy *= 1. + (o.g / o.r) * smoothstep(0., .75, rr);
  float press = 0.;
  for (int i = 0; i < ${MAX_CONTACTS}; i++) {
    if (i >= uCount) break;
    vec4 c = uContact[i];
    vec3 to = uInward[i], d = p - c.xyz;
    float r2 = dot(d, d);
    if (r2 > .95) continue; // too far to feel it
    // only the side that faces the finger gives way
    float side = smoothstep(-.55, .15, -dot(n, to));
    float s = .2 + .07 * c.w, w = exp(-r2 / (2. * s * s)), l = sqrt(r2);
    float e = (l - s * 2.05) / (s * .6), rim = exp(-e * e);
    q += to * (w * .44 - rim * .065) * c.w * uSoft * side;
    q -= (d - to * dot(d, to)) * w * .30 * c.w * uSoft * side;
    press += w * c.w;
  }
  // brittle fillings crumple: hard folds that cut across the body and roughen its edge
  float broken = max(damageAt(p), min(1., press) * uCrush * .8);
  if (uCrush > 0. && broken > .01) {
    float fold = ridge(p * 3.1 + 3.) - .42;
    float fine = ridge(p * 7.3 + 11.) - .42;
    // the thin inside wall of a ring creases less, or it would poke into the hole
    q += n * uCrush * broken * mix(1., smoothstep(uHole, uHole + .28, rr), step(.01, uHole)) * (fold * .34 + fine * .11);
  }
  q = pulled(q);
  // it widens as it flattens, standing on the tray
  float up = dot(q, uGround.xyz);
  vec3 flat3 = q - uGround.xyz * up;
  float high = (up + uGround.w) * uScale.y;
  // the base spreads a little where it rests, and never goes through the tray
  float lift = high - uSettle.x, k = .035 + uSettle.x * .5;
  high = mix(high, .5 * (lift + sqrt(lift * lift + k * k)), uSettle.y);
  flat3 *= uScale.x * (1. + uSettle.y * uSettle.x * .9 * exp(-high * 5.));
  q = flat3 + uGround.xyz * (high - uGround.w);
  return q;
}
/* deformed point and its true normal, from two tiny steps along the resting surface */
void surfaceAt(vec3 p, vec3 n, out vec3 q, out vec3 nn) {
  vec3 t = normalize(abs(n.y) < .9 ? cross(vec3(0., 1., 0.), n) : cross(vec3(1., 0., 0.), n)), b = cross(n, t);
  const float e = .012;
  q = deform(p, n);
  vec3 u = deform(p + t * e, n) - q, v = deform(p + b * e, n) - q;
  nn = normalize(cross(u, v));
}
`;

/** The skin: every vertex goes through `deform`. */
export const SKIN_NORMAL = /* glsl */`
vec3 dPos, objectNormal;
surfaceAt(position, normal, dPos, objectNormal);
vRest = position; vRestN = normal;
vPress = pressAt(position);
vHigh = dot(dPos, uGround.xyz) + uGround.w;
`;
export const SKIN_POSITION = 'vec3 transformed = dPos;';

/** Small solid pieces (beads, seeds, sprinkles…): anchored to the surface, tilted with it. */
export const PIECE_PARS = /* glsl */`
attribute vec3 aAt, aUp, aSize, aTint;
attribute float aTurn;
varying vec3 vTint, vLocal;
`;
export const PIECE_NORMAL = /* glsl */`
vec3 anchor, up;
surfaceAt(aAt, aUp, anchor, up);
vec3 tx = normalize(abs(up.y) < .95 ? cross(vec3(0., 1., 0.), up) : cross(vec3(1., 0., 0.), up)), ty = cross(up, tx);
float ct = cos(aTurn), st = sin(aTurn);
mat3 basis = mat3(tx * ct + ty * st, ty * ct - tx * st, up);
vec3 objectNormal = basis * (normal / aSize);
vTint = aTint; vLocal = position; vRest = aAt; vRestN = aUp; vPress = pressAt(aAt); vHigh = dot(anchor, uGround.xyz) + uGround.w;
`;
export const PIECE_POSITION = 'vec3 transformed = anchor + basis * (position * aSize);';

/* the fine detail of a surface (detail.js), laid on from three sides so it never stretches */
const DETAIL = /* glsl */`
uniform sampler2D uDetail;
vec3 detailAt(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z;
  return texture2D(uDetail, p.zy).rgb * w.x + texture2D(uDetail, p.xz).rgb * w.y + texture2D(uDetail, p.xy).rgb * w.z;
}
`;

/** Toppings: what each is made of. Set by KIND_… in studio.js. */
export const PIECE_FRAGMENT_PARS = /* glsl */`
varying vec3 vTint, vLocal, vRest;
varying float vPress;
float gBump;
${DETAIL}`;
export const PIECE_BUMP = /* glsl */`
vec3 roughen(vec3 n, float h) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, n), r2 = cross(n, px);
  float det = dot(px, r1);
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}
`;
export const PIECE_COLOR = /* glsl */`
gBump = 0.;
#if defined(KIND_CANDY) || defined(KIND_CRUMB) || defined(KIND_FOAM) || defined(KIND_FRUIT)
{
  vec3 at = vLocal, side = normalize(vLocal * vLocal * vLocal + 1e-4);
#ifdef KIND_CANDY
  // honeycomb candy: bubbles caught inside, some broken open at the surface
  vec3 d = detailAt(at * .16 + vRest * 3.1, side), deep = detailAt(at * .11 + vRest * 5.7 + .4, side);
  gBump = -d.r * .007;
  diffuseColor.rgb *= (.92 + .16 * d.g) * (1. - .20 * d.r);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), .34 * deep.r * (1. - d.r));
#endif
#ifdef KIND_CRUMB
  vec3 d = detailAt(at * .55 + vRest * 3.1, side);
  gBump = -d.r * .012 + (d.g - .5) * .020;
  diffuseColor.rgb *= (.62 + .85 * d.g) * (1. - .45 * d.r);
#endif
#ifdef KIND_FOAM
  vec3 d = detailAt(at * .20 + vRest * 3.1, side);
  gBump = (d.g - .5) * .010;
  diffuseColor.rgb *= .90 + .18 * d.g;
#endif
#ifdef KIND_FRUIT
  float r = length(at.xy), way = atan(at.y, at.x);
  if (vTint.g > vTint.b * 1.6) {
    // kiwi: pale rays from the middle, wetter and darker between them
    float ray = texture2D(uDetail, vec2(r * .06, way * .95)).b, thin = .5 + .5 * sin(way * 30.);
    diffuseColor.rgb *= mix(.74, 1.22, smoothstep(.25, .8, ray * .7 + thin * .3));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .93, .55), .55 * smoothstep(.52, .30, r));
    gBump = (ray - .5) * .012;
  } else { vec3 d = detailAt(at * .3, side); gBump = (d.g - .5) * .006; diffuseColor.rgb *= .95 + .09 * d.g; }
#endif
}
#endif
`;

export const FRAGMENT_PARS = /* glsl */`
varying vec3 vRest;
varying vec3 vRestN;
varying float vPress, vHigh;
uniform sampler2D uDecal, uFace;
uniform vec4 uFaceBox;       // center x, y, half size, on/off
uniform vec4 uLook;          // sheen, grain, pore size, glow
uniform vec4 uFill;          // plates, gel, jelly, crystals
uniform float uTime, uDecalRough;
uniform vec4 uStretch;
${NOISE}${SHARED}
uniform highp sampler3D uPeel;   // 1 where the wax shell is gone
uniform float uWorn;             // 0 while the shell is whole
uniform vec3 uSecond;            // another color in the slime
uniform vec3 uMix;               // how it's mixed in: fading downward, marbled, poured over the top
uniform vec4 uStuff;             // the fine detail: scale, then how much bubble, strand and grain
float gHeight, gOcc, gCrack, gFace, gBare, gRough;
vec2 gLean;
uniform vec2 uSettle;
uniform vec3 uBounce;        // light coming back up off the tray
${DETAIL}/* glitter: flat flakes set in the gel, each tilted its own way, so they flash one by one as the view or the body moves.
   Returns the flake's color, and in w how much of it you see. */
float gFlake; vec3 gSpark;
vec4 flakes(vec3 p, float size, vec3 toEye) {
  vec3 q = p / size, i = floor(q), r = vec3(h13(i), h13(i + 31.7), h13(i + 67.3)), d = fract(q) - .3 - .4 * r;
  float seen = smoothstep(.30, .20, length(d)) * step(.34, r.x);
  float flash = pow(abs(dot(normalize(r - .5), normalize(toEye + vec3(.35, .8, .5)))), 9.);
  vec3 hue = .5 + .5 * cos(6.283 * (r.y + vec3(0., .33, .67)));
  return vec4(mix(vec3(1.), hue, .38) * (.60 + 3.2 * flash), seen);
}
/* unrolls the body from its front and top, so cracks keep their size wherever you press */
vec2 unroll(vec3 p) {
  if (uHole > 0.) return p.xy;
  vec3 d = normalize(p);
  const vec3 A = vec3(0., .5, .866), Y = vec3(0., .866, -.5);
  vec2 t = vec2(d.x, dot(d, Y));
  return t / max(length(t), 1e-4) * acos(clamp(dot(d, A), -1., 1.)) * mix(1., length(p), .6);
}
/* canvas textures arrive premultiplied and in sRGB, so edges filter cleanly */
vec3 painted(vec4 c) { return pow(c.rgb / max(c.a, .004), vec3(2.2)); }
/* Voronoi: x = distance to the nearest edge, yz = the cell's own random pair, w = that edge's */
vec4 cells(vec2 p) {
  vec2 i = floor(p), f = fract(p), near = vec2(0.), cell = vec2(0.); float best = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = g + h22(i + g) - f; float d = dot(o, o);
    if (d < best) { best = d; near = o; cell = i + g; }
  }
  float edge = 9.; vec2 other = vec2(0.);
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 g = vec2(x, y), o = g + h22(i + g) - f;
    if (dot(o - near, o - near) > 1e-4) { float e = dot(.5 * (o + near), normalize(o - near)); if (e < edge) { edge = e; other = i + g; } }
  }
  return vec4(edge, h22(cell + 17.), h22(cell + other + 5.).x); // the sum is the same from both sides
}
vec3 bump(vec3 n, float h) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, n), r2 = cross(n, px);
  float det = dot(px, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g);
}
`;

/** Color, relief and cracks of the skin; runs right after the base color is known. */
export const SKIN_COLOR = /* glsl */`
vec3 body = diffuseColor.rgb;
float broken = damageAt(vRest), nvw = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.), press = clamp(vPress, 0., 1.2);
gHeight = 0.; gCrack = 0.; gFace = 0.; gLean = vec2(0.);
gOcc = 1. - .42 * smoothstep(.1, 1.1, press);
vec2 uv = vRest.xy * .25 + .5;
// the wax that has already broken off; only read by the wax branch below
gBare = 0.;
vec4 decal = vRest.z > -.25 ? texture2D(uDecal, uv) : vec4(0.);
decal.rgb = painted(decal);
// skin tone drifts a little, the way real foam and dough do
body *= .965 + .07 * noise3(vRest * 2.6 + 4.);
float cap = 0.;
#ifdef DECO_SLIME
if (uMix.x + uMix.y + uMix.z > 0.) {
  float curl = noise3(vRest * vec3(1.5, 2.6, 1.5) + 1.7 * noise3(vRest * 1.6 + 7.)), way = atan(vRest.x, vRest.z);
  // caramel: poured over the top, with uneven drips
  cap = uMix.z * smoothstep(-.02, .02, vRest.y - .42 + .11 * sin(way * 5. + 1.) + .07 * sin(way * 11. + .4));
  body = mix(body, uSecond, max(max(uMix.x * smoothstep(.55, -.25, vRest.y + .10 * (curl - .5)), uMix.y * smoothstep(.47, .60, curl)), cap));
  body *= 1. - .35 * cap * (1. - smoothstep(.0, .22, vRest.y - .42 + .11 * sin(way * 5. + 1.) + .07 * sin(way * 11. + .4)));   // thicker and darker at its edge
  gHeight += cap * .045;
}
#endif
// pressed foam deepens in its own color instead of turning grey
vec3 deep = pow(body, vec3(1.45)) * .92;
body = mix(body, deep, .55 * smoothstep(0., 1., press));
// fine texture: open pores that show most where the foam is squeezed
float grain = noise3(vRest * uLook.z) * .6 + noise3(vRest * uLook.z * 2.3) * .4;
float pore = smoothstep(.62, .82, noise3(vRest * uLook.z * 1.5 + 9.));
float dry = 1. - .85 * max(uFill.y, uFill.z);
// what the surface is made of: air bubbles that broke open, strands where it was pulled, fine grain
vec3 stuff = detailAt(vRest * uStuff.x, vRestN), close = detailAt(vRest * uStuff.x * 2.7 + .37, vRestN);
float bubble = max(stuff.r, close.r * .75) * uStuff.y, strand = (stuff.b - .5) * uStuff.z, tooth = (stuff.g * .5 + close.g * .5 - .5) * uStuff.w;
gRough = 0.;
#if defined(DECO_DONUT) || defined(DECO_PAW)
  dry *= 1. - .85 * decal.a;   // glaze and pads are smooth
#endif
gHeight += (grain * .0013 - pore * .0020 * (.5 + press)) * uLook.y * dry;
body *= 1. - pore * .10 * uLook.y * dry * (.4 + press);
{
  float show = dry * (1. - decal.a * .7) * (1. - .5 * uFill.x) * (1. - .9 * cap);
  gHeight += (strand * .022 + tooth * .014 - bubble * .020) * show;
  body = mix(body, pow(body, vec3(1.7)) * .84, clamp(bubble * .75, 0., 1.) * show);   // light gets lost inside a bubble
  body *= 1. + (strand * .26 + tooth * .22) * show;
  gRough = (tooth * .5 - strand * .3 + bubble * .15) * show - .45 * cap;
}
#ifdef DECO_BUTTER
  // the paper wrapper: crinkled, with a torn top edge
  float paper = decal.a;
  broken *= 1. - paper;
  gHeight += paper * (ridge(vRest * vec3(2.6, 4.2, 2.6)) * .03 + ridge(vRest * 8.) * .008 + .012);
#endif
#ifdef DECO_BUN
  gHeight += ridge(vRest * 5.) * .010;
#endif
#ifdef DECO_CUBE
  // the other faces have pips too: one on top, two and three on the sides
  if (max(vRest.y, abs(vRest.x)) > .8) {
    vec2 f = vRest.y > abs(vRest.x) ? vRest.xz : vec2(vRest.z, vRest.y), a = vec2(.36);
    float d = length(f);
    if (vRest.y <= abs(vRest.x)) { d = min(length(f - a), length(f + a)); if (vRest.x < 0.) d = min(d, length(f)); }
    float pip = 1. - smoothstep(.115, .135, d);
    body = mix(body, pow(body, vec3(2.2)) * .62, pip);
    gHeight -= .05 * (1. - smoothstep(.03, .15, d));
  }
#endif
body = mix(body, decal.rgb, decal.a);
if (uFill.x > .5) {
  // wax: a thin pale shell that snaps into plates. Few big plates first, then smaller ones.
  vec2 w = unroll(vRest) + .05 * vec2(noise3(vRest * 6.), noise3(vRest * 6. + 20.));
  float px = length(fwidth(w));
  vec3 bare = pow(body, vec3(1.22));
  body = mix(body, vec3(1.), .34);   // the shell is thin and pale
  float peel = uWorn > .5 ? texture(uPeel, vRest / 3. + .5).r : 0.;
  if (max(broken, peel) > .015) {   // whole wax skips all of this
  vec4 big = cells(w * 4.6), small = cells(w * 10.5 + 5.);
  // every edge gives way at its own moment, so the break spreads unevenly
  float open1 = smoothstep(.06 + .34 * big.w, .34 + .50 * big.w, broken), open2 = smoothstep(.34 + .5 * small.w, .62 + .5 * small.w, broken);
  float vary = .55 + .9 * noise3(vRest * 9.);
  // never thinner than a pixel, or fine cracks would shimmer and break into dots
  float aa1 = px * 4.6, aa2 = px * 10.5;
  float w1 = max(.034 * open1 * vary, aa1 * .5), w2 = max(.040 * open2 * vary, aa2 * .5);
  float gap1 = 1. - smoothstep(w1 - aa1 * .5, w1 + aa1 * .9 + .008, big.x);
  float gap2 = 1. - smoothstep(w2 - aa2 * .5, w2 + aa2 * .9 + .012, small.x);
  gCrack = max(gap1 * smoothstep(.02, .25, open1), gap2 * smoothstep(.02, .3, open2));
  // stressed wax turns milky next to a break
  float stress = max((1. - smoothstep(.02, .20, big.x)) * open1, (1. - smoothstep(.02, .22, small.x)) * open2);
  float broke = smoothstep(.12, .7, broken);
  vec3 shell = mix(body, vec3(1.), .10 * broke + .42 * stress);
  body = mix(shell, pow(body, vec3(1.9)) * .80, gCrack);
  // each plate settles at its own small angle, so it catches the light differently from its neighbor
  gLean = (big.yz - .5) * broke * .62 + (small.yz - .5) * smoothstep(.45, 1., broken) * .5;
  gHeight -= gCrack * .012;
  gOcc *= 1. - .35 * gCrack;
  if (peel > .015) {
    // flakes break along the cracks, so each cell lets go at its own moment
    float at = .5 + (small.y - .5) * .52 + (big.y - .5) * .26;
    float soft = max(.03, fwidth(peel) * 1.3);
    gBare = smoothstep(at - soft, at + soft, peel);
    float rim = gBare * (1. - smoothstep(at + .02, at + .24, peel)), lip = (1. - gBare) * smoothstep(at - .22, at - .03, peel);
    body = mix(body + .10 * lip, bare * (1. - .20 * rim), gBare);
    gHeight = mix(gHeight, grain * .002 - .015, gBare);  // the shell has a real thickness
    gLean *= 1. - gBare; gCrack *= 1. - gBare;
    gOcc *= 1. - .22 * rim;
  }
  }
}
if (uFill.w > .5) { gHeight += noise3(vRest * 70.) * .008; }
if (uFill.y > .5) {
  // gel: a thick film with slow waves in it
  gHeight += noise3(vRest * 4.5 + vec3(0., uTime * .03, 0.)) * .05 * smoothstep(.1, .55, nvw);
}
if (uFill.z > .5) {
  // jelly: light pools at the bottom, color gathers at the thick edges
  body = mix(pow(body, vec3(1.9)), pow(body, vec3(1.15)), smoothstep(.05, .75, nvw));
  vec3 toEye = normalize(vViewPosition);
  vec4 fine = flakes(vRest, .042, toEye), big = flakes(vRest * .93 + 5., .085, toEye);
  float size = fwidth(vRest.x) + fwidth(vRest.y) + fwidth(vRest.z);   // too far away to make out: fade, so it never flickers
  fine.w *= 1. - smoothstep(.035, .09, size); big.w *= 1. - smoothstep(.07, .16, size);
  gSpark = fine.rgb * fine.w + big.rgb * big.w; gFlake = max(fine.w, big.w) * (1. - decal.a);
}
if (uFaceBox.w > .5 && vRest.z > 0.) {
  vec2 fd = vRest.xy - uFaceBox.xy, fa = uStretch.xy;
  // the face gives with the body only a little, so it stays readable
  float ft = dot(fd, fa);
  fd = (fa * ft * exp(uStretch.w * .65) + (fd - fa * ft) * exp(-uStretch.w * .4));
  vec2 fu = fd / uFaceBox.z * .5 + .5;
  if (fu.x > 0. && fu.y > 0. && fu.x < 1. && fu.y < 1.) {
    vec4 face = texture2D(uFace, fu);
    gFace = face.a;
    body = mix(body, painted(face), face.a);
  }
}
diffuseColor.rgb = clamp(body, 0., 1.);
if (uFill.z > .5) {
  // clear in the middle, deeper toward the edges, where there's more jelly to look through
  float clear = smoothstep(.12, .85, nvw);
  diffuseColor.a = mix(.90, .46, clear);
  #ifdef DECO_SLIME
    diffuseColor.a = mix(.96, .84, clear);   // a whole scoop of gel is too thick to see the tub through
  #endif
  diffuseColor.a = max(diffuseColor.a, max(gFace, decal.a * .82));
  diffuseColor.a = mix(diffuseColor.a, .9, .5 * smoothstep(.3, 1.2, press));
  gSpark *= 1. - gFace; diffuseColor.a = max(diffuseColor.a, gFlake * .8 * (1. - gFace));
}
`;

export const SKIN_ROUGH = /* glsl */`
roughnessFactor = mix(roughnessFactor, uDecalRough, decal.a * (1. - max(uFill.y, uFill.z)));
roughnessFactor = clamp(roughnessFactor + gCrack * .35 + gBare * .26 + press * .12 * dry + gRough - gFace * .25, .06, 1.);
`;

/** Light that seems to come through the body: warm at the thin edges, strongest in wet fillings. */
export const SKIN_GLOW = /* glsl */`
{
  float nv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
  float glow = uLook.w * (1. + 1.1 * uFill.z);
  vec3 through = pow(diffuseColor.rgb, vec3(1.25));
  // near the tray the light comes back up from it
  float upward = dot(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz));
  totalEmissiveRadiance += diffuseColor.rgb * uBounce * uSettle.y * exp(-vHigh * 1.8) * smoothstep(.35, -.9, upward);
  if (uFill.z > .5) totalEmissiveRadiance += gSpark * mix(diffuseColor.rgb, vec3(1.), .6) * .7 * gOcc;
  totalEmissiveRadiance += through * glow * (.24 + .55 * pow(1. - nv, 2.) + uFill.z * 1.1 * smoothstep(.55, -.75, vRest.y)) * gOcc * (1. - decal.a * .5);
}
`;
export const SKIN_OCC = /* glsl */`
// shade falls in the body's own color, the way light bounces around inside a dent
vec3 occ = pow(max(diffuseColor.rgb, .02), vec3((1. - gOcc) * 1.5)) * mix(1., gOcc, .4);
// thin, soft things glow in their own color where they're dim, instead of going grey
const vec3 LUM = vec3(.3, .59, .11);
float own = dot(diffuseColor.rgb, LUM) + .001, lit = clamp(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, LUM) / own, 0., 1.);
vec3 rich = pow(max(diffuseColor.rgb, .002), vec3(1. + 1.5 * (1. - lit)));
occ *= mix(vec3(1.), rich * (own / (dot(rich, LUM) + .001)) / max(diffuseColor.rgb, .02), .8);
{
  // the tray hides the light from below, most of all right where the body touches it
  float upward = dot(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz));
  float hid = uSettle.y * exp(-vHigh * 4.5) * smoothstep(.75, -.6, upward);
  occ *= mix(vec3(1.), pow(max(diffuseColor.rgb, .02), vec3(.9)) * .55, hid);
}
reflectedLight.indirectDiffuse *= occ; reflectedLight.directDiffuse *= occ;
reflectedLight.indirectSpecular *= gOcc * (1. - gCrack * .8);
`;

/* ---------- the bench ---------- */

/** Flattens the body onto the tray along the window light (or straight down), keeping how high it was. */
export const CAST_PARS = /* glsl */`
uniform vec2 uSlant;      // how far a shadow travels sideways per unit of height
uniform vec4 uMap;        // center x, z, half size, tallest height kept
varying float vCast;
vec4 flatten(vec3 world) {
  float h = max(world.y, 0.);
  vCast = h / uMap.w;
  return vec4((world.xz + uSlant * h - uMap.xy) / uMap.z, vCast * 2. - 1., 1.); // the lowest part wins
}
`;
export const CAST_SKIN = `${VERTEX_PARS}${CAST_PARS}void main() { vRest = position; vRestN = normal; vPress = 0.; vHigh = 0.; gl_Position = flatten((modelMatrix * vec4(deform(position, normal), 1.)).xyz); }`;
export const CAST_PLAIN = `${CAST_PARS}void main() { gl_Position = flatten((modelMatrix * vec4(position, 1.)).xyz); }`;
export const CAST_FRAGMENT = 'varying float vCast; void main() { gl_FragColor = vec4(vCast, 1., 0., 1.); }';

export const SCREEN = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

/**
 * Turns the two flattened pictures into light on the tray: r = window light getting through (soft far
 * from the body, crisp at the contact), g = how open the spot is to the room, b = color bouncing off the body.
 */
export const SOFTEN = /* glsl */`
varying vec2 vUv;
uniform sampler2D uAlong, uDown;
uniform vec4 uMap;
uniform int uTaps;
void main() {
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, unit = .5 / uMap.z;
  float near = 0., found = 0., open = 0., wide = 0., all = 0., allWide = 0.;
  for (int i = 0; i < 40; i++) {
    if (i >= uTaps) break;
    float f = (float(i) + .5) / float(uTaps), r = sqrt(f), a = float(i) * 2.399963 + turn;
    vec2 o = vec2(cos(a), sin(a)) * r;
    vec2 k = texture2D(uAlong, vUv + o * .34 * unit).rg;
    near += k.r * k.g; found += k.g;
    vec2 d = texture2D(uDown, vUv + o * .85 * unit).rg;
    float h = d.r * uMap.w, tight = exp(-r * r * 11.), loose = exp(-r * r * 2.2);
    open += d.g * tight * exp(-h * 3.); all += tight;
    wide += d.g * loose * exp(-h * 1.5); allWide += loose;
  }
  float key = 0.;
  if (found > 0.) {
    float soft = clamp(.022 + .40 * near / found * uMap.w, .022, .42);
    for (int i = 0; i < 40; i++) {
      if (i >= uTaps) break;
      float r = sqrt((float(i) + .5) / float(uTaps)), a = float(i) * 2.399963 + turn;
      key += texture2D(uAlong, vUv + vec2(cos(a), sin(a)) * r * soft * unit).g;
    }
    key /= float(uTaps);
  }
  gl_FragColor = vec4(1. - key, 1. - open / all, wide / allWide, 1.);
}
`;
export const SMOOTH = /* glsl */`
varying vec2 vUv;
uniform sampler2D uFrom;
uniform vec2 uStep;
void main() {
  vec4 c = vec4(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture2D(uFrom, vUv + vec2(x, y) * uStep) * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.);
  gl_FragColor = c / 16.;
}
`;

/** How the bench, the tray and the props take the light. */
const LIT = /* glsl */`
uniform sampler2D uLight;
uniform vec4 uMap;
uniform vec3 uWindow, uBody, uShade, uEye, uMood;
uniform float uThrough;   // how much light passes through the body and lands colored on the tray
/* a rounded rectangle: below 0 inside */
float rect(vec2 p, vec2 half2, float r) { vec2 q = abs(p) - half2 + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 lit(vec3 base, vec3 n, vec3 at, float open, float shine, float own) {
  vec2 uv = (at.xz + (at.y > .02 ? uWindow.xz / uWindow.y * -at.y : vec2(0.)) - uMap.xy) / uMap.z * .5 + .5;
  vec3 k = all(greaterThan(uv, vec2(.004))) && all(lessThan(uv, vec2(.996))) ? texture2D(uLight, uv).rgb : vec3(1., 1., 0.);
  // things standing up are above the shadow lying under them
  k = mix(k, vec3(1., 1., k.b * .5), max(smoothstep(.03, .3, at.y) * .8, own * .75));
  float dim = (1. - k.r) * uThrough;
  k.rg = mix(k.rg, vec2(1.), uThrough * vec2(.62, .5));
  base *= mix(vec3(1.), uBody * 1.12, dim * .55);
  float key = max(dot(n, uWindow), 0.) * k.r, sky = .5 + .5 * n.y;
  vec3 room = mix(vec3(.54, .47, .48), vec3(.62, .60, .61), sky) * open;
  // shade takes the color of the bench and of whatever is standing there, never grey
  vec3 tone = mix(uShade, uBody, .45);
  room *= mix(tone * .40, vec3(1.), k.g) * (1. + .08 * own);
  vec3 c = base * (room + vec3(.50, .475, .44) * key) + base * uBody * k.b * .20 * k.g;
  c = mix(c * mix(vec3(1.), tone + .30, .55), c, k.r);
  vec3 h = normalize(uWindow + normalize(uEye - at));
  c *= 1. + .16 * own;
  return (c + shine * pow(max(dot(n, h), 0.), 60.) * k.r) * uMood;
}
`;

export const BENCH_VERTEX = 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
export const BENCH = /* glsl */`
varying vec3 vAt;
uniform vec3 uCloth, uCheck;
uniform vec4 uTray;        // half x, half z, corner, thickness
uniform float uBack;
${NOISE}${LIT}
void main() {
  // gingham: two sets of woven stripes, full color where they cross. Edges blur with distance.
  vec2 p = vAt.xz / .40 + .25, w = fwidth(p) * 1.2 + .035, f = abs(fract(p) - .5);
  vec2 stripe = 1. - smoothstep(vec2(.25) - w, vec2(.25) + w, f);
  stripe = mix(stripe, vec2(.5), smoothstep(.25, .6, w));
  float away = length(vAt.xz - vec2(0., .2));
  vec3 base = mix(uCloth, uCheck, (stripe.x + stripe.y) * .34);
#ifndef PLAIN
  // the weave, and folds too soft to notice on their own
  // yarns going over and under each other: each one is round, and dips where the other crosses it
  vec2 y = vAt.xz * 34., yarn = abs(fract(y) - .5) * 2., cell = floor(y);
  float over = mod(cell.x + cell.y, 2.), clear = 1. - smoothstep(.25, .8, max(fwidth(y.x), fwidth(y.y)));
  float round = over > .5 ? 1. - yarn.x * yarn.x : 1. - yarn.y * yarn.y, dip = over > .5 ? yarn.y : yarn.x;
  float thread = round * (1. - .55 * dip * dip), slub = h13(vec3(over > .5 ? cell.x : cell.y, over, 3.)) - .5;
  base *= mix(1., (.80 + .32 * thread) * (1. + .10 * slub), clear);
  // soft creases left from folding
  float crease = noise3(vec3(vAt.xz * vec2(1.1, 1.9), 4.)), wrinkle = ridge(vec3(vAt.xz * .9 + 3., 2.));
  base *= 1. + .13 * (crease - .5) - .07 * smoothstep(.22, .0, wrinkle);
#endif
  float d = rect(vAt.xz, uTray.xy, uTray.z), cast2 = rect(vAt.xz - vec2(.05, .02), uTray.xy, uTray.z);
  float open = 1. - .34 * exp(-max(d, 0.) * 11.) - .16 * exp(-max(d, 0.) * 2.6);
  vec3 c = lit(base, vec3(0., 1., 0.), vAt, open, 0., 0.);
  c *= mix(vec3(.88, .80, .82), vec3(1.), smoothstep(-.02, .075, cast2));
  // light pools near the window side and falls away, and the far edge melts into the wall
  c *= mix(vec3(.93, .89, .85), vec3(1.035), smoothstep(4.2, .4, length((vAt.xz - vec2(-.7, -.3)) * vec2(.9, 1.))));
  c *= mix(vec3(.66, .54, .46), vec3(1.), smoothstep(0., .55, vAt.z - uBack)); // the shade under the wall
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}
`;
export const PROP_VERTEX = 'attribute vec3 aColor; attribute float aShine; varying vec3 vAt, vN, vColor; varying float vShine; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vColor = aColor; vShine = aShine; gl_Position = projectionMatrix * viewMatrix * w; }';
/* loose pieces: many copies of one small shape, each with its own place, tilt, size and color */
const LOOSE = 'attribute vec3 aAt, aUp, aSize, aTint; attribute float aTurn; mat3 stand() { vec3 tx = normalize(abs(aUp.y) < .95 ? cross(vec3(0., 1., 0.), aUp) : cross(vec3(1., 0., 0.), aUp)), ty = cross(aUp, tx); float c = cos(aTurn), s = sin(aTurn); return mat3(tx * c + ty * s, ty * c - tx * s, aUp); }';
export const LOOSE_VERTEX = `${LOOSE} attribute float aShine; varying vec3 vAt, vN, vColor; varying float vShine; void main() { mat3 m = stand(); vAt = aAt + m * (position * aSize); vN = normalize(m * (normal / aSize)); vColor = aTint; vShine = aShine; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }`;
export const CAST_LOOSE = `${CAST_PARS}${LOOSE} void main() { gl_Position = flatten(aAt + stand() * (position * aSize)); }`;
export const PROP = /* glsl */`
varying vec3 vAt, vN, vColor;
varying float vShine;
uniform float uOwn;       // 1 for props: they would otherwise darken themselves with their own shadow
uniform vec3 uTint, uUnder;
uniform vec2 uSplit;      // the tub's second color: the height where it starts, and how softly it blends
${NOISE}${LIT}
void main() {
  vec3 n = normalize(vN), base = vColor;
#ifdef TINTED
  base *= mix(uUnder, uTint, smoothstep(uSplit.x - uSplit.y, uSplit.x + uSplit.y, vAt.y));
#endif
  if (dot(n, uEye - vAt) < 0.) n = -n;
#ifdef WOOD
  // planks running left to right, with long grain and a few darker streaks
  float plank = floor(vAt.z / .46 + .5), seam = abs(fract(vAt.z / .46 + .5) - .5);
  vec3 g = vec3(vAt.x * 1.3 + plank * 7.3, vAt.y * 9., vAt.z * 13. + plank * 3.1);
  float grain = noise3(g + 1.6 * noise3(g * vec3(.7, 1., .35))), fine = noise3(vec3(vAt.x * 5., vAt.y * 40., vAt.z * 110.));
  base *= mix(vec3(.66, .56, .46), vec3(1.14, 1.12, 1.08), smoothstep(.18, .78, grain)) * (.86 + .26 * fine) * (.96 + .08 * fract(plank * .37));
  base *= 1. - .30 * smoothstep(.74, .84, noise3(vec3(vAt.x * 7. + plank * 5., vAt.y * 30., vAt.z * 170.)));   // open pores along the grain
  base *= 1. - .45 * smoothstep(.486, .498, seam) * step(vAt.y, .02);
  n = normalize(n + vec3(0., 0., .16) * (grain - .5) + vec3(0., 0., .10) * (fine - .5));
#endif
  gl_FragColor = vec4(lit(base, n, vAt, 1., vShine, uOwn), 1.);
  #include <colorspace_fragment>
}
`;
export const BACKDROP = 'varying vec2 vUv; uniform sampler2D uPicture; void main() { gl_FragColor = vec4(texture2D(uPicture, vUv).rgb, 1.); }';
export const BACKDROP_VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';

/** The clear tub: nearly invisible face on, white and shiny toward its edges, with the window mirrored in it. */
export const TUB_VERTEX = 'varying vec3 vAt, vN; varying vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
export const TUB_FRAGMENT = /* glsl */`
varying vec3 vAt, vN;
uniform vec3 uEye, uMood;
void main() {
  vec3 n = normalize(vN), e = normalize(uEye - vAt);
  float rim = pow(1. - abs(dot(n, e)), 2.2), side = atan(n.x, n.z);
  // two tall reflections of the window, and a thin one on the far side
  float shine = smoothstep(.10, .03, abs(side + .72)) + .8 * smoothstep(.05, .01, abs(side + .52)) + .5 * smoothstep(.05, .01, abs(side - .95));
  gl_FragColor = vec4(uMood, clamp(.07 + .55 * rim + .50 * shine, 0., .9));
  #include <colorspace_fragment>
}
`;
export const LABEL_FRAGMENT = /* glsl */`
varying vec3 vAt, vN;
varying vec2 vUv;
uniform sampler2D uPrint;
uniform vec3 uWindow, uMood;
void main() {
  vec4 c = texture2D(uPrint, vUv);
  if (c.a < .5) discard;
  gl_FragColor = vec4(pow(c.rgb, vec3(2.2)) * (.80 + .28 * max(dot(normalize(vN), uWindow), 0.)) * uMood, 1.);
  #include <colorspace_fragment>
}
`;
