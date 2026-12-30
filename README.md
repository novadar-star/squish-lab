# Squish Lab

A squishy simulator where the sound is the point. Press, knead, or squeeze with your hands on camera, and every crackle, squelch, squeak and pop is synthesized live from how hard and how fast you press. Then record it: a 10-second vertical clip with the real sound, ready for Stories and Reels.

- **8 characters to find**: some squishy + filling pairs have someone living in them (Pip the sleepy mochi, Crusty the grumpy bun, Berrice the strawberry who faints after a hard squish…). Make the pair and you meet them; squish them 5 times and they join your **Collection**. Each has its own face at rest, while squished and after you let go, its own little synthesized voice, and 2–3 **quirks** to witness. Some show on the first squish; the secret ones take curiosity (leave Pip alone and it dozes off, squish Wobble ten times fast and it gets giddy). The collection shows silhouettes with a clue for the rest, each character's card back (where they live, their favorite, which quirks you've seen with hints for the rest), lets you visit any friend, and makes a shareable 4:5 character card. Progress is saved on this device only
- **The blister label**: the printed card under the squishy carries its name, series number and contents (each part opens its picker), and the same label watermarks every recorded clip
- **Record**: tap Record, squish, and get a full HD 9:16 clip (1080 × 1920, MP4 where the browser can, WebM otherwise) with the squishy, its specimen label, and a sound strip that prints your crunch as it happens. Post opens the phone's share sheet with the video; Save downloads it. Clips are made and kept on your device only

- **12 slime jars**, heaped over a clear tub with toppings you crunch in: honey cube, milk tea boba, kiwi sorbet, cookie crumble, bubble bath, strawberry milk, blueberry glitter, starry night, watermelon, a donut on top, berry lemonade and caramel pancake
- **8 squishies**, each with its own body sound: mochi, butter block, slow-rise bun, donut, cat paw, strawberry, dice cube, heart
- **6 fillings**, each a different sound recipe: wax coat, floam, sugar scrub, vaseline, jelly, butter slime
- Any squishy works with any filling. The filling makes the core sound; the body re-voices it and adds its own layer (glaze shatter, crust crackle, squeaks, heartbeat, foam sighing back in)
- **Multi-touch**: every finger is its own press, so two fingers squeeze from both sides. Pull them apart and the squishy stretches and wobbles back; push them together and it bulges. Two fists on camera do the same
- **Two-hand camera mode**: make a fist to squeeze; your palm decides where it dents (MediaPipe hand tracking, fully on-device). The model is served from this site, starts downloading early and runs in a worker, and the preview says what's happening while it gets ready
- **You see the crunch, not just hear it**: wax cracks off in flakes that fall and settle on the tray until the soft body underneath is bare (**New coat** brings it back), a few sugar crystals or floam beads come loose with each press, and the body jolts with each crunch sound
- **Slow rise**: dents linger and puff back up slowly, like memory foam. Kneading leaves a trail of finger dents
- **Small goals**: every pair has one thing to finish, like cracking all the wax off, and the **slime of the day** earns a stamp. Kept on this device only
- **A sunny kitchen corner**: every squishy sits on a wooden tray on a gingham cloth, with real shadows, window light and one small prop. From six in the evening the lamps come on (`?time=day` or `?time=evening` picks one). You can press it anywhere you see it, the top included, and recorded clips show the kitchen too
- **Real 3D bodies**: textured and softly lit. A slower device draws more softly while things move, then rests on a sharp picture. Jelly is see-through, with glitter and small shapes floating inside. There is a cartoon look too, plus custom colors, optional cute face, haptics on phones
- **Shuffle**: one tap for a random squishy, filling and color
- **Pressing reads as pressing**: the body flattens and spreads on its surface, and the art under your finger (pads, seeds, sprinkles, beads, face) is pulled in and compressed
- **First tap is the first squish**: no blocking start screen; the tap that turns sound on squishes right where you touched
- **Sound on/off** button (or press M), remembered between visits
- The "Mochi with wax coat" line under the title opens the squishy or filling picker
- **Share links**: "Share" makes a link that opens your exact squishy, filling, color and look
- **Squish counter** with milestone toasts, and a phone-first layout where the controls live in a swipe-up sheet
- **Hide the buttons**: Hide at top right (or press H) leaves only the squishy, handy for filming. Move the mouse or tap and a "Show buttons" button appears. Options (or O) hides just the panel
- **Rests when you rest**: nothing is redrawn while nothing changes, so an idle page costs no power

No framework and no build step. Plain ES modules, the Web Audio API, and one vendored library: a trimmed copy of [three.js](https://threejs.org) in `vendor/three/` for the 3D.

## Run it

```bash
npm run dev      # serves the folder at http://localhost:5173
npm test         # unit tests for shapes, physics, 3D bodies and config (Node 21+)
```

Any static server works (`python3 -m http.server`, VS Code Live Server, etc.). Opening `index.html` straight from disk won't work because browsers block ES modules on `file://`.

The camera needs a secure origin: `localhost` or `https`. Deploying to Vercel or GitHub Pages works as-is; there is nothing to build.

## Visitor counter

`api/visit.js` is a Vercel Function that counts visitors (once per device) and total squishes in Upstash Redis.
It is shown in the stage corner disguised as a packaging lot number, "Lot 01204". To see the exact numbers, open `/api/visit`. Until storage is connected the
endpoint answers `{ "connected": false }` and the counter stays hidden.

To connect it: Vercel project → **Storage** → **Create Database** → **Upstash for Redis** (free) → connect it to
this project, then redeploy. Vercel adds the `KV_REST_API_URL` / `KV_REST_API_TOKEN` variables automatically.

Detailed private stats (countries, devices, referrers) come from Vercel Web Analytics: project → **Analytics** → **Enable**.

## How it works

```
input (pointer, keyboard, hands)
        │  press / move / release (one contact per finger or hand)
        ▼
core/squishy.js ── physics: springy outline + squash spring, 120 Hz fixed step
        │  emits 'press' / 'release'; exposes contacts, depth, wear
        ├──────────────────────────────┐
        ▼                              ▼
audio/driver.js                   render/renderer.js
  squeeze "work" ─► grains,          the 3D body (render3d/studio.js), drawn
  bubbles, squelch, body voices      onto the stage canvas; 2D drawing for the
                                     cartoon look and when WebGL is missing
        │
        ▼
audio/engine.js ── Web Audio graph: sources → body resonance → body tone → master
```

**Why the crunch sounds right:** every contact's squeeze work (press speed, release speed, drag speed × depth) fills an accumulator. Each time it crosses 1, a cluster of 1–9 bandpassed noise grains fires, a few milliseconds each, decaying in a burst. Faster, harder squeezing fills it faster, so crunch density follows your hand the way a real crunch coat does.

**Why each squishy sounds different:** all sound passes through the squishy's body: a resonant peak and a tone cutoff (the butter block is muffled, the dice cube is bright and hollow). Bodies also add a signature voice and, optionally, a surface crunch of their own that wears independently of the filling.

**How the 3D works:** each body's outline is inflated into a solid, then carved (pores, pads, dice pips, seeds). A press bends the surface in the vertex shader, and beads and seeds follow the same bend. `core/damage.js` remembers where the coat has been broken and `core/coat.js` where the wax is gone; both are small 3D grids the shader reads. `render3d/bench.js` flattens the squished body onto the tray to get its real shadow, and `render3d/loose.js` moves the pieces that broke off (100 at most, the oldest are reused). If a device can't keep up it gives up sharpness first, then shadow quality, background detail and loose pieces (`STEPS` in `render/renderer.js`). The 2D drawing takes over only when 3D can't run at all, and 3D is tried again later. Add `?quality=high` to the address to switch this off, for example for screenshots.

## Project layout

```
index.html              page shell
styles/
  tokens.css            colors, type, motion tokens (light + dark)
  layout.css            stage + rail layout, mobile stacking
  components.css        cards, toggles, segmented control, meters
src/
  main.js               wiring: creates everything, binds UI, runs the frame loop
  config/
    squishies.js        bodies: shape, motion, body sound   ← add squishies here
    fillings.js         fillings: sound recipe + feel       ← add fillings here
    bodies3d.js         3D look of each squishy and filling ← and give them their look here
    stage3d.js          the kitchen table: camera, tray, window light, colors
    palette.js          swatches and fixed colors
  core/
    math.js             small helpers
    shape.js            shape definitions → radius-per-angle tables
    squishy.js          physics and contacts (no DOM, unit-tested)
    damage.js           where the coat is broken, and how it heals (unit-tested)
    coat.js             the wax shell and which parts have come off (unit-tested)
    goals.js            a small goal per pair, and the slime of the day (unit-tested)
    settings.js         load/save preferences
  audio/
    engine.js           Web Audio graph and primitives (grain, burst, tone)
    unlock.js           plays sound with an iPhone's silent switch on
    voices.js           named sounds (crack, bubble, knock, chirp, heartbeat)
    driver.js           per-frame mapping from squeezing to sound
    characterVoices.js  each character's little voice for its quirks (yawns, gasps, giggles, purrs)
  render/
    renderer.js         layer order and canvas sizing
    frame.js            per-draw context and deformation helpers
    effects.js          shared layers (body, dents, face, highlights, cracks)
    decorations.js      per-squishy surface art
    textures.js         pre-generated surface details
    color.js            color shading helpers
    thumbnail.js        picker card previews and collection portraits
    expression.js       draws a face: eyes, mouth, cheeks for one expression
  render3d/
    studio.js           the 3D scene: lights, camera, drawing one squishy, small portraits
    solid.js            outline → inflated, carved 3D mesh (no DOM, unit-tested)
    bench.js            the table: cloth, tray, slime tub, real shadows, loose pieces
    detail.js           one tiling texture with bubbles, grain and strands, used on every surface
    room.js             the kitchen behind it, painted once, by day and in the evening
    toppings.js         what's pressed into the slimes
    props.js            one small prop per squishy
    loose.js            pieces that broke off: how they fall, slide and settle (unit-tested)
    pieces.js           where beads, crystals, seeds and sprinkles sit (unit-tested)
    decals.js           printed surface art: face, icing, pads, butter wrapper
    shaders.js          the press bend, wax plates, cracks and finish
  media/
    recorder.js         MediaRecorder wrapper, container choice, file names
    clip.js             composes the 9:16 clip frame: the squishy and its blister label with the sound strip
    card.js             a character's shareable 4:5 card (made on the device)
  characters/
    roster.js           the characters: home pair, profile, faces and reactions   ← add characters here
    mood.js             a character's face over time and the quirk events it emits; unit-tested
    collection.js       which characters you've found and which quirks you've seen (localStorage, validated)
  input/
    pointer.js          mouse, touch, pen, Space key
    handTracker.js      two-hand camera tracking
    handFinder.js       runs the hand model in a worker (handWorker.js), or on the page if that fails
    handModel.js        downloads and starts the hand model
  ui/
    pickers.js          squishy, filling and color pickers
    controls.js         toggle, segmented control, slider bindings
    panels.js           wear meter, camera status, hand meters
    hud.js              wordmark, live meters, hint
    haptics.js          vibration
    share.js            share links (encode/decode the URL hash)
    shuffle.js          random squishy + filling + color
    counter.js          squishes today, milestones
    shelf.js            the Collection dialog and the blister label under the squishy
    record.js           Record button, countdown, clip review (post / save / discard)
    sheet.js            phone bottom sheet
    panel.js            collapse/expand the options panel
    toast.js            one-line notices
    visitors.js         talks to /api/visit, batches squishes
    environment.js      in-app browser detection (camera hint)
vendor/
  mediapipe-0.10.14/    hand tracking model and runtime (Apache 2.0)
  three/                the parts of three.js used here, bundled (MIT license)
pictures/               ready-made picker pictures of every squishy, so loading needs no 3D for them
api/
  visit.js              visitor + squish counter (Vercel Function, Upstash Redis)
tests/                  node:test unit tests
```

## Adding a squishy

1. Add an entry to `src/config/squishies.js`: name, default color, `shape`, how it recovers (`rise`), and its body sound (`snd`). The comment at the top of the file explains each field.
2. Add the same key to `src/config/bodies3d.js` for its 3D look: depth, texture and sheen.
3. For custom surface art in the 2D look, add a drawer to `src/render/decorations.js` and set `deco` to its name.
4. Run `npm test`. The config tests check that the new entry has everything the physics, renderer and audio need.

Adding a filling works the same way in `src/config/fillings.js` and `FILLING3D` in `bodies3d.js`.

## Credits

3D by [three.js](https://threejs.org) (MIT license). Hand tracking by [MediaPipe](https://developers.google.com/mediapipe) (Apache 2.0, self-hosted in `vendor/mediapipe-0.10.14/`). Fonts: Mochiy Pop One and Zen Maru Gothic (SIL Open Font License), self-hosted as Latin subsets in `fonts/`, so the page makes no font requests to third parties.
